-- COCONENNE migration 11: 24-hour payment deadline, automatic cancellation of unpaid orders and
-- deposits found after cancellation (DEC-061). Applies on top of migrations 1–10; edits none of them.
--
-- Owner-confirmed policy (2026-12-12):
--   1. Until a verified full receipt exists, a paid order can still be cancelled/refunded (unchanged:
--      request_refund refuses 'change' only after a receipt_verified attempt; remedies always accepted).
--   2. After a verified receipt, change-of-mind refunds are refused (unchanged, see 1).
--   3. An unpaid order is cancelled automatically 24 hours after it was created.
--
-- Payment is confirmed by hand, so "not confirmed yet" is not "no deposit":
--   * orders.payment_due_at = created_at + 24 h, stored in UTC when the order is created.
--   * At or after the deadline an order still awaiting payment with NO customer transfer notice is
--     cancelled (cancel_reason 'payment_expired') by private.expire_unpaid_orders(), which the database
--     scheduler (pg_cron, supabase/schedule/order_expiry_cron.sql) runs every minute without any page
--     visit. The same rule is applied inline, under the order row lock, whenever an order is touched
--     (place_order, report_transfer, confirm_payment, request_refund), so a missing or late scheduler
--     never changes the outcome: only who records it.
--   * An order whose customer pressed “입금했습니다” before the deadline is NOT cancelled automatically:
--     it waits for the operator, who either confirms the deposit or, after checking the bank, records
--     that no deposit arrived (studio_cancel_unpaid, cancel_reason 'no_deposit'). A notice is refused
--     at or after the deadline.
--   * A deposit found for a cancelled order is never discarded and never opens downloads by itself:
--     the operator records it (studio_late_deposit) and either reopens the order as paid (only for an
--     order cancelled for non-payment, at the exact amount, with no other open order for the product)
--     or marks it for refund, and later records the refund transfer (studio_late_deposit_refunded).
-- Every transition locks the order row first (the lock order of migration 1), is idempotent and audited.

-- ---------------------------------------------------------------------------
-- 1. Deadline and cancellation columns
-- ---------------------------------------------------------------------------

create or replace function private.payment_window()
returns interval language sql immutable as $$ select interval '24 hours' $$;

alter table public.orders
  add column payment_due_at timestamptz,
  add column cancelled_at timestamptz,
  add column cancel_reason text check (cancel_reason in ('customer', 'payment_expired', 'no_deposit'));

-- Existing orders: the deadline was never shown to their customers, so an order still awaiting payment
-- gets a full 24 hours from this migration instead of being cancelled the minute the scheduler starts.
update public.orders set payment_due_at = case when status = 'awaiting_payment'
    then greatest(created_at, now()) + private.payment_window() else created_at + private.payment_window() end;
-- Before this migration only the customer could cancel (request_refund on an unpaid order).
update public.orders set cancel_reason = 'customer', cancelled_at = coalesce(refund_requested_at, created_at)
  where status = 'cancelled';

alter table public.orders alter column payment_due_at set not null;
alter table public.orders add constraint orders_cancel_recorded
  check (status <> 'cancelled' or (cancel_reason is not null and cancelled_at is not null));

-- The deadline is always derived from the stored creation instant; nothing else can set it.
create or replace function private.orders_payment_due()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.payment_due_at := new.created_at + private.payment_window();
  return new;
end $$;

create trigger orders_payment_due before insert on public.orders
  for each row execute function private.orders_payment_due();

create index orders_awaiting_due on public.orders (payment_due_at) where status = 'awaiting_payment';

-- ---------------------------------------------------------------------------
-- 2. Operator payment reviews (operator-only ledger, immutable)
-- ---------------------------------------------------------------------------

-- kind: 'no_deposit'              operator found no deposit for an unpaid order and cancelled it
--       'late_deposit_reinstated' a deposit for a cancelled order; the order was reopened as paid
--       'late_deposit_refund_due' a deposit for a cancelled order that must be sent back
--       'late_deposit_refunded'   that refund transfer was made
-- evidence_ref is an internal reference (bank transaction id or memo), never a statement or account number.
create table public.payment_reviews (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  kind text not null check (kind in ('no_deposit', 'late_deposit_reinstated', 'late_deposit_refund_due', 'late_deposit_refunded')),
  amount_krw integer check (amount_krw is null or amount_krw between 1 and 100000000),
  evidence_ref text not null check (evidence_ref = btrim(evidence_ref) and length(evidence_ref) between 1 and 200),
  recorded_by uuid not null references auth.users (id),
  recorded_at timestamptz not null default now(),
  check ((kind = 'no_deposit') = (amount_krw is null))
);

create unique index payment_reviews_one_no_deposit on public.payment_reviews (order_id) where kind = 'no_deposit';
create unique index payment_reviews_one_late_deposit on public.payment_reviews (order_id)
  where kind in ('late_deposit_reinstated', 'late_deposit_refund_due');
create unique index payment_reviews_one_refund on public.payment_reviews (order_id) where kind = 'late_deposit_refunded';

create trigger payment_reviews_immutable before update or delete on public.payment_reviews
  for each row execute function private.forbid_change();

alter table public.payment_reviews enable row level security;
revoke all on public.payment_reviews from public, anon, authenticated, service_role;
grant select on public.payment_reviews to authenticated;
create policy payment_reviews_read on public.payment_reviews for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 3. Expiry: one rule, applied by the scheduler and inline
-- ---------------------------------------------------------------------------

create or replace function private.order_expired(o public.orders)
returns boolean language sql stable set search_path = '' as $$
  select o.status = 'awaiting_payment' and o.transfer_reported_at is null and o.payment_due_at <= now()
$$;

-- Cancels one order if (and only if) the rule above holds. The caller must hold the order row lock.
create or replace function private.expire_order(p_order uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  due timestamptz;
begin
  update public.orders set status = 'cancelled', cancel_reason = 'payment_expired', cancelled_at = now()
    where id = p_order and status = 'awaiting_payment' and transfer_reported_at is null and payment_due_at <= now()
    returning payment_due_at into due;
  if not found then
    return false;
  end if;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (p_order, null, 'order_expired', jsonb_build_object('due', due));
  return true;
end $$;

-- Last scheduler run (one row), so Studio and the state check can tell whether the scheduler runs.
create table private.order_expiry_runs (
  id boolean primary key default true check (id),
  last_run_at timestamptz not null,
  last_cancelled integer not null,
  total_cancelled bigint not null default 0
);
revoke all on private.order_expiry_runs from public, anon, authenticated, service_role;

-- The scheduled job. Orders locked by a concurrent confirmation, notice or refund are skipped this run
-- and re-checked on the next one (their state may have changed). Safe to run repeatedly or concurrently.
create or replace function private.expire_unpaid_orders(p_limit integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  cancelled integer := 0;
begin
  for target in
    select id from public.orders
      where status = 'awaiting_payment' and transfer_reported_at is null and payment_due_at <= now()
      order by payment_due_at
      limit greatest(1, least(coalesce(p_limit, 500), 5000))
      for update skip locked
  loop
    if private.expire_order(target) then
      cancelled := cancelled + 1;
    end if;
  end loop;
  insert into private.order_expiry_runs (id, last_run_at, last_cancelled, total_cancelled) values (true, now(), cancelled, cancelled)
    on conflict (id) do update set last_run_at = excluded.last_run_at, last_cancelled = excluded.last_cancelled,
      total_cancelled = private.order_expiry_runs.total_cancelled + excluded.last_cancelled;
  return cancelled;
end $$;

revoke all on function private.payment_window(), private.order_expired(public.orders), private.expire_order(uuid),
  private.expire_unpaid_orders(integer) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Existing transitions apply the deadline
-- ---------------------------------------------------------------------------

-- As migration 7, plus: an expired open order for the same product is cancelled first, so the customer
-- gets a new order (and a new deadline) instead of the expired one.
create or replace function public.place_order(p_slug text, p_consent_document text, p_account uuid, p_depositor text, p_expected_price integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  prod public.products;
  doc public.consent_documents;
  acct private.payment_accounts;
  depositor text := btrim(coalesce(p_depositor, ''));
  existing public.orders;
  created uuid;
begin
  select * into prod from public.products where slug = p_slug for share;
  if not found or array_remove(private.product_blockers(prod.id), 'no_purchase_notice') <> '{}'::text[] then
    perform private.fail('CN_PRODUCT_UNAVAILABLE');
  end if;
  if p_expected_price is distinct from prod.price_krw then
    perform private.fail('CN_PRICE_CHANGED');
  end if;
  doc := private.active_consent(p_consent_document, 'purchase');
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || prod.id::text, 0));
  select * into existing from public.orders
    where user_id = uid and product_id = prod.id and status <> 'cancelled' for update;
  if found then
    if not private.order_expired(existing) then
      return existing.id; -- a repeated submission keeps the original order and its payment instructions
    end if;
    perform private.expire_order(existing.id);
  end if;
  if length(depositor) not between 1 and 40 then
    perform private.fail('CN_DEPOSITOR_REQUIRED');
  end if;
  select * into acct from private.payment_accounts where id = p_account for share;
  if not found or acct.status <> 'active' then
    perform private.fail(case when private.has_active_account() then 'CN_ACCOUNT_UNAVAILABLE' else 'CN_NO_PAYMENT_ACCOUNT' end);
  end if;
  insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw)
    values (uid, prod.id, prod.current_asset_version_id, prod.title, prod.price_krw)
    returning id into created;
  insert into public.order_payments (order_id, user_id, account_id, bank_name, account_number, account_holder, amount_krw, depositor_name)
    values (created, uid, acct.id, acct.bank_name, acct.account_number, acct.account_holder, prod.price_krw, depositor);
  insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values (uid, created, doc.id, 'purchase', doc.body_sha256, sid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (created, uid, 'order_created', jsonb_build_object('purchase_consent', doc.id, 'account', acct.id));
  return created;
end $$;

-- As migration 8, plus the deadline: a notice is accepted only before payment_due_at. At or after it the
-- order is cancelled in this call (as the scheduler would) and null is returned: nothing is queued.
create or replace function public.report_transfer(p_order uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if private.order_expired(o) then
    perform private.expire_order(o.id);
    return null;
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  if o.transfer_reported_at is not null then
    return o.transfer_reported_at; -- repeated presses change nothing and queue nothing
  end if;
  update public.orders set transfer_reported_at = now() where id = o.id returning transfer_reported_at into o.transfer_reported_at;
  insert into public.audit_events (order_id, actor, kind) values (o.id, uid, 'transfer_reported');
  insert into public.notification_outbox (order_id, kind) values (o.id, 'transfer_reported')
    on conflict do nothing;
  return o.transfer_reported_at;
end $$;

-- As migration 7, plus: an order past its deadline without a customer notice is cancelled here and
-- 'expired' returned (whichever of this call and the scheduler locks the order first decides; both
-- outcomes are recorded). A deposit for it is then recorded with studio_late_deposit.
create or replace function public.confirm_payment(p_order uuid, p_evidence_ref text, p_amount_krw integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  o public.orders;
begin
  if p_evidence_ref is null or length(btrim(p_evidence_ref)) not between 1 and 200 then
    perform private.fail('CN_EVIDENCE_REQUIRED');
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status = 'paid' then
    return 'already_confirmed';
  end if;
  if private.order_expired(o) then
    perform private.expire_order(o.id);
    return 'expired';
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  if p_amount_krw is distinct from o.price_krw then
    perform private.fail('CN_AMOUNT_MISMATCH');
  end if;
  insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref)
    values (o.id, p_amount_krw, uid, btrim(p_evidence_ref));
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  insert into public.notification_outbox (order_id, kind) values (o.id, 'library_ready')
    on conflict do nothing;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'payment_confirmed', jsonb_build_object('amount_krw', p_amount_krw));
  return 'confirmed';
end $$;

-- As migration 1, plus cancellation details. The refund rule is unchanged and decided under the order
-- row lock, which finish_download also takes first: a change-of-mind request is refused only if a
-- receipt_verified attempt exists when it runs. Issued, transferring, failed and ambiguous attempts do not
-- count; a refund that wins the lock stops the in-flight attempt from being verified (finish_download
-- requires a paid order).
create or replace function public.request_refund(p_order uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  o public.orders;
  next_status text;
begin
  select * into o from public.orders where id = p_order and user_id = uid for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if private.order_expired(o) then
    perform private.expire_order(o.id);
    return 'cancelled';
  end if;
  if o.status in ('cancelled', 'refund_requested') then
    return o.status;
  end if;
  if p_reason is null or p_reason not in ('change', 'remedy') then
    perform private.fail('CN_REASON_REQUIRED');
  end if;
  if p_reason = 'change' and exists (
    select 1 from public.download_attempts where order_id = o.id and state = 'receipt_verified'
  ) then
    perform private.fail('CN_CHANGE_OF_MIND_RESTRICTED');
  end if;
  if o.status = 'awaiting_payment' then
    next_status := 'cancelled';
    update public.orders
      set status = 'cancelled', refund_reason = p_reason, refund_requested_at = now(), cancel_reason = 'customer', cancelled_at = now()
      where id = o.id;
  else
    next_status := 'refund_requested';
    update public.orders set status = 'refund_requested', refund_reason = p_reason, refund_requested_at = now() where id = o.id;
  end if;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, next_status, jsonb_build_object('reason', p_reason));
  return next_status;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Operator decisions (full Studio authorization in SQL)
-- ---------------------------------------------------------------------------

create or replace function private.evidence(p_ref text)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if p_ref is null or length(btrim(p_ref)) not between 1 and 200 then
    perform private.fail('CN_EVIDENCE_REQUIRED');
  end if;
  return btrim(p_ref);
end $$;

-- The operator checked the bank account and found no deposit for an unpaid order (typically one held by
-- a customer notice past its deadline). Returns 'cancelled', or the current status if already cancelled.
create or replace function public.studio_cancel_unpaid(p_order uuid, p_evidence_ref text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  ref text := private.evidence(p_evidence_ref);
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if o.status = 'cancelled' then
    return 'already_cancelled';
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  update public.orders set status = 'cancelled', cancel_reason = 'no_deposit', cancelled_at = now() where id = o.id;
  insert into public.payment_reviews (order_id, kind, evidence_ref, recorded_by) values (o.id, 'no_deposit', ref, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'order_cancelled_no_deposit', jsonb_build_object('reported', o.transfer_reported_at is not null,
      'past_due', o.payment_due_at <= now()));
  return 'cancelled';
end $$;

-- A deposit found for a cancelled order. p_resolution 'reinstate': the order becomes paid (downloads open)
-- only if it was cancelled for non-payment (not by the customer), the amount equals the order amount and the
-- customer has no other open order for the product. 'refund': recorded as owed back to the customer.
-- One deposit record per order; a repeat returns the recorded resolution without changing anything.
create or replace function public.studio_late_deposit(p_order uuid, p_amount_krw integer, p_evidence_ref text, p_resolution text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  ref text := private.evidence(p_evidence_ref);
  o public.orders;
  recorded text;
begin
  if p_resolution is null or p_resolution not in ('reinstate', 'refund') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  if p_amount_krw is null or p_amount_krw not between 1 and 100000000 then
    perform private.fail('CN_AMOUNT_MISMATCH');
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  select kind into recorded from public.payment_reviews
    where order_id = o.id and kind in ('late_deposit_reinstated', 'late_deposit_refund_due');
  if found then
    return recorded;
  end if;
  if o.status <> 'cancelled' then
    perform private.fail('CN_NOT_CANCELLED');
  end if;
  if p_resolution = 'reinstate' then
    if o.cancel_reason not in ('payment_expired', 'no_deposit') then
      perform private.fail('CN_REINSTATE_NOT_ALLOWED');
    end if;
    if p_amount_krw <> o.price_krw then
      perform private.fail('CN_AMOUNT_MISMATCH');
    end if;
    perform pg_advisory_xact_lock(hashtextextended(o.user_id::text || ':' || o.product_id::text, 0)); -- as place_order
    if exists (select 1 from public.orders where user_id = o.user_id and product_id = o.product_id and status <> 'cancelled') then
      perform private.fail('CN_OPEN_ORDER_EXISTS');
    end if;
    insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref)
      values (o.id, p_amount_krw, uid, ref);
    update public.orders set status = 'paid', paid_at = now() where id = o.id;
    insert into public.notification_outbox (order_id, kind) values (o.id, 'library_ready') on conflict do nothing;
    insert into public.payment_reviews (order_id, kind, amount_krw, evidence_ref, recorded_by)
      values (o.id, 'late_deposit_reinstated', p_amount_krw, ref, uid);
    insert into public.audit_events (order_id, actor, kind, detail)
      values (o.id, uid, 'late_deposit_reinstated', jsonb_build_object('amount_krw', p_amount_krw, 'cancel_reason', o.cancel_reason));
    return 'late_deposit_reinstated';
  end if;
  insert into public.payment_reviews (order_id, kind, amount_krw, evidence_ref, recorded_by)
    values (o.id, 'late_deposit_refund_due', p_amount_krw, ref, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (o.id, uid, 'late_deposit_refund_due', jsonb_build_object('amount_krw', p_amount_krw, 'cancel_reason', o.cancel_reason));
  return 'late_deposit_refund_due';
end $$;

-- The refund transfer for a deposit recorded as owed. Idempotent.
create or replace function public.studio_late_deposit_refunded(p_order uuid, p_evidence_ref text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  ref text := private.evidence(p_evidence_ref);
  owed public.payment_reviews;
begin
  perform 1 from public.orders where id = p_order for update;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  if exists (select 1 from public.payment_reviews where order_id = p_order and kind = 'late_deposit_refunded') then
    return 'already_refunded';
  end if;
  select * into owed from public.payment_reviews where order_id = p_order and kind = 'late_deposit_refund_due';
  if not found then
    perform private.fail('CN_NO_REFUND_DUE');
  end if;
  insert into public.payment_reviews (order_id, kind, amount_krw, evidence_ref, recorded_by)
    values (p_order, 'late_deposit_refunded', owed.amount_krw, ref, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (p_order, uid, 'late_deposit_refunded', jsonb_build_object('amount_krw', owed.amount_krw));
  return 'refunded';
end $$;

-- Whether the scheduler runs: last run, and open orders past their deadline that it has not cancelled
-- (more than two minutes late). Operators only.
create or replace function public.studio_order_expiry_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  run private.order_expiry_runs;
begin
  perform private.require_admin();
  select * into run from private.order_expiry_runs where id;
  return jsonb_build_object(
    'last_run_at', run.last_run_at,
    'last_cancelled', run.last_cancelled,
    'overdue', (select count(*) from public.orders where status = 'awaiting_payment' and transfer_reported_at is null
      and payment_due_at <= now() - interval '2 minutes'),
    'held', (select count(*) from public.orders where status = 'awaiting_payment' and transfer_reported_at is not null
      and payment_due_at <= now()),
    'refund_due', (select count(*) from public.payment_reviews d where d.kind = 'late_deposit_refund_due'
      and not exists (select 1 from public.payment_reviews r where r.order_id = d.order_id and r.kind = 'late_deposit_refunded')));
end $$;

-- ---------------------------------------------------------------------------
-- 6. Privileges
-- ---------------------------------------------------------------------------

revoke all on function private.evidence(text) from public, anon, authenticated, service_role;
revoke execute on function public.studio_cancel_unpaid(uuid, text), public.studio_late_deposit(uuid, integer, text, text),
  public.studio_late_deposit_refunded(uuid, text), public.studio_order_expiry_status() from public, anon, service_role;
grant execute on function public.studio_cancel_unpaid(uuid, text), public.studio_late_deposit(uuid, integer, text, text),
  public.studio_late_deposit_refunded(uuid, text), public.studio_order_expiry_status() to authenticated;
