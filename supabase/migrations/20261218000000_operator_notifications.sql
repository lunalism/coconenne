-- COCONENNE migration 8: operator notifications for customer transfer notices (Telegram).
-- Applies on top of migrations 1–7. Reuses public.notification_outbox (migration 1) as the durable
-- record of each notification; nothing here talks to Telegram, approves a payment or opens a download.
--
-- 1. report_transfer (migration 7) now also queues one 'transfer_reported' outbox row, in the same
--    transaction and only when it records the notice for the first time. Repeated or concurrent
--    presses are serialised by the order row lock and the (order_id, kind) primary key, so an order
--    has at most one such row.
-- 2. The app's server claims a queued row with the secret key (operator_notification_claim): a single
--    UPDATE … WHERE state = 'queued' moves it to 'attempted', bumps the attempt number and sets a short
--    lease. Concurrent claims get nothing. The claim returns only the order number, title snapshot and
--    amount: no customer, depositor, email or bank data.
-- 3. The server records the outcome (operator_notification_finish) for that exact attempt number:
--    'provider_accepted' when Telegram accepted the message (not proof that anyone read it), or
--    'failed' with a short error code. A row left 'attempted' after its lease has an unknown outcome.
-- 4. Operators re-queue a failed or stale row from Studio (studio_notification_requeue, full Studio
--    authorization in SQL), and the server then claims it again. Only while the order still awaits
--    payment. Every requeue and outcome is audited with codes and attempt numbers only.
-- 'delivered' stays unused for Telegram: there is no trustworthy delivery callback. 'library_ready'
-- rows (customer notification, no worker yet) are unchanged.

-- ---------------------------------------------------------------------------
-- 1. Outbox columns
-- ---------------------------------------------------------------------------

alter table public.notification_outbox drop constraint notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check
  check (kind in ('library_ready', 'transfer_reported'));
alter table public.notification_outbox
  add column attempts integer not null default 0 check (attempts between 0 and 1000),
  add column lease_until timestamptz,
  add column last_attempt_at timestamptz,
  add column accepted_at timestamptz,
  -- A short code from the app ('timeout', 'network', 'api_400', 'unconfigured', ...), never provider text.
  add column last_error text check (last_error is null or last_error ~ '^[a-z0-9_]{1,40}$'),
  add column updated_at timestamptz not null default now();

create trigger notification_outbox_touch before update on public.notification_outbox
  for each row execute function private.touch_updated_at();

-- Operators' list of open notices that still need attention (queued, failed or stuck).
create index notification_outbox_kind_state on public.notification_outbox (kind, state, created_at);

-- ---------------------------------------------------------------------------
-- 2. The customer's notice queues one operator notification
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 3. Claim and finish (secret key only)
-- ---------------------------------------------------------------------------

create or replace function private.notification_lease()
returns interval language sql immutable as $$ select interval '45 seconds' $$;

-- Moves a queued row to 'attempted' and returns what the message may contain. No row: nothing to send
-- (already claimed, finished, absent, or the order no longer awaits payment, which is recorded).
create or replace function public.operator_notification_claim(p_order uuid)
returns table (attempt integer, order_number text, title text, amount_krw integer)
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  n public.notification_outbox;
begin
  select * into o from public.orders where id = p_order;
  if not found then
    return;
  end if;
  select * into n from public.notification_outbox where order_id = p_order and kind = 'transfer_reported' for update;
  if not found or n.state <> 'queued' then
    return;
  end if;
  if o.status <> 'awaiting_payment' then
    update public.notification_outbox set state = 'failed', last_error = 'order_not_awaiting', lease_until = null
      where order_id = p_order and kind = 'transfer_reported';
    return;
  end if;
  update public.notification_outbox
    set state = 'attempted', attempts = attempts + 1, lease_until = now() + private.notification_lease(),
        last_attempt_at = now(), last_error = null
    where order_id = p_order and kind = 'transfer_reported'
    returning attempts into n.attempts;
  return query select n.attempts, o.order_number, o.title_snapshot, coalesce(
    (select p.amount_krw from public.order_payments p where p.order_id = o.id), o.price_krw);
end $$;

-- Records the outcome of one attempt. A stale attempt number (the row was re-queued and claimed again)
-- changes nothing. p_outcome: 'accepted' or 'failed' (with a short code).
create or replace function public.operator_notification_finish(p_order uuid, p_attempt integer, p_outcome text, p_error text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if p_outcome not in ('accepted', 'failed') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  if p_outcome = 'failed' and (p_error is null or p_error !~ '^[a-z0-9_]{1,40}$') then
    p_error := 'unknown';
  end if;
  update public.notification_outbox
    set state = case when p_outcome = 'accepted' then 'provider_accepted' else 'failed' end,
        accepted_at = case when p_outcome = 'accepted' then now() else accepted_at end,
        last_error = case when p_outcome = 'accepted' then null else p_error end,
        lease_until = null
    where order_id = p_order and kind = 'transfer_reported' and state = 'attempted' and attempts = p_attempt;
  get diagnostics changed = row_count;
  if changed = 1 then
    insert into public.audit_events (order_id, actor, kind, detail)
      values (p_order, null, case when p_outcome = 'accepted' then 'operator_notification_accepted' else 'operator_notification_failed' end,
        jsonb_strip_nulls(jsonb_build_object('attempt', p_attempt, 'error', case when p_outcome = 'failed' then p_error end)));
  end if;
  return changed = 1;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Operator retry (full Studio authorization)
-- ---------------------------------------------------------------------------

-- Re-queues a failed row, or an 'attempted' row whose lease has passed (outcome unknown: a retry may
-- send a second message). A queued row stays queued (the app then claims it). Accepted rows are final.
create or replace function public.studio_notification_requeue(p_order uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  o public.orders;
  n public.notification_outbox;
begin
  select * into o from public.orders where id = p_order;
  if not found then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  select * into n from public.notification_outbox where order_id = p_order and kind = 'transfer_reported' for update;
  if not found then
    perform private.fail('CN_NOTIFICATION_NOT_FOUND');
  end if;
  if o.status <> 'awaiting_payment' then
    perform private.fail('CN_NOT_AWAITING_PAYMENT');
  end if;
  if n.state = 'queued' then
    return 'queued';
  end if;
  if n.state = 'provider_accepted' or n.state = 'delivered' then
    perform private.fail('CN_NOTIFICATION_SENT');
  end if;
  if n.state = 'attempted' and n.lease_until > now() then
    perform private.fail('CN_NOTIFICATION_BUSY');
  end if;
  update public.notification_outbox set state = 'queued', lease_until = null
    where order_id = p_order and kind = 'transfer_reported';
  insert into public.audit_events (order_id, actor, kind, detail)
    values (p_order, uid, 'operator_notification_requeued', jsonb_build_object('from', n.state, 'attempts', n.attempts));
  return 'queued';
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.operator_notification_claim(uuid), public.operator_notification_finish(uuid, integer, text, text),
  public.studio_notification_requeue(uuid)
  from public, anon, authenticated, service_role;
-- The app's server only (secret key): claim and outcome.
grant execute on function public.operator_notification_claim(uuid), public.operator_notification_finish(uuid, integer, text, text)
  to service_role;
-- Operators (re-checked in SQL by private.require_admin).
grant execute on function public.studio_notification_requeue(uuid) to authenticated;
-- report_transfer keeps its migration 7 grants (create or replace preserves them).
