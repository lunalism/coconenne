-- Migration 23: card and wallet payments through a payment provider (Paddle Billing), beside bank transfers.
--
-- Needs every earlier migration (refunds 16 and 20, closures 19, retention 21). Off by default: two switches,
-- 'card_sandbox' and 'card_live', are changed only in the SQL editor. The production database never turns 'card_sandbox'
-- on: a test card would open a real file. Every row carries its environment, and sales figures never mix the two.
--
-- * An order still belongs to one customer and one product. orders.payment_method says how it is paid. One order has at
--   most one usable provider transaction, so opening the payment window twice cannot charge twice.
-- * The browser never decides anything. An order is paid only by private.card_settle, after the provider's own server
--   reported the transaction as completed and its order, product, quantity, amount and currency all match.
-- * private.card_events is the inbox. A webhook is stored first, then processed; storing twice is one row, a failure is
--   kept and retried, and events may arrive late, twice or in any order: the end state is derived from the newest facts.
-- * Refunds: the operator's approval is a decision; the money moves when the provider reports the adjustment as approved.
--   A partial refund keeps the file. A full refund or a lost dispute ends new downloads, and no later payment event undoes it.
-- * The provider sells to the customer in its own name and gives consumers in Korea seven days even after delivery, so a
--   change of mind on a card order is accepted for that long (private.card_settings.refund_days). Bank transfers keep their rule.
-- * No card number, no customer address and no provider customer record is stored.

alter table private.feature_switches drop constraint feature_switches_name_check;
alter table private.feature_switches add constraint feature_switches_name_check
  check (name in ('account_closure', 'retention_destruction', 'card_sandbox', 'card_live'));
insert into private.feature_switches (name) values ('card_sandbox'), ('card_live');

alter table public.orders
  add column payment_method text not null default 'bank_transfer' check (payment_method in ('bank_transfer', 'card')),
  add column payment_environment text check (payment_environment in ('sandbox', 'live')),
  add constraint orders_payment_environment check ((payment_method = 'card') = (payment_environment is not null)),
  add constraint orders_card_no_notice check (payment_method <> 'card' or transfer_reported_at is null);

create table private.card_settings (
  id boolean primary key default true check (id),
  refund_days integer not null default 7 check (refund_days between 7 and 90),
  updated_at timestamptz,
  updated_by uuid
);
insert into private.card_settings (id) values (true);

-- One provider product per kind of product; the exact edition and the price travel with each transaction.
create table private.card_products (
  environment text not null check (environment in ('sandbox', 'live')),
  category_id uuid not null references public.product_categories (id),
  provider_product_id text not null check (provider_product_id ~ '^pro_[a-z0-9]{26}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (environment, category_id)
);

create table private.card_transactions (
  id text primary key check (id ~ '^txn_[a-z0-9]{26}$'),
  order_id uuid not null references public.orders (id),
  environment text not null check (environment in ('sandbox', 'live')),
  -- What was asked for; the reported payment must equal it.
  provider_product_id text not null,
  amount_krw integer not null check (amount_krw >= 1),
  status text not null default 'ready' check (status in ('draft', 'ready', 'billed', 'past_due', 'paid', 'completed', 'canceled')),
  charged_total bigint, charged_tax bigint, charged_currency text,
  -- The provider's own figures, in the currency it pays out.
  fee bigint, earnings bigint, payout_currency text,
  method text check (method is null or method ~ '^[a-z0-9_]{1,40}$'),
  last_error text check (last_error is null or last_error ~ '^[a-z0-9_]{1,60}$'),
  last_error_at timestamptz,
  problem text check (problem in ('mismatch', 'order_closed')),
  completed_at timestamptz,
  provider_updated_at timestamptz,
  checked_at timestamptz,
  refund_claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index card_transactions_one_usable on private.card_transactions (order_id) where status <> 'canceled';
create index card_transactions_status on private.card_transactions (environment, status, created_at desc);

create table private.card_adjustments (
  id text primary key check (id ~ '^adj_[a-z0-9]{26}$'),
  transaction_id text not null references private.card_transactions (id),
  action text not null check (action in ('refund', 'credit', 'credit_reverse', 'chargeback', 'chargeback_reverse', 'chargeback_warning', 'chargeback_warning_reverse')),
  status text not null check (status in ('pending_approval', 'approved', 'rejected', 'reversed')),
  total bigint not null check (total >= 0),
  currency text not null,
  -- The request it answers; null when the provider refunded by itself.
  refund_id uuid references public.refund_requests (id),
  provider_updated_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index card_adjustments_transaction on private.card_adjustments (transaction_id);

create table private.card_events (
  event_id text primary key check (event_id ~ '^evt_[a-z0-9]{26}$'),
  environment text not null check (environment in ('sandbox', 'live')),
  type text not null check (type ~ '^[a-z_]+\.[a-z_]+$'),
  occurred_at timestamptz not null,
  -- Only the fields the site uses (lib/payments/normalize.ts): no names, addresses or card details.
  data jsonb not null check (octet_length(data::text) <= 8000),
  received_at timestamptz not null default now(),
  deliveries integer not null default 1,
  processed_at timestamptz,
  attempts integer not null default 0,
  outcome text,
  error text
);
create index card_events_open on private.card_events (occurred_at) where processed_at is null;

revoke all on private.card_settings, private.card_products, private.card_transactions, private.card_adjustments, private.card_events
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Records made by hand belong to bank transfers only
-- ---------------------------------------------------------------------------

alter table public.payment_confirmations alter column confirmed_by drop not null;
alter table public.payment_confirmations add column source text not null default 'operator' check (source in ('operator', 'provider'));
alter table public.payment_confirmations add constraint payment_confirmations_source check ((source = 'operator') = (confirmed_by is not null));

create or replace function private.order_is_card(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.payment_method = 'card')
$$;

create or replace function private.bank_records_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.order_is_card(new.order_id) and coalesce(to_jsonb(new) ->> 'source', 'operator') = 'operator' then
    perform private.fail('CN_CARD_ORDER');
  end if;
  return new;
end $$;
create trigger payment_confirmations_bank_only before insert on public.payment_confirmations for each row execute function private.bank_records_only();
create trigger payment_reviews_bank_only before insert on public.payment_reviews for each row execute function private.bank_records_only();
create trigger refund_settlements_bank_only before insert on public.refund_settlements for each row execute function private.bank_records_only();

-- A refund the provider completed has no approving operator when nobody here decided it.
do $$
declare
  found text;
begin
  select c.conname into strict found from pg_constraint c where c.conrelid = 'public.refund_requests'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%approved_by%';
  execute format('alter table public.refund_requests drop constraint %I', found);
end $$;
alter table public.refund_requests add constraint refund_requests_approval check (
  (state in ('approved', 'completed')) = (approved_at is not null) and (state <> 'approved' or approved_by is not null) and (approved_by is null or approved_at is not null));

-- ---------------------------------------------------------------------------
-- A change of mind on a card order
-- ---------------------------------------------------------------------------

create or replace function private.change_allowed(o public.orders, p_receipts integer, p_at timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_receipts = 0 or (o.payment_method = 'card' and o.paid_at is not null
    and p_at < o.paid_at + make_interval(days => (select c.refund_days from private.card_settings c where c.id)))
$$;

-- As migration 20, plus: a change of mind accepted on a card order cannot be refused either.
create or replace function private.refund_requests_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  if old.state in ('rejected', 'completed') and new.customer_note is null and new.hold_reason is null
    and to_jsonb(new) - '{customer_note,hold_reason}'::text[] = to_jsonb(old) - '{customer_note,hold_reason}'::text[]
    and private.feature_on('retention_destruction') then
    return new;
  end if;
  if old.state in ('rejected', 'completed')
    or new.id <> old.id or new.order_id <> old.order_id or new.user_id <> old.user_id or new.reason <> old.reason
    or new.customer_note is distinct from old.customer_note or new.amount_krw <> old.amount_krw
    or new.receipts_at_request <> old.receipts_at_request or new.requested_at <> old.requested_at or new.migrated <> old.migrated
    or new.origin <> old.origin or new.basis_at is distinct from old.basis_at
    or (old.review_started_at is not null and new.review_started_at is distinct from old.review_started_at)
    or (old.approved_at is not null and new.approved_at is distinct from old.approved_at) then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  if new.state = 'rejected' and old.reason = 'change' and (old.receipts_at_request = 0 or private.order_is_card(old.order_id)) then
    raise exception using errcode = 'P0001', message = 'CN_REFUND_REJECT_NOT_ALLOWED';
  end if;
  return new;
end $$;

-- As migration 16; only the condition for a change of mind differs.
create or replace function public.request_refund(p_order uuid, p_reason text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  receipts integer;
  amount integer;
  created uuid;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if private.order_expired(o) then
    perform private.expire_order(o.id);
    return 'cancelled';
  end if;
  if o.status in ('cancelled', 'refund_requested', 'refunded') then
    return o.status;
  end if;
  if p_reason is null or p_reason not in ('change', 'remedy') then
    perform private.fail('CN_REASON_REQUIRED');
  end if;
  if note is not null and not private.refund_text_valid(note, 500) then
    perform private.fail('CN_REFUND_NOTE_INVALID');
  end if;
  select count(*) into receipts from public.download_attempts where order_id = o.id and state = 'receipt_verified';
  if p_reason = 'change' and not private.change_allowed(o, receipts, now()) then
    perform private.fail('CN_CHANGE_OF_MIND_RESTRICTED');
  end if;
  if o.status = 'awaiting_payment' then
    update public.orders
      set status = 'cancelled', refund_reason = p_reason, refund_requested_at = now(), cancel_reason = 'customer', cancelled_at = now()
      where id = o.id;
    insert into public.audit_events (order_id, actor, kind, detail)
      values (o.id, uid, 'cancelled', jsonb_build_object('reason', p_reason));
    return 'cancelled';
  end if;
  -- o.status = 'paid'
  amount := coalesce((select c.amount_krw from public.payment_confirmations c where c.order_id = o.id), o.price_krw);
  insert into public.refund_requests (order_id, user_id, reason, customer_note, amount_krw, receipts_at_request)
    values (o.id, uid, p_reason, note, amount, receipts)
    returning id into created;
  update public.orders set status = 'refund_requested', refund_reason = p_reason, refund_requested_at = now() where id = o.id;
  -- The committed event a future "refund request received" customer notification is keyed on.
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'refund_requested', jsonb_build_object('reason', p_reason, 'refund', created, 'note', note is not null));
  return 'refund_requested';
end $$;

-- As migration 19, with the same condition.
create or replace function public.studio_refund_open_closed(p_order uuid, p_reason text, p_received_at timestamptz, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  o public.orders;
  closed_at timestamptz;
  receipts integer;
  r public.refund_requests;
begin
  if p_reason is null or p_reason not in ('change', 'remedy') then
    perform private.fail('CN_REASON_REQUIRED');
  end if;
  if nullif(btrim(coalesce(p_note, '')), '') is null then
    perform private.fail('CN_REFUND_NOTE_INVALID');
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  select c.requested_at into closed_at from private.account_closures c where c.user_id = o.user_id;
  if closed_at is null then
    perform private.fail('CN_ACCOUNT_NOT_CLOSED');
  end if;
  if o.status <> 'paid' then
    perform private.fail('CN_REFUND_STATE');
  end if;
  if p_received_at is null or p_received_at > now() + interval '5 minutes' or p_received_at < o.created_at then
    perform private.fail('CN_RECEIVED_TIME_INVALID');
  end if;
  select count(*) into receipts from public.download_attempts where order_id = o.id and state = 'receipt_verified';
  if p_reason = 'change' and not private.change_allowed(o, receipts, p_received_at) then
    perform private.fail('CN_CHANGE_OF_MIND_RESTRICTED');
  end if;
  insert into public.refund_requests (order_id, user_id, reason, amount_krw, receipts_at_request, origin, basis_at)
    values (o.id, o.user_id, p_reason,
      coalesce((select c.amount_krw from public.payment_confirmations c where c.order_id = o.id), o.price_krw), receipts, 'operator', p_received_at)
    returning * into r;
  update public.orders set status = 'refund_requested', refund_reason = p_reason, refund_requested_at = now() where id = o.id;
  perform private.refund_note(r, p_note, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'refund_requested', jsonb_build_object('reason', p_reason, 'refund', r.id, 'origin', 'operator'));
  return r.id;
end $$;

-- ---------------------------------------------------------------------------
-- Placing a card order and opening its payment
-- ---------------------------------------------------------------------------

create or replace function private.card_on(p_environment text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_environment in ('sandbox', 'live') and private.feature_on('card_' || p_environment), false)
$$;

-- For the purchase page: can this product be paid by card now, and for how many days a change of mind is accepted.
create or replace function public.card_option(p_slug text, p_environment text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('available', private.card_on(p_environment) and exists (select 1 from public.products p
      join private.card_products c on c.category_id = p.category_id and c.environment = p_environment
      where p.slug = p_slug and p.status = 'published' and p.price_krw >= 980),
    'refund_days', (select s.refund_days from private.card_settings s where s.id))
$$;

-- As place_order, without a bank account or depositor. An unpaid bank-transfer order of the same product that the
-- customer has not reported as paid is cancelled and replaced; any other open order is returned as it is.
create or replace function public.place_card_order(p_slug text, p_consent_document text, p_expected_price integer, p_environment text, p_locale text default 'ko')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  prod public.products;
  doc public.consent_documents;
  existing public.orders;
  created uuid;
begin
  select * into prod from public.products where slug = p_slug for share;
  if not found or array_remove(private.product_blockers(prod.id), 'no_purchase_notice') <> '{}'::text[] then
    perform private.fail('CN_PRODUCT_UNAVAILABLE');
  end if;
  if (public.card_option(p_slug, p_environment) ->> 'available')::boolean is not true then
    perform private.fail('CN_CARD_UNAVAILABLE');
  end if;
  if p_expected_price is distinct from prod.price_krw then
    perform private.fail('CN_PRICE_CHANGED');
  end if;
  doc := private.active_consent(p_consent_document, 'purchase');
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || prod.id::text, 0));
  select * into existing from public.orders
    where user_id = uid and product_id = prod.id and status not in ('cancelled', 'refunded') for update;
  if found then
    if private.order_expired(existing) then
      perform private.expire_order(existing.id);
    elsif existing.status = 'awaiting_payment' and existing.payment_method = 'bank_transfer' and existing.transfer_reported_at is null then
      update public.orders set status = 'cancelled', cancel_reason = 'customer', cancelled_at = now() where id = existing.id;
      insert into public.audit_events (order_id, actor, kind, detail) values (existing.id, uid, 'cancelled', '{"reason": "paid_by_card_instead"}');
    else
      return existing.id;
    end if;
  end if;
  perform set_config('coconenne.locale', case when p_locale in ('ko', 'en') then p_locale else 'ko' end, true);
  insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw, payment_method, payment_environment)
    values (uid, prod.id, prod.current_asset_version_id, prod.title, prod.price_krw, 'card', p_environment)
    returning id into created;
  insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values (uid, created, doc.id, 'purchase', doc.body_sha256, sid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (created, uid, 'order_created', jsonb_build_object('purchase_consent', doc.id, 'payment', 'card', 'environment', p_environment));
  return created;
end $$;

-- What the site's server needs to open the payment window for the caller's own order.
create or replace function public.card_order_open(p_order uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.payment_method <> 'card' or not private.card_on(o.payment_environment) then
    perform private.fail('CN_CARD_UNAVAILABLE');
  end if;
  if private.order_expired(o) then
    perform private.expire_order(o.id);
    return jsonb_build_object('status', 'cancelled');
  end if;
  return jsonb_build_object('status', o.status, 'order_number', o.order_number, 'title', o.title_snapshot, 'amount_krw', o.price_krw,
    'environment', o.payment_environment,
    'provider_product_id', (select c.provider_product_id from private.card_products c join public.products p on p.category_id = c.category_id
      where p.id = o.product_id and c.environment = o.payment_environment),
    'transaction', (select jsonb_build_object('id', t.id, 'status', t.status) from private.card_transactions t where t.order_id = o.id and t.status <> 'canceled'));
end $$;

-- ---------------------------------------------------------------------------
-- Facts from the provider → state here
-- ---------------------------------------------------------------------------

create or replace function private.card_other_open(o public.orders)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders x where x.user_id = o.user_id and x.product_id = o.product_id and x.id <> o.id and x.status not in ('cancelled', 'refunded'))
$$;

-- The one place that moves a card order. Derives the state from the stored transaction and its adjustments, so it gives
-- the same answer however often and in whatever order the facts arrived. The caller holds the order's row lock.
create or replace function private.card_settle(p_transaction text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t private.card_transactions;
  o public.orders;
  refunded bigint;
  disputed boolean;
  full_refund boolean;
begin
  select * into t from private.card_transactions where id = p_transaction for update;
  select * into o from public.orders where id = t.order_id;
  if t.problem = 'mismatch' then
    return 'mismatch';
  end if;
  if t.status <> 'completed' then
    return 'waiting';
  end if;
  select coalesce(sum(a.total) filter (where a.action = 'refund' and a.status = 'approved'), 0),
      count(*) filter (where a.action = 'chargeback' and a.status = 'approved') > count(*) filter (where a.action = 'chargeback_reverse' and a.status = 'approved')
    into refunded, disputed from private.card_adjustments a where a.transaction_id = t.id;
  full_refund := refunded >= t.charged_total;

  if o.status in ('awaiting_payment', 'cancelled') then
    perform pg_advisory_xact_lock(hashtextextended(o.user_id::text || ':' || o.product_id::text, 0));
    if o.status = 'cancelled' and private.card_other_open(o) then
      -- Paid after cancelling, while another order of the same product is open: the money goes back, no second file.
      update private.card_transactions set problem = case when full_refund or disputed then null else 'order_closed' end where id = t.id;
      return 'order_closed';
    end if;
    if o.payment_environment = 'live' then -- a test payment never enters the shop's payment records
      insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref, source)
        values (o.id, t.charged_total, null, t.id, 'provider') on conflict do nothing;
    end if;
    update public.orders set status = 'paid', paid_at = coalesce(t.completed_at, now()) where id = o.id;
    insert into public.notification_outbox (order_id, kind) values (o.id, 'library_ready') on conflict do nothing;
    insert into public.audit_events (order_id, actor, kind, detail)
      values (o.id, null, 'card_payment_completed', jsonb_build_object('transaction', t.id, 'amount_krw', t.charged_total, 'environment', t.environment, 'was', o.status));
    select * into o from public.orders where id = o.id; -- a closed account's payment has just become a refund request
  end if;

  if (full_refund or disputed) and o.status in ('paid', 'refund_requested') then
    if full_refund then
      update public.refund_requests set state = 'completed', approved_at = coalesce(approved_at, now()), completed_at = now()
        where order_id = o.id and state in ('requested', 'reviewing', 'approved');
    end if;
    update public.orders set status = 'refunded', refunded_at = now() where id = o.id;
    update public.download_attempts set state = 'failed' where order_id = o.id and state = 'issued';
    insert into public.audit_events (order_id, actor, kind, detail)
      values (o.id, null, case when full_refund then 'card_refund_completed' else 'card_dispute_opened' end, jsonb_build_object('transaction', t.id, 'refunded', refunded));
    return case when full_refund then 'refunded' else 'disputed' end;
  elsif o.status = 'refunded' and not full_refund and not disputed and not private.card_other_open(o) then
    update public.orders set refunded_at = null, status = case when exists (select 1 from public.refund_requests r
        where r.order_id = o.id and r.state in ('requested', 'reviewing', 'approved')) then 'refund_requested' else 'paid' end where id = o.id;
    insert into public.audit_events (order_id, actor, kind, detail) values (o.id, null, 'card_dispute_reversed', jsonb_build_object('transaction', t.id));
    return 'restored';
  end if;
  return o.status;
end $$;

create or replace function private.card_rank(p_status text)
returns integer language sql immutable set search_path = '' as $$
  select case p_status when 'draft' then 0 when 'ready' then 1 when 'billed' then 2 when 'past_due' then 2 when 'paid' then 3 else 4 end
$$;

create or replace function private.card_apply_transaction(p_environment text, d jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t private.card_transactions;
  target uuid;
  reported timestamptz := (d ->> 'updated_at')::timestamptz;
  newer boolean;
  same boolean;
begin
  select order_id into target from private.card_transactions where id = d ->> 'id' and environment = p_environment;
  if not found then
    return 'unmatched';
  end if;
  perform 1 from public.orders where id = target for update; -- order first, then its transaction, as everywhere
  select * into t from private.card_transactions where id = d ->> 'id' for update;
  newer := t.provider_updated_at is null or reported >= t.provider_updated_at;
  if t.status in ('completed', 'canceled') and d ->> 'status' <> t.status and not (t.status = 'canceled' and d ->> 'status' in ('paid', 'completed')) then
    null; -- final: an older message arrives late
  elsif newer or private.card_rank(d ->> 'status') > private.card_rank(t.status) then
    same := d ->> 'order_id' = t.order_id::text and d ->> 'currency' = 'KRW' and (d ->> 'total')::bigint = t.amount_krw
      and jsonb_array_length(d -> 'items') = 1 and d #>> '{items,0,product_id}' = t.provider_product_id
      and (d #>> '{items,0,quantity}')::integer = 1 and d #>> '{items,0,currency}' = 'KRW' and (d #>> '{items,0,amount}')::bigint = t.amount_krw;
    update private.card_transactions set status = d ->> 'status', provider_updated_at = greatest(provider_updated_at, reported),
      charged_total = (d ->> 'total')::bigint, charged_tax = (d ->> 'tax')::bigint, charged_currency = d ->> 'currency',
      fee = coalesce((d ->> 'fee')::bigint, fee), earnings = coalesce((d ->> 'earnings')::bigint, earnings), payout_currency = coalesce(d ->> 'payout_currency', payout_currency),
      method = coalesce(d ->> 'method', method),
      completed_at = case when d ->> 'status' = 'completed' then coalesce(completed_at, (d ->> 'paid_at')::timestamptz, reported) else completed_at end,
      problem = case when d ->> 'status' in ('paid', 'completed') and same is not true then 'mismatch' when problem = 'mismatch' and same then null else problem end
      where id = t.id;
  elsif d ->> 'status' = 'completed' and t.status = 'completed' then
    update private.card_transactions set fee = coalesce((d ->> 'fee')::bigint, fee), earnings = coalesce((d ->> 'earnings')::bigint, earnings),
      payout_currency = coalesce(d ->> 'payout_currency', payout_currency) where id = t.id;
  end if;
  if d ->> 'error' is not null and (t.last_error_at is null or reported > t.last_error_at) then
    update private.card_transactions set last_error = d ->> 'error', last_error_at = reported where id = t.id;
  end if;
  return private.card_settle(t.id);
end $$;

create or replace function private.card_apply_adjustment(p_environment text, d jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t private.card_transactions;
  target uuid;
  reported timestamptz := (d ->> 'updated_at')::timestamptz;
begin
  select order_id into target from private.card_transactions where id = d ->> 'transaction_id' and environment = p_environment;
  if not found then
    return 'unmatched';
  end if;
  perform 1 from public.orders where id = target for update;
  select * into t from private.card_transactions where id = d ->> 'transaction_id' for update;
  if d ->> 'currency' is distinct from coalesce(t.charged_currency, 'KRW') then
    perform private.fail('CN_CARD_MISMATCH');
  end if;
  insert into private.card_adjustments (id, transaction_id, action, status, total, currency, refund_id, provider_updated_at)
    values (d ->> 'id', t.id, d ->> 'action', d ->> 'status', (d ->> 'total')::bigint, d ->> 'currency',
      case when d ->> 'action' = 'refund' then (select r.id from public.refund_requests r where r.order_id = target and r.state = 'approved') end, reported)
    on conflict (id) do update set status = excluded.status, total = excluded.total, provider_updated_at = excluded.provider_updated_at
      where private.card_adjustments.provider_updated_at <= excluded.provider_updated_at
        and not (private.card_adjustments.status <> 'pending_approval' and excluded.status = 'pending_approval');
  return private.card_settle(t.id);
end $$;

-- One stored event. A failure is recorded and leaves everything else as it was.
create or replace function private.card_event_run(p_event text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e private.card_events;
  result text;
begin
  select * into e from private.card_events where event_id = p_event for update skip locked;
  if not found then
    return 'busy';
  end if;
  if e.processed_at is not null then
    return e.outcome;
  end if;
  begin
    result := case when e.type like 'transaction.%' then private.card_apply_transaction(e.environment, e.data)
      when e.type like 'adjustment.%' then private.card_apply_adjustment(e.environment, e.data) else 'ignored' end;
    update private.card_events set attempts = attempts + 1, outcome = result, error = null,
      processed_at = case when result = 'unmatched' then null else now() end where event_id = p_event;
  exception when others then
    result := 'failed';
    update private.card_events set attempts = attempts + 1, outcome = 'failed', error = left(case when sqlerrm ~ '^CN_[A-Z_]+$' then sqlerrm else sqlstate end, 60) where event_id = p_event;
  end;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- The site's server (secret key only)
-- ---------------------------------------------------------------------------

-- Links a new provider transaction to its order. When another window was faster, returns that one: the caller cancels its own.
create or replace function public.card_transaction_attach(p_order uuid, p_environment text, p_transaction text, p_product text, p_amount integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  usable text;
  e record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.payment_method <> 'card' or o.payment_environment is distinct from p_environment or o.price_krw is distinct from p_amount then
    perform private.fail('CN_CARD_MISMATCH');
  end if;
  select id into usable from private.card_transactions where order_id = o.id and status <> 'canceled';
  if usable is not null then
    return usable;
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  insert into private.card_transactions (id, order_id, environment, provider_product_id, amount_krw) values (p_transaction, o.id, p_environment, p_product, p_amount);
  for e in select event_id from private.card_events where processed_at is null and environment = p_environment
      and (data ->> 'id' = p_transaction or data ->> 'transaction_id' = p_transaction) order by occurred_at loop
    perform private.card_event_run(e.event_id);
  end loop;
  return p_transaction;
end $$;

-- Step 1 of a webhook: keep it. Only after this commits may the provider be told 200.
create or replace function public.card_event_store(p_environment text, p_event text, p_type text, p_occurred_at timestamptz, p_data jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into private.card_events (event_id, environment, type, occurred_at, data) values (p_event, p_environment, p_type, p_occurred_at, p_data)
    on conflict (event_id) do update set deliveries = private.card_events.deliveries + 1;
  return (select deliveries = 1 from private.card_events where event_id = p_event);
end $$;

-- Step 2, repeatable: the named event, or the oldest unfinished ones.
create or replace function public.card_events_process(p_event text default null, p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e record;
  outcomes jsonb := '{}'::jsonb;
  result text;
begin
  for e in select event_id from private.card_events where processed_at is null and (event_id = p_event or (p_event is null and attempts < 50))
      order by occurred_at, event_id limit least(greatest(coalesce(p_limit, 20), 1), 200) loop
    result := private.card_event_run(e.event_id);
    outcomes := jsonb_set(outcomes, array[result], to_jsonb(coalesce((outcomes ->> result)::integer, 0) + 1));
  end loop;
  return outcomes;
end $$;

-- What the provider answered when asked directly: the same path as a webhook, without an inbox row.
create or replace function public.card_facts_apply(p_environment text, p_transaction jsonb, p_adjustments jsonb default '[]'::jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  result text;
begin
  if p_transaction is not null then
    result := private.card_apply_transaction(p_environment, p_transaction);
    update private.card_transactions set checked_at = now() where id = p_transaction ->> 'id';
  end if;
  for a in select * from jsonb_array_elements(coalesce(p_adjustments, '[]'::jsonb)) x(item) order by x.item ->> 'updated_at' loop
    result := private.card_apply_adjustment(p_environment, a);
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- The customer's order page
-- ---------------------------------------------------------------------------

create or replace function public.card_order_state(p_order uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  return (select jsonb_build_object('environment', o.payment_environment, 'order_status', o.status, 'refundable_until', case when o.paid_at is not null
        then o.paid_at + make_interval(days => (select s.refund_days from private.card_settings s where s.id)) end,
      'transaction', case when t.id is null then null else jsonb_build_object('status', t.status, 'problem', t.problem, 'method', t.method, 'failed_at', t.last_error_at,
        'charged_total', t.charged_total, 'currency', t.charged_currency, 'completed_at', t.completed_at) end,
      'adjustments', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'status', a.status, 'total', a.total, 'at', a.provider_updated_at) order by a.provider_updated_at)
        from private.card_adjustments a where a.transaction_id = t.id and a.action in ('refund', 'chargeback', 'chargeback_reverse')), '[]'::jsonb))
    from public.orders o left join lateral (select * from private.card_transactions x where x.order_id = o.id order by x.status = 'canceled', x.created_at desc limit 1) t on true
    where o.id = p_order and o.user_id = uid and o.payment_method = 'card');
end $$;

-- May the server ask the provider about this order now? At most once in ten seconds per order.
create or replace function public.card_check_claim(p_order uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  found_id text;
begin
  update private.card_transactions t set checked_at = now() from public.orders o
    where o.id = t.order_id and o.id = p_order and (o.user_id = uid or public.is_admin()) and t.id = (select x.id from private.card_transactions x
        where x.order_id = p_order order by x.status = 'canceled', x.created_at desc limit 1)
      and (t.checked_at is null or t.checked_at < now() - interval '10 seconds')
    returning t.id into found_id;
  return found_id;
end $$;

-- ---------------------------------------------------------------------------
-- Studio
-- ---------------------------------------------------------------------------

-- Before asking the provider to refund: an approved request, a completed payment, and nothing already under way.
create or replace function public.studio_card_refund_claim(p_refund uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r public.refund_requests := private.refund_for_update(p_refund);
  t private.card_transactions;
begin
  if r.state <> 'approved' then
    perform private.fail('CN_REFUND_NOT_APPROVED');
  end if;
  select * into t from private.card_transactions where order_id = r.order_id and status = 'completed' for update;
  if not found then
    perform private.fail('CN_CARD_NOT_PAID');
  end if;
  if exists (select 1 from public.download_attempts where order_id = r.order_id and state = 'transferring' and expires_at > now()) then
    perform private.fail('CN_REFUND_TRANSFER_ACTIVE');
  end if;
  if t.refund_claimed_at > now() - interval '2 minutes'
     or exists (select 1 from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'pending_approval') then
    perform private.fail('CN_CARD_REFUND_PENDING');
  end if;
  update private.card_transactions set refund_claimed_at = now() where id = t.id;
  insert into public.audit_events (order_id, actor, kind, detail) values (r.order_id, uid, 'card_refund_sent', jsonb_build_object('refund', r.id, 'transaction', t.id));
  return jsonb_build_object('transaction', t.id, 'environment', t.environment,
    'refunded', (select coalesce(sum(a.total), 0) from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'approved'));
end $$;

-- Before refunding part of a payment that stays valid (the customer keeps the file). The rest must remain above zero:
-- a whole refund goes through a refund request, so that its reason and decision are recorded.
create or replace function public.studio_card_partial_claim(p_order uuid, p_amount_krw integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  o public.orders;
  t private.card_transactions;
  refunded bigint;
begin
  select * into o from public.orders where id = p_order for update;
  select * into t from private.card_transactions where order_id = p_order and status = 'completed' for update;
  if o.id is null or t.id is null or o.status <> 'paid' then
    perform private.fail('CN_CARD_NOT_PAID');
  end if;
  if t.refund_claimed_at > now() - interval '2 minutes'
     or exists (select 1 from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'pending_approval') then
    perform private.fail('CN_CARD_REFUND_PENDING');
  end if;
  select coalesce(sum(a.total), 0) into refunded from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'approved';
  if p_amount_krw is null or p_amount_krw < 1 or refunded + p_amount_krw >= t.charged_total then
    perform private.fail('CN_CARD_PARTIAL_INVALID');
  end if;
  update private.card_transactions set refund_claimed_at = now() where id = t.id;
  insert into public.audit_events (order_id, actor, kind, detail) values (o.id, uid, 'card_partial_refund_sent', jsonb_build_object('transaction', t.id, 'amount_krw', p_amount_krw));
  return jsonb_build_object('transaction', t.id, 'environment', t.environment);
end $$;

create or replace function private.card_row(t private.card_transactions)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(t) - '{provider_product_id,refund_claimed_at}'::text[] || jsonb_build_object(
    'order_number', o.order_number, 'title', o.title_snapshot, 'order_status', o.status, 'price_krw', o.price_krw,
    'received', o.first_receipt_at is not null,
    'refunded', coalesce((select sum(a.total) from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'approved'), 0),
    'refund_pending', exists (select 1 from private.card_adjustments a where a.transaction_id = t.id and a.action = 'refund' and a.status = 'pending_approval'),
    'disputed', (select count(*) filter (where a.action = 'chargeback' and a.status = 'approved') > count(*) filter (where a.action = 'chargeback_reverse' and a.status = 'approved')
      or count(*) filter (where a.action = 'chargeback_warning' and a.status = 'approved') > count(*) filter (where a.action = 'chargeback_warning_reverse' and a.status = 'approved')
      from private.card_adjustments a where a.transaction_id = t.id),
    'adjustments', coalesce((select jsonb_agg(to_jsonb(a) - 'transaction_id' order by a.created_at) from private.card_adjustments a where a.transaction_id = t.id), '[]'::jsonb))
  from public.orders o where o.id = t.order_id
$$;

create or replace function public.studio_card_payments(p_environment text, p_filter text default 'all', p_offset integer default 0, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_environment is null or p_environment not in ('sandbox', 'live') or p_filter is null
     or p_filter not in ('all', 'completed', 'waiting', 'failed', 'undelivered', 'refunding', 'refunded', 'partial', 'disputed') or p_offset is null or p_offset < 0 or p_limit is null or p_limit not between 1 and 200 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  return (with r as (select t.created_at, t.id, private.card_row(t) as j from private.card_transactions t where t.environment = p_environment),
    k as (select r.*, array_remove(array['all',
        case when j ->> 'status' = 'completed' then 'completed' end,
        case when j ->> 'status' in ('draft', 'ready', 'billed', 'past_due', 'paid') and j ->> 'order_status' = 'awaiting_payment' then 'waiting' end,
        case when j ->> 'last_error' is not null and j ->> 'status' not in ('paid', 'completed') then 'failed' end,
        case when j ->> 'problem' is not null or (j ->> 'status' = 'completed' and j ->> 'order_status' in ('awaiting_payment', 'cancelled') and (j ->> 'refunded')::bigint < (j ->> 'charged_total')::bigint) then 'undelivered' end,
        case when (j ->> 'refund_pending')::boolean or (j ->> 'status' = 'completed' and j ->> 'order_status' = 'refund_requested') then 'refunding' end,
        case when (j ->> 'refunded')::bigint > 0 and (j ->> 'refunded')::bigint >= (j ->> 'charged_total')::bigint then 'refunded' end,
        case when (j ->> 'refunded')::bigint > 0 and (j ->> 'refunded')::bigint < (j ->> 'charged_total')::bigint then 'partial' end,
        case when (j ->> 'disputed')::boolean then 'disputed' end], null) as tags from r)
    select jsonb_build_object(
      'enabled', private.card_on(p_environment),
      'counts', (select coalesce(jsonb_object_agg(tag, n), '{}'::jsonb) from (select tag, count(*) n from k, unnest(k.tags) tag group by tag) c),
      'rows', coalesce((select jsonb_agg(x.j || jsonb_build_object('tags', to_jsonb(x.tags)) order by x.created_at desc, x.id)
        from (select * from k where p_filter = any (k.tags) order by k.created_at desc, k.id offset p_offset limit p_limit) x), '[]'::jsonb),
      'events', (select jsonb_build_object('total', count(*), 'open', count(*) filter (where e.processed_at is null), 'last_at', max(e.received_at),
          'rows', coalesce((select jsonb_agg(to_jsonb(f) - 'data' || jsonb_build_object('entity', coalesce(f.data ->> 'transaction_id', f.data ->> 'id')) order by f.received_at desc)
            from (select * from private.card_events y where y.environment = p_environment order by y.processed_at is null desc, y.received_at desc limit 30) f), '[]'::jsonb))
        from private.card_events e where e.environment = p_environment)));
end $$;

create or replace function public.studio_card_order(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_agg(private.card_row(t) order by t.created_at desc) from private.card_transactions t where t.order_id = p_order);
end $$;

create or replace function public.studio_card_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('sandbox', private.card_on('sandbox'), 'live', private.card_on('live'),
    'refund_days', (select s.refund_days from private.card_settings s where s.id),
    'products', coalesce((select jsonb_agg(jsonb_build_object('category', c.code, 'name', c.name,
        'count', (select count(*) from public.products p where p.category_id = c.id and p.status = 'published'),
        'prices', (select coalesce(jsonb_agg(distinct p.price_krw), '[]'::jsonb) from public.products p where p.category_id = c.id and p.status = 'published' and p.price_krw is not null),
        'sandbox', (select m.provider_product_id from private.card_products m where m.category_id = c.id and m.environment = 'sandbox'),
        'live', (select m.provider_product_id from private.card_products m where m.category_id = c.id and m.environment = 'live')) order by c.code)
      from public.product_categories c), '[]'::jsonb));
end $$;

create or replace function public.studio_card_product_save(p_environment text, p_category text, p_product text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  target uuid;
  v_product text := nullif(btrim(coalesce(p_product, '')), '');
begin
  select id into target from public.product_categories where code = p_category;
  if target is null or p_environment is null or p_environment not in ('sandbox', 'live') or v_product !~ '^pro_[a-z0-9]{26}$' then
    perform private.fail('CN_CARD_PRODUCT_INVALID');
  end if;
  if v_product is null then
    delete from private.card_products where environment = p_environment and category_id = target;
  else
    insert into private.card_products (environment, category_id, provider_product_id, updated_by) values (p_environment, target, v_product, uid)
      on conflict (environment, category_id) do update set provider_product_id = excluded.provider_product_id, updated_at = now(), updated_by = uid;
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'card_product_mapped', jsonb_build_object('environment', p_environment, 'category', p_category, 'set', v_product is not null));
  return true;
end $$;

-- Seven days is the least the provider's own policy gives consumers in Korea; longer is the owner's choice.
create or replace function public.studio_card_refund_days(p_days integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_days is null or p_days not between 7 and 90 then
    perform private.fail('CN_CARD_DAYS_INVALID');
  end if;
  update private.card_settings set refund_days = p_days, updated_at = now(), updated_by = uid where id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'card_refund_days', jsonb_build_object('days', p_days));
  return true;
end $$;

-- Sales by Seoul day. 'live': bank transfers and real card payments. 'sandbox': test card payments alone.
-- Charged amounts are won. The provider's fees and payouts are its own figures, listed per currency and never converted or added up.
create or replace function public.studio_sales(p_from date, p_to date, p_environment text default 'live')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 or p_environment is null or p_environment not in ('sandbox', 'live') then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  return (with sales as (
      select 'bank_transfer' as method, c.order_id, c.amount_krw::bigint as amount, private.seoul_day(c.confirmed_at) as day
        from public.payment_confirmations c where c.source = 'operator' and p_environment = 'live'
      union all
      select 'card', t.order_id, t.charged_total, private.seoul_day(t.completed_at) from private.card_transactions t
        where t.environment = p_environment and t.status = 'completed' and t.charged_currency = 'KRW'
    ), returns as (
      select 'bank_transfer' as method, s.order_id, s.amount_krw::bigint as amount, private.seoul_day(s.transferred_at) as day, 'refund' as kind
        from public.refund_settlements s where p_environment = 'live'
      union all
      select 'card', t.order_id, case when a.action = 'chargeback_reverse' then -a.total else a.total end, private.seoul_day(a.provider_updated_at),
          case when a.action = 'refund' then 'refund' else 'dispute' end
        from private.card_adjustments a join private.card_transactions t on t.id = a.transaction_id
        where t.environment = p_environment and a.status = 'approved' and a.action in ('refund', 'chargeback', 'chargeback_reverse') and a.currency = 'KRW'
    ), s as (select * from sales where day between p_from and p_to), r as (select * from returns where day between p_from and p_to),
    today as (select private.seoul_day(now()) as d)
    select jsonb_build_object(
      'gross', (select coalesce(sum(amount), 0) from s), 'orders', (select count(*) from s),
      'average', (select round(avg(amount)) from s),
      'refunds', (select coalesce(sum(amount), 0) from r where kind = 'refund'), 'refund_orders', (select count(distinct order_id) from r where kind = 'refund'),
      'disputes', (select coalesce(sum(amount), 0) from r where kind = 'dispute'),
      'today', (select coalesce(sum(amount), 0) from sales, today where day = d),
      'month', (select coalesce(sum(amount), 0) from sales, today where day >= date_trunc('month', d)::date and day <= d),
      'methods', coalesce((select jsonb_agg(jsonb_build_object('method', method, 'orders', n, 'gross', g) order by method) from (select method, count(*) n, sum(amount) g from s group by method) m), '[]'::jsonb),
      'days', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'bank_transfer', coalesce((select sum(amount) from s where s.day = g.day::date and method = 'bank_transfer'), 0),
          'card', coalesce((select sum(amount) from s where s.day = g.day::date and method = 'card'), 0), 'refunds', coalesce((select sum(amount) from r where r.day = g.day::date), 0)) order by g.day)
        from generate_series(p_from, p_to, interval '1 day') g(day)),
      'products', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'colour', colour, 'orders', n, 'gross', g, 'refunded', back) order by g desc, title)
        from (select o.title_snapshot as title, p.colour, count(*) n, sum(s.amount) g, coalesce(sum((select sum(r.amount) from r where r.order_id = s.order_id)), 0) back
          from s join public.orders o on o.id = s.order_id join public.products p on p.id = o.product_id group by 1, 2 order by g desc limit 30) x), '[]'::jsonb),
      'provider', jsonb_build_object(
        'tax', (select coalesce(sum(t.charged_tax), 0) from private.card_transactions t where t.environment = p_environment and t.status = 'completed' and t.charged_currency = 'KRW' and private.seoul_day(t.completed_at) between p_from and p_to),
        'payout', coalesce((select jsonb_agg(jsonb_build_object('currency', c, 'fee', f, 'earnings', e, 'payments', n) order by c) from (
          select t.payout_currency c, sum(t.fee) f, sum(t.earnings) e, count(*) n from private.card_transactions t
          where t.environment = p_environment and t.status = 'completed' and t.payout_currency is not null and private.seoul_day(t.completed_at) between p_from and p_to group by 1) q), '[]'::jsonb),
        'without_figures', (select count(*) from private.card_transactions t where t.environment = p_environment and t.status = 'completed' and t.payout_currency is null and private.seoul_day(t.completed_at) between p_from and p_to)),
      'undelivered', (select count(*) from private.card_transactions t join public.orders o on o.id = t.order_id where t.environment = p_environment
        and (t.problem is not null or (t.status = 'completed' and o.status = 'awaiting_payment')))));
end $$;

-- A customer closing the account while a card payment is open: keep the contact, the payment may still complete.
create or replace function private.card_closure_contact()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.facts ->> 'records_kept')::boolean is not true and exists (select 1 from private.card_transactions t join public.orders o on o.id = t.order_id
      where o.user_id = new.user_id and t.status <> 'canceled') then
    insert into private.closed_account_identity (user_id, email, display_name)
      select new.user_id, u.email::text, (select p.display_name from public.profiles p where p.id = new.user_id) from auth.users u where u.id = new.user_id;
  end if;
  return null;
end $$;
create trigger account_closures_card_contact after insert on private.account_closures for each row execute function private.card_closure_contact();

insert into private.retention_policies values
  ('card', 13, '카드·간편결제 거래 번호와 상태', '결제사 거래 번호, 금액, 결제 수단 종류, 환불 상태 (카드번호 없음)', '결제 확인과 환불', '전자상거래법 시행령 제6조 (5년)', 'statutory',
   'DB private.card_transactions, card_adjustments, card_events', '주문 기록과 같음', '결제·환불 완료일', '주문 기록과 같음', '주문과 분리된 표', 'Supabase, 결제사', '운영자', false);

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.card_option(text, text), public.place_card_order(text, text, integer, text, text), public.card_order_open(uuid),
  public.card_transaction_attach(uuid, text, text, text, integer), public.card_event_store(text, text, text, timestamptz, jsonb), public.card_events_process(text, integer),
  public.card_facts_apply(text, jsonb, jsonb), public.card_order_state(uuid), public.card_check_claim(uuid), public.studio_card_refund_claim(uuid), public.studio_card_partial_claim(uuid, integer),
  public.studio_card_payments(text, text, integer, integer), public.studio_card_order(uuid), public.studio_card_settings(), public.studio_card_product_save(text, text, text),
  public.studio_card_refund_days(integer), public.studio_sales(date, date, text)
  from public, anon, authenticated, service_role;
grant execute on function public.card_option(text, text) to anon, authenticated;
grant execute on function public.place_card_order(text, text, integer, text, text), public.card_order_open(uuid), public.card_order_state(uuid), public.card_check_claim(uuid),
  public.studio_card_refund_claim(uuid), public.studio_card_partial_claim(uuid, integer), public.studio_card_payments(text, text, integer, integer), public.studio_card_order(uuid), public.studio_card_settings(),
  public.studio_card_product_save(text, text, text), public.studio_card_refund_days(integer), public.studio_sales(date, date, text) to authenticated;
grant execute on function public.card_transaction_attach(uuid, text, text, text, integer), public.card_event_store(text, text, text, timestamptz, jsonb),
  public.card_events_process(text, integer), public.card_facts_apply(text, jsonb, jsonb) to service_role;
