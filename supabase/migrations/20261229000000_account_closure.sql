-- Migration 19: a customer closes their own account.
--
-- Two steps, so that nothing depends on the Auth server answering:
--   1. public.close_account (one transaction): the closure is recorded and access ends at once. From that commit on,
--      private.require_user() and public.session_is_active() refuse every token of the account, on every device, also
--      tokens refreshed later. Unpaid orders without a deposit notice are cancelled, the profile name is deleted, and
--      the contact details are moved to private.closed_account_identity only when a transaction record must be kept.
--   2. The site's server removes the login identity in Supabase Auth with a soft delete (email, provider id, metadata
--      and sessions are cleared; the row's id stays, because orders refer to it), then reports it with
--      public.account_closure_finish. A failure leaves state 'access_ended' and can be retried any number of times.
-- After step 2 the same Google account signs in as a new user id. Orders belong to the old id, so nothing is restored.
--
-- Records are not deleted here: orders, payments, consent, supply and refund records keep the opaque user id. No
-- foreign key becomes "cascade". How long each record is kept is migration 21.
--
-- Open business does not block a closure:
--   * a refund in progress continues, with the kept contact address;
--   * a deposit the customer reported but the operator has not confirmed stays open. If it is confirmed after the
--     closure, the order goes straight to a refund request instead of an unusable purchase (private.closed_account_payment);
--   * a former customer who writes in can still get a statutory refund: public.studio_refund_open_closed.
--
-- Off by default: close_account refuses with CN_CLOSURE_DISABLED until the owner turns the switch on in the SQL editor
-- (docs/SUPABASE_SETUP.md). No API role or function can change a switch.
--
-- Locks: every customer function runs private.require_user() first, which now takes the account's advisory lock in
-- shared mode; close_account takes it exclusively before anything else. An order, download or refund request of the
-- same account therefore finishes before the closure or is refused after it.

create table private.feature_switches (
  name text primary key check (name in ('account_closure', 'retention_destruction')),
  enabled boolean not null default false,
  changed_at timestamptz not null default now()
);
insert into private.feature_switches (name) values ('account_closure'), ('retention_destruction');

create or replace function private.feature_on(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from private.feature_switches f where f.name = p_name), false)
$$;

create table private.account_closures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete restrict,
  state text not null default 'access_ended' check (state in ('access_ended', 'completed')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  attempts integer not null default 0,
  last_attempt_at timestamptz,
  -- A short code, never a provider message.
  last_error text check (last_error is null or last_error ~ '^[a-z0-9_]{1,60}$'),
  -- Counts at closure time only (no names, products or amounts).
  facts jsonb not null default '{}'::jsonb,
  check ((state = 'completed') = (completed_at is not null))
);

-- Contact details of a closed account with transaction records, kept apart from every other table.
create table private.closed_account_identity (
  user_id uuid primary key references private.account_closures (user_id) on delete restrict,
  email text,
  display_name text,
  kept_at timestamptz not null default now()
);

revoke all on private.feature_switches, private.account_closures, private.closed_account_identity
  from public, anon, authenticated, service_role;

create or replace function private.account_lock_key(p_user uuid)
returns bigint language sql immutable set search_path = '' as $$
  select hashtextextended('account:' || p_user::text, 0)
$$;

create or replace function private.account_closed(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.account_closures c where c.user_id = p_user)
$$;

-- As migration 2, and never for a closed account (row-level security reads end with it too).
create or replace function public.session_is_active()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  sid text := auth.jwt() ->> 'session_id';
begin
  if auth.uid() is null or sid is null or sid !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return exists (
    select 1 from auth.sessions s
    where s.id = sid::uuid and s.user_id = auth.uid() and (s.not_after is null or s.not_after > now())
  ) and not private.account_closed(auth.uid());
end $$;

-- As migration 2, plus the account lock and the closed-account answer. Volatile, so the checks after the lock see what
-- the transaction that held it committed. Runs with its caller's rights: every caller is a security definer function.
create or replace function private.require_user()
returns uuid language plpgsql volatile set search_path = '' as $$
declare
  uid uuid := auth.uid();
  claims jsonb := auth.jwt();
begin
  if uid is null then
    perform private.fail('CN_AUTH_REQUIRED', '28000');
  end if;
  if (coalesce(claims -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'google') is not true
     or not exists (
       select 1 from jsonb_array_elements(coalesce(claims -> 'amr', '[]'::jsonb)) as m(entry)
       where m.entry ->> 'method' = 'oauth' or m.entry = '"oauth"'::jsonb
     ) then
    perform private.fail('CN_GOOGLE_REQUIRED', '28000');
  end if;
  perform pg_advisory_xact_lock_shared(private.account_lock_key(uid));
  if private.account_closed(uid) then
    perform private.fail('CN_ACCOUNT_CLOSED', '28000');
  end if;
  if not public.session_is_active() then
    perform private.fail('CN_SESSION_REVOKED', '28000');
  end if;
  return uid;
end $$;

-- ---------------------------------------------------------------------------
-- Refund requests that a closure or the operator starts
-- ---------------------------------------------------------------------------

alter table public.refund_requests
  add column origin text not null default 'customer' check (origin in ('customer', 'closure', 'operator')),
  -- The day the statutory period counts from when it is not the request time (null = requested_at).
  add column basis_at timestamptz;

create or replace function private.closed_account_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  closed_at timestamptz;
  created uuid;
begin
  select c.requested_at into closed_at from private.account_closures c where c.user_id = new.user_id;
  if not found then
    return null;
  end if;
  insert into public.refund_requests (order_id, user_id, reason, amount_krw, receipts_at_request, origin, basis_at)
    values (new.id, new.user_id, 'change',
      coalesce((select c.amount_krw from public.payment_confirmations c where c.order_id = new.id), new.price_krw), 0, 'closure', closed_at)
    returning id into created;
  update public.orders set status = 'refund_requested', refund_reason = 'change', refund_requested_at = now() where id = new.id;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (new.id, null, 'refund_requested', jsonb_build_object('reason', 'change', 'refund', created, 'origin', 'closure'));
  return null;
end $$;

create trigger orders_closed_account_payment after update of status on public.orders
  for each row when (new.status = 'paid' and old.status in ('awaiting_payment', 'cancelled'))
  execute function private.closed_account_payment();

-- A former customer asked for a refund by message after closing the account. p_received_at is when the message arrived:
-- the statutory period counts from there. The usual rule on verified receipts applies.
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
  if p_reason = 'change' and receipts > 0 then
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
-- Closing an account
-- ---------------------------------------------------------------------------

-- How recent the sign-in must be. A customer with an older session signs in with Google again first.
create or replace function private.closure_signin_window()
returns interval language sql immutable set search_path = '' as $$ select interval '10 minutes' $$;

create or replace function private.closure_signin_recent()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = private.jwt_session_id() and s.user_id = auth.uid()
    and s.created_at > now() - private.closure_signin_window())
$$;

-- Changes whenever an order of the account changes state, so the confirmation always matches what the page showed.
create or replace function private.closure_fingerprint(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(o.id::text || o.status || (o.transfer_reported_at is not null)::text
    || exists (select 1 from public.download_attempts a where a.order_id = o.id and a.state = 'receipt_verified')::text, ',' order by o.id), ''))
  from public.orders o where o.user_id = p_user
$$;

create or replace function public.account_closure_overview()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  return jsonb_build_object(
    'enabled', private.feature_on('account_closure'),
    'operator', exists (select 1 from public.admin_grants g where g.user_id = uid and g.revoked_at is null),
    'signin_recent', private.closure_signin_recent(),
    'fingerprint', private.closure_fingerprint(uid),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'order_number', o.order_number, 'title', o.title_snapshot,
        'status', o.status, 'price_krw', o.price_krw, 'transfer_reported', o.transfer_reported_at is not null,
        'received', exists (select 1 from public.download_attempts a where a.order_id = o.id and a.state = 'receipt_verified'),
        'transfer_until', (select max(a.expires_at) from public.download_attempts a
          where a.order_id = o.id and a.state = 'transferring' and a.expires_at > now())) order by o.created_at desc)
      from public.orders o where o.user_id = uid and o.status <> 'cancelled'), '[]'::jsonb));
end $$;

create or replace function public.close_account(p_acknowledged text[], p_fingerprint text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  o public.orders;
  cancelled integer := 0;
  awaiting integer := 0;
  refunding integer := 0;
  kept boolean := false;
  transfer_until timestamptz;
begin
  if uid is null then
    perform private.fail('CN_AUTH_REQUIRED', '28000');
  end if;
  perform pg_advisory_xact_lock(private.account_lock_key(uid)); -- before require_user, whose shared lock must not be upgraded
  uid := private.require_user();
  if not private.feature_on('account_closure') then
    perform private.fail('CN_CLOSURE_DISABLED');
  end if;
  if exists (select 1 from public.admin_grants g where g.user_id = uid and g.revoked_at is null) then
    perform private.fail('CN_CLOSURE_OPERATOR');
  end if;
  if not private.closure_signin_recent() then
    perform private.fail('CN_REAUTH_REQUIRED');
  end if;
  if not coalesce(p_acknowledged, '{}') @> array['access', 'restore', 'records'] then
    perform private.fail('CN_CLOSURE_ACK_REQUIRED');
  end if;
  -- Order rows first (the lock order of every other function), then everything is read again.
  perform 1 from public.orders where user_id = uid order by id for update;
  if p_fingerprint is distinct from private.closure_fingerprint(uid) then
    perform private.fail('CN_CLOSURE_CHANGED');
  end if;
  for o in select * from public.orders where user_id = uid order by id loop
    if o.status = 'awaiting_payment' and o.transfer_reported_at is null then
      if not private.expire_order(o.id) then
        update public.orders set status = 'cancelled', cancel_reason = 'customer', cancelled_at = now() where id = o.id;
        insert into public.audit_events (order_id, actor, kind, detail) values (o.id, uid, 'cancelled', '{"reason": "account_closed"}');
      end if;
      cancelled := cancelled + 1;
    elsif o.status = 'awaiting_payment' then
      awaiting := awaiting + 1;
    elsif o.status = 'refund_requested' then
      refunding := refunding + 1;
    end if;
    kept := kept or o.status in ('paid', 'refund_requested', 'refunded') or (o.status = 'awaiting_payment' and o.transfer_reported_at is not null)
      or exists (select 1 from public.payment_reviews r where r.order_id = o.id and r.amount_krw is not null);
  end loop;
  select max(expires_at) into transfer_until from public.download_attempts where user_id = uid and state = 'transferring' and expires_at > now();
  update public.download_attempts set state = 'failed' where user_id = uid and state = 'issued';
  insert into private.account_closures (user_id, facts) values (uid, jsonb_build_object('orders_cancelled', cancelled,
    'awaiting_confirmation', awaiting, 'refunds_open', refunding, 'records_kept', kept));
  if kept then
    insert into private.closed_account_identity (user_id, email, display_name)
      select uid, u.email::text, (select p.display_name from public.profiles p where p.id = uid) from auth.users u where u.id = uid;
  end if;
  delete from public.profiles where id = uid;
  insert into public.audit_events (actor, kind, detail) values (uid, 'account_closed',
    jsonb_build_object('orders_cancelled', cancelled, 'awaiting_confirmation', awaiting, 'refunds_open', refunding, 'records_kept', kept));
  return jsonb_build_object('state', 'access_ended', 'awaiting_confirmation', awaiting, 'refunds_open', refunding, 'transfer_until', transfer_until);
end $$;

-- For the sign-in callback: has the account behind this token been closed? Answers about the caller only.
create or replace function public.account_closure_state()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select c.state from private.account_closures c where c.user_id = auth.uid()), 'none')
$$;

-- Secret key only. The identity may be removed only for an account whose closure is recorded and unfinished.
create or replace function public.account_closure_claim(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update private.account_closures set attempts = attempts + 1, last_attempt_at = now() where user_id = p_user and state = 'access_ended';
  return found;
end $$;

-- A soft delete leaves the Auth server's own log alone: auth.audit_log_entries keeps the email of every sign-in, and the
-- deletion entry itself names it. Removes the entries about this one account. A hosted project may not allow it (the
-- table belongs to Supabase); then false, and the closure is not held up.
create or replace function private.auth_log_forget(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.audit_log_entries e
    where e.payload ->> 'actor_id' = p_user::text or e.payload -> 'traits' ->> 'user_id' = p_user::text;
  return true;
exception when insufficient_privilege or undefined_table or undefined_column then
  return false;
end $$;

-- Secret key only. Success is what auth.users shows, not what the caller says.
create or replace function public.account_closure_finish(p_user uuid, p_error text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c private.account_closures;
begin
  select * into c from private.account_closures where user_id = p_user for update;
  if not found then
    perform private.fail('CN_ACCOUNT_NOT_CLOSED');
  end if;
  if c.state = 'completed' then
    return 'completed';
  end if;
  if exists (select 1 from auth.users u where u.id = p_user and u.deleted_at is not null) then
    -- The identity is gone either way; 'audit_log_kept' records that Auth's own log still names the person.
    update private.account_closures set state = 'completed', completed_at = now(),
      last_error = case when private.auth_log_forget(p_user) then null else 'audit_log_kept' end where user_id = p_user;
    insert into public.audit_events (actor, kind, detail) values (null, 'account_identity_removed', jsonb_build_object('closure', c.id));
    return 'completed';
  end if;
  update private.account_closures set last_error = case when p_error ~ '^[a-z0-9_]{1,60}$' then p_error else 'not_removed' end where user_id = p_user;
  return 'access_ended';
end $$;

-- Studio: closures without names or addresses, unfinished ones first.
create or replace function public.studio_closures()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('enabled', private.feature_on('account_closure'),
    'total', (select count(*) from private.account_closures),
    'unfinished', (select count(*) from private.account_closures where state = 'access_ended'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'state', c.state, 'requested_at', c.requested_at, 'completed_at', c.completed_at,
        'attempts', c.attempts, 'last_attempt_at', c.last_attempt_at, 'last_error', c.last_error, 'facts', c.facts,
        'awaiting', (select count(*) from public.orders o where o.user_id = c.user_id and o.status = 'awaiting_payment'),
        'refunds', (select count(*) from public.orders o where o.user_id = c.user_id and o.status = 'refund_requested')) order by c.state, c.requested_at desc)
      from (select * from private.account_closures order by state, requested_at desc limit 50) c), '[]'::jsonb));
end $$;

create or replace function public.studio_closure_user(p_closure uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  target uuid;
begin
  perform private.require_admin();
  select user_id into target from private.account_closures where id = p_closure and state = 'access_ended';
  if target is null then
    perform private.fail('CN_ACCOUNT_NOT_CLOSED');
  end if;
  return target;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_refund_open_closed(uuid, text, timestamptz, text), public.account_closure_overview(),
  public.close_account(text[], text), public.account_closure_state(), public.account_closure_claim(uuid),
  public.account_closure_finish(uuid, text), public.studio_closures(), public.studio_closure_user(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_refund_open_closed(uuid, text, timestamptz, text), public.account_closure_overview(),
  public.close_account(text[], text), public.account_closure_state(), public.studio_closures(), public.studio_closure_user(uuid) to authenticated;
grant execute on function public.account_closure_claim(uuid), public.account_closure_finish(uuid, text) to service_role;
