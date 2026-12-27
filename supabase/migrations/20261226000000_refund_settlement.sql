-- Migration 16: refund management and manual settlement for paid orders.
--
-- Applies on top of migrations 1–15 and edits none of them. Owner policy (DEC-061, unchanged): until the first
-- verified full-file receipt a paid order can be refunded for a change of mind; after it, change-of-mind requests
-- are refused while remedy requests (defective file, wrong product, material discrepancy, other statutory rights)
-- stay open. Only download_attempts.state = 'receipt_verified' counts as a receipt: issued, transferring, failed,
-- ambiguous or expired attempts never do, and PDF 저장 clicks (download_save_events, migration 15) play no part.
--
-- Lifecycle (one row per request in public.refund_requests; earlier requests are kept, never rewritten):
--   requested ──► reviewing ──► approved ──► completed        (orders.status: refund_requested … refunded)
--        │             │
--        └─────────────┴──► rejected                          (orders.status back to paid: downloads reopen)
--   * requested  the customer's request (request_refund). The order becomes refund_requested in the same
--                transaction, which suspends new downloads (issue_download and begin_download require 'paid').
--   * reviewing  optional: an operator started the review (studio_refund_begin_review).
--   * approved   an operator approved a full refund (studio_refund_approve). No money has moved: the customer sees
--                “환불 승인 · 송금 대기”. Approval is never shown or counted as a completed refund.
--   * completed  an operator recorded the manual bank transfer (studio_refund_complete): exact full amount, actual
--                transfer time, an evidence reference and an explicit confirmation. One immutable settlement row;
--                the order becomes 'refunded' and stays without downloads for good.
--   * rejected   an operator refused the request with a customer-facing reason (studio_refund_reject). The order
--                returns to 'paid', so downloads reopen under the unchanged rules (active download notice, the
--                order's own verified file). The customer may later file a new request (e.g. a remedy); the
--                rejected row stays as history.
-- A completed or rejected request is final: no function reopens it, and a trigger refuses any direct change.
--
-- Money: full refunds only. The refundable amount is fixed when the request is made: the confirmed payment
-- amount (payment_confirmations.amount_krw; the order price only for an order without one). The application
-- never initiates a transfer and stores no customer bank account: the refund destination is arranged outside
-- this database (docs/COMMERCE.md “Refund settlement”). Evidence is an internal reference, never an account
-- number or a statement.
--
-- Concurrency: every transition locks the order row first (the lock order of migrations 1 and 11), then the
-- request row. Customer requests are idempotent while one is active (at most one active request per order,
-- also enforced by a partial unique index). Conflicting operator decisions serialise on the order lock; the
-- loser gets CN_REFUND_STATE (or the same answer again when it repeats the winner's decision). Settlement is
-- refused while a download transfer that began before the request could still be receiving bytes
-- (CN_REFUND_TRANSFER_ACTIVE); a transfer that finishes after the request is never verified (finish_download
-- requires a paid order), so it can never end change-of-mind eligibility retroactively.
--
-- Late deposits for cancelled orders keep their own ledger (payment_reviews, migration 11) and are not refunds
-- of a paid order: nothing here touches them, except that a refunded order no longer blocks reopening another.
-- Repurchase: a refunded order is no longer "open", so the same customer can order the same product again.
--
-- Existing data: order rows keep every column value; orders already in 'refund_requested' get one request row
-- (state 'requested', marked migrated) so the operator can review them. Receipts, consent records, payment
-- snapshots, confirmations and the notification outbox are not modified.

-- ---------------------------------------------------------------------------
-- 1. Orders: 'refunded' status and repurchase after a refund
-- ---------------------------------------------------------------------------

alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('awaiting_payment', 'paid', 'cancelled', 'refund_requested', 'refunded'));
alter table public.orders add column refunded_at timestamptz;
alter table public.orders add constraint orders_refund_recorded check ((status = 'refunded') = (refunded_at is not null));

-- A refunded order no longer counts as the customer's open order for that product.
drop index public.orders_one_open_per_product;
create unique index orders_one_open_per_product on public.orders (user_id, product_id)
  where status not in ('cancelled', 'refunded');

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

-- Free text written by a customer or an operator: trimmed, 1..max characters, line breaks allowed, no other
-- control or invisible formatting characters.
create or replace function private.refund_text_valid(p_text text, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select p_text is not null and p_text = btrim(p_text) and char_length(p_text) between 1 and p_max
    and p_text !~ '[\x01-\x09\x0b-\x1f\x7f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]'
$$;

create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  user_id uuid not null references auth.users (id),
  reason text not null check (reason in ('change', 'remedy')),
  -- The customer's own explanation (optional), shown to operators; never rewritten.
  customer_note text check (customer_note is null or private.refund_text_valid(customer_note, 500)),
  state text not null default 'requested' check (state in ('requested', 'reviewing', 'approved', 'rejected', 'completed')),
  -- The full refundable amount, fixed at request time (the confirmed payment amount).
  amount_krw integer not null check (amount_krw between 0 and 100000000),
  -- Evidence at request time: verified full receipts of the order (0 for every change-of-mind request).
  receipts_at_request integer not null default 0 check (receipts_at_request >= 0),
  requested_at timestamptz not null default now(),
  review_started_at timestamptz,
  review_started_by uuid references auth.users (id),
  approved_at timestamptz,
  approved_by uuid references auth.users (id),
  rejected_at timestamptz,
  rejected_by uuid references auth.users (id),
  -- Customer-facing explanation of a rejection (required with it). Internal notes live in refund_notes.
  rejection_reason text check (rejection_reason is null or private.refund_text_valid(rejection_reason, 500)),
  -- When the money actually left (the operator's recorded transfer time), set only with the settlement.
  completed_at timestamptz,
  -- true: created by this migration for an order that was already refund_requested.
  migrated boolean not null default false,
  check ((state = 'rejected') = (rejected_at is not null and rejected_by is not null and rejection_reason is not null)),
  check ((state in ('approved', 'completed')) = (approved_at is not null and approved_by is not null)),
  check ((state = 'completed') = (completed_at is not null)),
  check ((review_started_at is null) = (review_started_by is null))
);

create index refund_requests_order on public.refund_requests (order_id, requested_at);
create index refund_requests_state on public.refund_requests (state, requested_at);
create index refund_requests_user on public.refund_requests (user_id, requested_at desc);
-- At most one active request per order, and at most one completed refund per order.
create unique index refund_requests_one_active on public.refund_requests (order_id) where state in ('requested', 'reviewing', 'approved');
create unique index refund_requests_one_completed on public.refund_requests (order_id) where state = 'completed';

-- Request rows move forward only. Identity, reason, note, amount and request time never change; a completed or
-- rejected request never changes again; rows are never deleted.
create or replace function private.refund_requests_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  if old.state in ('rejected', 'completed')
    or new.id <> old.id or new.order_id <> old.order_id or new.user_id <> old.user_id or new.reason <> old.reason
    or new.customer_note is distinct from old.customer_note or new.amount_krw <> old.amount_krw
    or new.receipts_at_request <> old.receipts_at_request or new.requested_at <> old.requested_at or new.migrated <> old.migrated
    or (old.review_started_at is not null and new.review_started_at is distinct from old.review_started_at)
    or (old.approved_at is not null and new.approved_at is distinct from old.approved_at) then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  return new;
end $$;

create trigger refund_requests_guard before update or delete on public.refund_requests
  for each row execute function private.refund_requests_guard();

-- The manual bank transfer of one approved refund. Immutable; one per request and one per order.
create table public.refund_settlements (
  id bigint generated always as identity primary key,
  refund_id uuid not null unique references public.refund_requests (id),
  order_id uuid not null unique references public.orders (id),
  amount_krw integer not null check (amount_krw between 0 and 100000000),
  -- When the operator made the transfer (entered by the operator), distinct from when it was recorded.
  transferred_at timestamptz not null,
  -- Internal reference (bank transaction id or memo), never an account number or a statement.
  evidence_ref text not null check (evidence_ref = btrim(evidence_ref) and length(evidence_ref) between 1 and 200),
  recorded_by uuid not null references auth.users (id),
  recorded_at timestamptz not null default now()
);

create trigger refund_settlements_immutable before update or delete on public.refund_settlements
  for each row execute function private.forbid_change();

-- Internal operator notes about a refund (never shown to the customer). Append-only.
create table public.refund_notes (
  id bigint generated always as identity primary key,
  refund_id uuid not null references public.refund_requests (id),
  order_id uuid not null references public.orders (id),
  body text not null check (private.refund_text_valid(body, 1000)),
  written_by uuid not null references auth.users (id),
  written_at timestamptz not null default now()
);

create index refund_notes_refund on public.refund_notes (refund_id, id);

create trigger refund_notes_immutable before update or delete on public.refund_notes
  for each row execute function private.forbid_change();

-- Existing orders already waiting for a refund decision: one request each, recoverable in Studio. Nothing about the
-- order itself changes.
insert into public.refund_requests (order_id, user_id, reason, amount_krw, receipts_at_request, requested_at, migrated)
select o.id, o.user_id, coalesce(o.refund_reason, 'remedy'),
  coalesce((select c.amount_krw from public.payment_confirmations c where c.order_id = o.id), o.price_krw),
  (select count(*) from public.download_attempts a where a.order_id = o.id and a.state = 'receipt_verified'),
  coalesce(o.refund_requested_at, o.paid_at, o.created_at), true
from public.orders o where o.status = 'refund_requested';

-- ---------------------------------------------------------------------------
-- 3. Row level security and privileges
-- ---------------------------------------------------------------------------

alter table public.refund_requests enable row level security;
alter table public.refund_settlements enable row level security;
alter table public.refund_notes enable row level security;
revoke all on public.refund_requests, public.refund_settlements, public.refund_notes from public, anon, authenticated, service_role;

-- Customers read their own requests (columns a customer may see: no operator ids); operators read everything through
-- the Studio functions below, and may also read these columns directly.
grant select (id, order_id, reason, customer_note, state, amount_krw, requested_at, review_started_at, approved_at,
  rejected_at, rejection_reason, completed_at) on public.refund_requests to authenticated;
create policy refund_requests_read on public.refund_requests for select to authenticated
  using ((user_id = (select auth.uid()) and (select public.session_is_active())) or (select public.is_admin()));
-- Settlements and notes: operators only.
grant select on public.refund_settlements, public.refund_notes to authenticated;
create policy refund_settlements_read on public.refund_settlements for select to authenticated using ((select public.is_admin()));
create policy refund_notes_read on public.refund_notes for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 4. Customer request (replaces migration 11's request_refund; adds an optional explanation)
-- ---------------------------------------------------------------------------

-- Returns the order's resulting status: 'cancelled' (unpaid order cancelled by the customer, or expired),
-- 'refund_requested' (a request exists now: new, or the one already active), 'refunded' (already refunded).
-- An active request is never duplicated: a repeat (any reason) returns 'refund_requested' and changes nothing.
-- After a rejection the order is paid again and a new request is a new row; the rejected one stays.
drop function public.request_refund(uuid, text);
create function public.request_refund(p_order uuid, p_reason text, p_note text default null)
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
  if p_reason = 'change' and receipts > 0 then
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

-- ---------------------------------------------------------------------------
-- 5. Operator decisions (full Studio authorization: grant + aal2 + registered session, in SQL)
-- ---------------------------------------------------------------------------

-- Locks the request's order, then the request, and returns the request. The order id is read first without a
-- lock only to find the order; everything is re-read under the locks.
create or replace function private.refund_for_update(p_refund uuid)
returns public.refund_requests language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  r public.refund_requests;
begin
  select order_id into target from public.refund_requests where id = p_refund;
  if not found then
    perform private.fail('CN_REFUND_NOT_FOUND');
  end if;
  perform 1 from public.orders where id = target for update;
  select * into r from public.refund_requests where id = p_refund for update;
  return r;
end $$;

-- An optional internal note written together with a decision (empty = none).
create or replace function private.refund_note(r public.refund_requests, p_note text, p_by uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if note is null then
    return;
  end if;
  if not private.refund_text_valid(note, 1000) then
    perform private.fail('CN_REFUND_NOTE_INVALID');
  end if;
  insert into public.refund_notes (refund_id, order_id, body, written_by) values (r.id, r.order_id, note, p_by);
end $$;

create or replace function public.studio_refund_begin_review(p_refund uuid, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r public.refund_requests := private.refund_for_update(p_refund);
begin
  if r.state = 'reviewing' then
    return 'reviewing';
  end if;
  if r.state <> 'requested' then
    perform private.fail('CN_REFUND_STATE');
  end if;
  update public.refund_requests set state = 'reviewing', review_started_at = now(), review_started_by = uid where id = r.id;
  perform private.refund_note(r, p_note, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_review_started', jsonb_build_object('refund', r.id));
  return 'reviewing';
end $$;

-- Approval: a decision to refund the full amount. It moves no money and does not complete anything.
create or replace function public.studio_refund_approve(p_refund uuid, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r public.refund_requests := private.refund_for_update(p_refund);
begin
  if r.state = 'approved' then
    return 'approved';
  end if;
  if r.state not in ('requested', 'reviewing') then
    perform private.fail('CN_REFUND_STATE');
  end if;
  update public.refund_requests set state = 'approved', approved_at = now(), approved_by = uid where id = r.id;
  perform private.refund_note(r, p_note, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_approved', jsonb_build_object('refund', r.id, 'amount_krw', r.amount_krw));
  return 'approved';
end $$;

-- Rejection with a customer-facing reason. The order is paid again, so downloads reopen under the usual rules.
-- An approved request is not rejected here (approval is a commitment to refund): settle it instead.
create or replace function public.studio_refund_reject(p_refund uuid, p_reason text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_reason text := btrim(coalesce(p_reason, ''));
  r public.refund_requests;
begin
  if not private.refund_text_valid(v_reason, 500) then
    perform private.fail('CN_REJECTION_REASON_REQUIRED');
  end if;
  r := private.refund_for_update(p_refund);
  if r.state = 'rejected' then
    return 'rejected';
  end if;
  if r.state not in ('requested', 'reviewing') then
    perform private.fail('CN_REFUND_STATE');
  end if;
  update public.refund_requests set state = 'rejected', rejected_at = now(), rejected_by = uid, rejection_reason = v_reason where id = r.id;
  update public.orders set status = 'paid' where id = r.order_id and status = 'refund_requested';
  perform private.refund_note(r, p_note, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_rejected', jsonb_build_object('refund', r.id));
  return 'rejected';
end $$;

-- The manual bank transfer of an approved refund. Requires the exact full amount, the actual transfer time (not in
-- the future, not before the request), an evidence reference and an explicit confirmation. A repeat after success
-- returns 'already_completed' and records nothing.
create or replace function public.studio_refund_complete(p_refund uuid, p_amount_krw integer, p_transferred_at timestamptz,
  p_evidence_ref text, p_confirmed boolean, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  ref text := private.evidence(p_evidence_ref);
  r public.refund_requests;
  o public.orders;
begin
  if p_confirmed is not true then
    perform private.fail('CN_TRANSFER_CONFIRM_REQUIRED');
  end if;
  r := private.refund_for_update(p_refund);
  if r.state = 'completed' then
    return 'already_completed';
  end if;
  if r.state <> 'approved' then
    perform private.fail('CN_REFUND_NOT_APPROVED');
  end if;
  select * into o from public.orders where id = r.order_id;
  if o.status <> 'refund_requested' then
    perform private.fail('CN_REFUND_STATE');
  end if;
  if p_amount_krw is distinct from r.amount_krw then
    perform private.fail('CN_REFUND_AMOUNT_MISMATCH');
  end if;
  if p_transferred_at is null or p_transferred_at > now() + interval '5 minutes'
    or p_transferred_at < date_trunc('minute', r.requested_at) then
    perform private.fail('CN_TRANSFER_TIME_INVALID');
  end if;
  -- A transfer that began before the request may still be streaming the file: wait for its lease to end.
  if exists (select 1 from public.download_attempts where order_id = r.order_id and state = 'transferring' and expires_at > now()) then
    perform private.fail('CN_REFUND_TRANSFER_ACTIVE');
  end if;
  insert into public.refund_settlements (refund_id, order_id, amount_krw, transferred_at, evidence_ref, recorded_by)
    values (r.id, r.order_id, r.amount_krw, p_transferred_at, ref, uid);
  update public.refund_requests set state = 'completed', completed_at = p_transferred_at where id = r.id;
  update public.orders set status = 'refunded', refunded_at = p_transferred_at where id = r.order_id;
  perform private.refund_note(r, p_note, uid);
  -- The committed event a future "refund completed" customer notification is keyed on.
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_completed', jsonb_build_object('refund', r.id, 'amount_krw', r.amount_krw));
  return 'completed';
end $$;

-- A standalone internal note (any state, including final ones).
create or replace function public.studio_refund_note(p_refund uuid, p_note text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r public.refund_requests;
begin
  if nullif(btrim(coalesce(p_note, '')), '') is null then
    perform private.fail('CN_REFUND_NOTE_INVALID');
  end if;
  select * into r from public.refund_requests where id = p_refund;
  if not found then
    perform private.fail('CN_REFUND_NOT_FOUND');
  end if;
  perform private.refund_note(r, p_note, uid);
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Studio reads (operators only; customer identity needs auth.users, hence security definer)
-- ---------------------------------------------------------------------------

-- Refund list. p_state: null or 'open' (requested, reviewing, approved), 'all', or one state. Dates (both or
-- neither) filter on the request time in Asia/Seoul. Search: order number, customer name or email (substring,
-- case-insensitive, wildcards literal). Counts per state cover the same date range and search.
create or replace function public.studio_refunds(p_state text, p_from date, p_to date, p_search text, p_offset integer, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_state text := coalesce(nullif(p_state, ''), 'open');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  range_start timestamptz;
  range_end timestamptz;
  result jsonb;
begin
  perform private.require_admin();
  if v_state not in ('open', 'all', 'requested', 'reviewing', 'approved', 'rejected', 'completed') then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if (p_from is null) <> (p_to is null) or (p_from is not null and (p_to < p_from or p_to - p_from > 366)) then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  if v_search is not null and length(v_search) > 100 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if p_offset is null or p_offset < 0 or p_limit is null or p_limit not between 1 and 200 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if p_from is not null then
    range_start := p_from::timestamp at time zone 'Asia/Seoul';
    range_end := (p_to + 1)::timestamp at time zone 'Asia/Seoul';
  end if;
  v_pattern := case when v_search is null then null
    else '%' || replace(replace(replace(lower(v_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with scoped as (
    select r.*, o.order_number, o.title_snapshot, o.status as order_status, o.paid_at, p.colour, p.slug,
      pr.display_name as customer_name, u.email::text as customer_email
    from public.refund_requests r
    join public.orders o on o.id = r.order_id
    join public.products p on p.id = o.product_id
    left join public.profiles pr on pr.id = o.user_id
    left join auth.users u on u.id = o.user_id
    where (range_start is null or (r.requested_at >= range_start and r.requested_at < range_end))
      and (v_pattern is null or lower(o.order_number) like v_pattern escape '\'
        or lower(coalesce(pr.display_name, '')) like v_pattern escape '\' or lower(coalesce(u.email::text, '')) like v_pattern escape '\')
  ),
  chosen as (
    select * from scoped where v_state = 'all' or (v_state = 'open' and state in ('requested', 'reviewing', 'approved')) or state = v_state
  ),
  page as (
    select * from chosen
    order by case when v_state = 'open' then requested_at end asc, case when v_state <> 'open' then requested_at end desc, id
    offset p_offset limit p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from chosen),
    'counts', (select jsonb_build_object(
      'requested', count(*) filter (where state = 'requested'), 'reviewing', count(*) filter (where state = 'reviewing'),
      'approved', count(*) filter (where state = 'approved'), 'rejected', count(*) filter (where state = 'rejected'),
      'completed', count(*) filter (where state = 'completed'), 'all', count(*)) from scoped),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'order_id', g.order_id, 'order_number', g.order_number, 'title', g.title_snapshot, 'colour', g.colour,
      'order_status', g.order_status, 'customer', jsonb_build_object('id', g.user_id, 'name', g.customer_name, 'email', g.customer_email),
      'amount_krw', g.amount_krw,
      'paid_amount_krw', (select c.amount_krw from public.payment_confirmations c where c.order_id = g.order_id),
      'reason', g.reason, 'customer_note', g.customer_note, 'state', g.state, 'requested_at', g.requested_at,
      'review_started_at', g.review_started_at, 'approved_at', g.approved_at, 'rejected_at', g.rejected_at,
      'rejection_reason', g.rejection_reason, 'completed_at', g.completed_at, 'migrated', g.migrated,
      'receipts_at_request', g.receipts_at_request,
      'receipts', (select count(*) from public.download_attempts a where a.order_id = g.order_id and a.state = 'receipt_verified'),
      'first_receipt_at', (select min(a.received_at) from public.download_attempts a where a.order_id = g.order_id and a.state = 'receipt_verified'),
      'attempts', (select count(*) from public.download_attempts a where a.order_id = g.order_id),
      'earlier_requests', (select count(*) from public.refund_requests e where e.order_id = g.order_id and e.requested_at < g.requested_at))
      order by case when v_state = 'open' then g.requested_at end asc, case when v_state <> 'open' then g.requested_at end desc, g.id)
      from page g), '[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Everything an operator needs to decide on one order's refunds: the order, its customer, the payment, the download
-- record (attempts and verified receipts kept apart), consent records, every request with its decisions, the
-- settlement and internal notes.
create or replace function public.studio_refund_detail(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  o public.orders;
  result jsonb;
begin
  perform private.require_admin();
  select * into o from public.orders where id = p_order;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  select jsonb_build_object(
    'order', jsonb_build_object('id', o.id, 'order_number', o.order_number, 'title', o.title_snapshot, 'status', o.status,
      'price_krw', o.price_krw, 'created_at', o.created_at, 'paid_at', o.paid_at, 'refunded_at', o.refunded_at,
      'colour', (select p.colour from public.products p where p.id = o.product_id)),
    'customer', jsonb_build_object('id', o.user_id, 'name', (select pr.display_name from public.profiles pr where pr.id = o.user_id),
      'email', (select u.email::text from auth.users u where u.id = o.user_id)),
    'payment', (select jsonb_build_object('amount_krw', c.amount_krw, 'confirmed_at', c.confirmed_at)
      from public.payment_confirmations c where c.order_id = o.id),
    'downloads', (select jsonb_build_object(
      'attempts', count(*),
      'receipts', count(*) filter (where a.state = 'receipt_verified'),
      'first_receipt_at', min(a.received_at) filter (where a.state = 'receipt_verified'),
      'last_receipt_at', max(a.received_at) filter (where a.state = 'receipt_verified'),
      'failed', count(*) filter (where a.state = 'failed'),
      'ambiguous', count(*) filter (where a.state = 'ambiguous'),
      'expired', count(*) filter (where a.state in ('issued', 'transferring') and a.expires_at <= now()),
      'active_until', max(a.expires_at) filter (where a.state = 'transferring' and a.expires_at > now()))
      from public.download_attempts a where a.order_id = o.id),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('kind', cr.kind, 'document_id', cr.document_id,
        'title', d.title, 'recorded_at', cr.recorded_at) order by cr.recorded_at)
      from public.consent_records cr join public.consent_documents d on d.id = cr.document_id where cr.order_id = o.id), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'customer_note', r.customer_note,
        'state', r.state, 'amount_krw', r.amount_krw, 'receipts_at_request', r.receipts_at_request, 'requested_at', r.requested_at,
        'review_started_at', r.review_started_at, 'approved_at', r.approved_at, 'rejected_at', r.rejected_at,
        'rejection_reason', r.rejection_reason, 'completed_at', r.completed_at, 'migrated', r.migrated,
        'settlement', (select jsonb_build_object('amount_krw', s.amount_krw, 'transferred_at', s.transferred_at,
            'evidence_ref', s.evidence_ref, 'recorded_at', s.recorded_at) from public.refund_settlements s where s.refund_id = r.id),
        'notes', coalesce((select jsonb_agg(jsonb_build_object('body', n.body, 'written_at', n.written_at) order by n.id)
          from public.refund_notes n where n.refund_id = r.id), '[]'::jsonb))
        order by r.requested_at)
      from public.refund_requests r where r.order_id = o.id), '[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Refund figures for the dashboard. Current queues ignore the range; completed refunds count by the recorded transfer
-- time (Asia/Seoul days), rejected ones by the rejection time. Gross payment-confirmation metrics are not changed.
create or replace function public.studio_refund_metrics(p_from date, p_to date, p_product text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  range_start timestamptz;
  range_end timestamptz;
  v_product uuid;
  result jsonb;
begin
  perform private.require_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  if p_product is not null then
    select p.id into v_product from public.products p where p.slug = p_product;
    if v_product is null then
      raise exception using errcode = 'P0001', message = 'CN_PRODUCT_NOT_FOUND';
    end if;
  end if;
  range_start := p_from::timestamp at time zone 'Asia/Seoul';
  range_end := (p_to + 1)::timestamp at time zone 'Asia/Seoul';
  with scoped as (
    select r.* from public.refund_requests r join public.orders o on o.id = r.order_id
    where v_product is null or o.product_id = v_product
  )
  select jsonb_build_object(
    'awaiting_review', count(*) filter (where state in ('requested', 'reviewing')),
    'awaiting_review_oldest', min(requested_at) filter (where state in ('requested', 'reviewing')),
    'approved_waiting', count(*) filter (where state = 'approved'),
    'approved_oldest', min(approved_at) filter (where state = 'approved'),
    'completed_count', count(*) filter (where state = 'completed' and completed_at >= range_start and completed_at < range_end),
    'completed_amount_krw', coalesce(sum(amount_krw) filter (where state = 'completed' and completed_at >= range_start and completed_at < range_end), 0),
    'rejected_count', count(*) filter (where state = 'rejected' and rejected_at >= range_start and rejected_at < range_end)
  ) into result from scoped;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Repurchase after a refund: place_order and studio_late_deposit treat a refunded order as closed
-- ---------------------------------------------------------------------------

-- As migration 11, except that an existing refunded order no longer counts as the open order for the product.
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
    where user_id = uid and product_id = prod.id and status not in ('cancelled', 'refunded') for update;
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

-- As migration 11, except that a refunded order of the same customer and product does not block reopening.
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
    if exists (select 1 from public.orders where user_id = o.user_id and product_id = o.product_id and status not in ('cancelled', 'refunded')) then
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

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.request_refund(uuid, text, text), public.studio_refund_begin_review(uuid, text),
  public.studio_refund_approve(uuid, text), public.studio_refund_reject(uuid, text, text),
  public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text), public.studio_refund_note(uuid, text),
  public.studio_refunds(text, date, date, text, integer, integer), public.studio_refund_detail(uuid),
  public.studio_refund_metrics(date, date, text)
  from public, anon, authenticated, service_role;
-- Customers (ownership re-checked inside) and operators (private.require_admin inside each function).
grant execute on function public.request_refund(uuid, text, text), public.studio_refund_begin_review(uuid, text),
  public.studio_refund_approve(uuid, text), public.studio_refund_reject(uuid, text, text),
  public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text), public.studio_refund_note(uuid, text),
  public.studio_refunds(text, date, date, text, integer, integer), public.studio_refund_detail(uuid),
  public.studio_refund_metrics(date, date, text)
  to authenticated;
-- place_order and studio_late_deposit keep their grants (create or replace preserves them).
