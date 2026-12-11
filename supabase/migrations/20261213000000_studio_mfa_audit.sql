-- Studio (operator console at /studio): second factor (TOTP, aal2) enforced in the database,
-- a bounded enrolment window, a concurrency-safe attempt throttle, and audit events.
--
-- Security model (see docs/ADMIN.md, "Studio MFA"). What protects what:
-- * Database (this file, applies to every API path): operator access (public.is_admin(), used
--   by every operator RLS policy and private.require_admin()) needs ALL of
--     - an unrevoked admin_grants row,
--     - an access token with aal = 'aal2' whose auth.sessions row is aal2 and still live,
--     - that session upgraded with a TOTP factor this app approved (private.studio_factors), and
--     - that session registered by the app's own verification step (private.studio_sessions),
--       within the last 12 hours.
--   Registration is callable only with the secret key (service_role), so an aal2 session obtained
--   by calling Supabase's Auth API directly is never accepted here.
-- * Supabase Auth (provider, not changed by this file): anyone holding a user's aal1 session can
--   call /auth/v1/factors directly. Supabase itself (a) refuses new factors from aal1 sessions
--   once the user has a verified factor, (b) ends all aal1 sessions and deletes unverified TOTP
--   factors on every successful verification, and (c) rate-limits challenge/verify to
--   15 requests per minute per IP (not configurable). It does NOT apply the enrolment window or
--   the throttle below; the MFA Verification Attempt hook that could is a Teams/Enterprise
--   feature. Owners can disable TOTP enrolment project-wide between enrolment windows in the
--   dashboard (Authentication > Multi-Factor).
-- * Application throttle (private.studio_throttle): counts every attempt made through the app,
--   in its own committed transaction BEFORE the code is checked, so failures survive later
--   errors and parallel requests serialize on one row. Recording (studio_mfa_attempt) and
--   resetting (studio_mfa_register) are secret-key only: API roles cannot call either. Direct Auth API guesses are not counted;
--   they are bounded only by Supabase's per-IP limit, and a code found that way yields a session
--   this database does not accept.

-- ---------------------------------------------------------------------------
-- 1. Enrolment window on the grant (set by the owner in SQL; at most 24 hours ahead)
-- ---------------------------------------------------------------------------

alter table public.admin_grants add column enroll_until timestamptz;

create or replace function private.admin_grants_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.enroll_until is not null and new.enroll_until > now() + interval '24 hours' then
    perform private.fail('CN_ENROLL_WINDOW_TOO_LONG');
  end if;
  return new;
end $$;

create trigger admin_grants_guard before insert or update of enroll_until on public.admin_grants
  for each row execute function private.admin_grants_guard();

-- ---------------------------------------------------------------------------
-- 2. Approved factors, registered sessions, attempt throttle (private: no API access)
-- ---------------------------------------------------------------------------

create table private.studio_factors (
  factor_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  approved_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table private.studio_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  factor_id uuid not null references private.studio_factors (factor_id) on delete cascade,
  registered_at timestamptz not null default now()
);

create table private.studio_throttle (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts >= 0)
);

-- No API role gets any privilege here (explicitly, in case a project's default privileges add some);
-- only the SECURITY DEFINER functions below, running as their owner, read or write these tables.
revoke all on private.studio_factors, private.studio_sessions, private.studio_throttle
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Audit: append-only, grant changes recorded
-- ---------------------------------------------------------------------------

-- Update and delete were already refused (audit_events_immutable). Refuse TRUNCATE as well.
create or replace function private.audit_events_no_truncate()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_IMMUTABLE');
  return null;
end $$;

create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function private.audit_events_no_truncate();

create or replace function private.admin_grants_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target uuid := coalesce(new.user_id, old.user_id);
begin
  insert into public.audit_events (actor, kind, detail) values (
    auth.uid(), 'admin_grant_' || lower(tg_op),
    jsonb_build_object(
      'user', target,
      'revoked', case when tg_op = 'DELETE' then true else new.revoked_at is not null end,
      'enroll_until', case when tg_op = 'DELETE' then null else new.enroll_until end));
  if tg_op = 'DELETE' or new.revoked_at is not null then
    delete from private.studio_sessions where user_id = target;
  end if;
  return coalesce(new, old);
end $$;

create trigger admin_grants_audit after insert or update or delete on public.admin_grants
  for each row execute function private.admin_grants_audit();

-- ---------------------------------------------------------------------------
-- 4. Operator check
-- ---------------------------------------------------------------------------

create or replace function private.jwt_session_id()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  sid text := auth.jwt() ->> 'session_id';
begin
  if sid is null or sid !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return null;
  end if;
  return sid::uuid;
end $$;

create or replace function public.is_admin()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := private.jwt_session_id();
begin
  if uid is null or sid is null or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    return false;
  end if;
  return exists (
    select 1
    from public.admin_grants g
    join private.studio_sessions r on r.user_id = g.user_id and r.session_id = sid
      and r.registered_at > now() - interval '12 hours'
    join private.studio_factors a on a.factor_id = r.factor_id and a.user_id = g.user_id and a.revoked_at is null
    join auth.sessions s on s.id = sid and s.user_id = g.user_id and s.aal = 'aal2' and s.factor_id = r.factor_id
      and (s.not_after is null or s.not_after > now())
    join auth.mfa_factors f on f.id = r.factor_id and f.user_id = g.user_id and f.status = 'verified'
      and f.factor_type = 'totp'
    where g.user_id = uid and g.revoked_at is null
  );
end $$;

-- ---------------------------------------------------------------------------
-- 5. Studio state for the signed-in user (own row only)
-- ---------------------------------------------------------------------------

create or replace function private.studio_window()
returns interval language sql immutable as $$ select interval '15 minutes' $$;

create or replace function private.studio_max_attempts()
returns integer language sql immutable as $$ select 5 $$;

create or replace function public.studio_access()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.jwt_session_id();
  grant_row public.admin_grants;
  operator boolean;
  approved uuid[];
  unapproved integer;
  throttle_row private.studio_throttle;
  locked timestamptz;
begin
  select * into grant_row from public.admin_grants where user_id = uid and revoked_at is null;
  if not found then
    return jsonb_build_object('granted', false);
  end if;
  operator := public.is_admin();
  select coalesce(array_agg(a.factor_id order by a.approved_at), '{}') into approved
    from private.studio_factors a
    join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid and f.status = 'verified'
    where a.user_id = uid and a.revoked_at is null;
  select count(*) into unapproved from auth.mfa_factors f
    where f.user_id = uid and f.status = 'verified' and not (f.id = any (approved));
  select * into throttle_row from private.studio_throttle where user_id = uid;
  if found and throttle_row.attempts >= private.studio_max_attempts()
     and throttle_row.window_started_at > now() - private.studio_window() then
    locked := throttle_row.window_started_at + private.studio_window();
  end if;
  -- An aal2 session the app did not register (reached through the Auth API directly): record once per session.
  if not operator and coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and sid is not null and not exists (
    select 1 from public.audit_events e where e.kind = 'studio_unregistered_aal2' and e.actor = uid
      and e.detail ->> 'session' = sid::text
  ) then
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'studio_unregistered_aal2', jsonb_build_object('session', sid));
  end if;
  return jsonb_build_object(
    'granted', true,
    'admin', operator,
    'enroll_open', grant_row.enroll_until is not null and grant_row.enroll_until > now(),
    'enroll_until', grant_row.enroll_until,
    'approved_factors', to_jsonb(approved),
    'unapproved_factors', unapproved,
    'locked_until', locked);
end $$;

-- ---------------------------------------------------------------------------
-- 6. Attempt throttle: call BEFORE verifying a code; commits on its own
-- ---------------------------------------------------------------------------

-- One INSERT ... ON CONFLICT DO UPDATE: parallel calls for the same user serialize on the row
-- lock and each sees the latest count, so N simultaneous attempts consume N slots.
-- Secret key only (service_role). The app's server calls it, as its own committed RPC, with the
-- user and session ids of the session it has just verified (signed JWT, Google, getUser), BEFORE
-- asking Supabase to check the code. API roles cannot call it, so they can neither record nor reset
-- attempts directly; the only reset is a successful public.studio_mfa_register (also secret key only).
create or replace function public.studio_mfa_attempt(p_user uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := p_user;
  started timestamptz;
  used integer;
begin
  if not exists (select 1 from public.admin_grants where user_id = uid and revoked_at is null) then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  -- The session must exist for this user and still be live (not signed out or expired).
  if p_session is null or not exists (
    select 1 from auth.sessions s where s.id = p_session and s.user_id = uid and (s.not_after is null or s.not_after > now())
  ) then
    perform private.fail('CN_MFA_SESSION_INVALID');
  end if;
  insert into private.studio_throttle as t (user_id, window_started_at, attempts)
    values (uid, now(), 1)
  on conflict (user_id) do update set
    window_started_at = case when t.window_started_at <= now() - private.studio_window() then now() else t.window_started_at end,
    attempts = case when t.window_started_at <= now() - private.studio_window() then 1 else t.attempts + 1 end
  returning t.window_started_at, t.attempts into started, used;
  if used > private.studio_max_attempts() then
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'studio_mfa_locked', jsonb_build_object('attempt', used));
    return jsonb_build_object('allowed', false, 'retry_after', started + private.studio_window());
  end if;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'studio_mfa_attempt', jsonb_build_object('attempt', used));
  return jsonb_build_object('allowed', true, 'attempt', used,
    'remaining', private.studio_max_attempts() - used);
end $$;

-- ---------------------------------------------------------------------------
-- 7. Registration after a successful verification through the app (secret key only)
-- ---------------------------------------------------------------------------

create or replace function public.studio_mfa_register(p_user uuid, p_session uuid, p_factor uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  grant_row public.admin_grants;
  is_new boolean := false;
begin
  select * into grant_row from public.admin_grants where user_id = p_user and revoked_at is null for update;
  if not found then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  -- Supabase sets aal2 and factor_id on the session when the factor verifies.
  if not exists (
    select 1 from auth.sessions s where s.id = p_session and s.user_id = p_user and s.aal = 'aal2'
      and s.factor_id = p_factor and (s.not_after is null or s.not_after > now())
  ) then
    perform private.fail('CN_MFA_SESSION_INVALID');
  end if;
  if not exists (
    select 1 from auth.mfa_factors f where f.id = p_factor and f.user_id = p_user
      and f.status = 'verified' and f.factor_type = 'totp'
  ) then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  if not exists (
    select 1 from private.studio_factors where factor_id = p_factor and user_id = p_user and revoked_at is null
  ) then
    if grant_row.enroll_until is null or grant_row.enroll_until <= now() then
      perform private.fail('CN_ENROLL_CLOSED');
    end if;
    if (select count(*) from private.studio_factors where user_id = p_user and revoked_at is null) >= 2 then
      perform private.fail('CN_MFA_FACTOR_LIMIT');
    end if;
    insert into private.studio_factors (factor_id, user_id) values (p_factor, p_user);
    is_new := true;
    insert into public.audit_events (actor, kind, detail)
      values (p_user, 'studio_mfa_factor_approved', jsonb_build_object('factor', p_factor));
  end if;
  insert into private.studio_sessions (session_id, user_id, factor_id) values (p_session, p_user, p_factor)
    on conflict (session_id) do update set factor_id = excluded.factor_id, registered_at = now()
    where private.studio_sessions.user_id = excluded.user_id;
  update private.studio_throttle set attempts = 0 where user_id = p_user;
  insert into public.audit_events (actor, kind, detail)
    values (p_user, 'studio_mfa_verified', jsonb_build_object('factor', p_factor, 'new_factor', is_new));
end $$;

-- ---------------------------------------------------------------------------
-- 8. Privileges
-- ---------------------------------------------------------------------------

-- Explicit revokes from anon/authenticated as well as PUBLIC: Supabase projects may grant EXECUTE on
-- new public functions to the API roles by default.
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_access() from public, anon;
grant execute on function public.studio_access() to authenticated;
revoke execute on function public.studio_mfa_attempt(uuid, uuid), public.studio_mfa_register(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.studio_mfa_attempt(uuid, uuid), public.studio_mfa_register(uuid, uuid, uuid)
  to service_role;
-- is_admin() keeps its earlier grants (authenticated, and anon for the products policy).
