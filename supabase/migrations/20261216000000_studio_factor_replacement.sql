-- Studio authenticator replacement (DEC-048). Replaces one approved TOTP factor with a new one
-- without reopening the owner-set enrolment window and without ever leaving the operator with no
-- usable approved factor.
--
-- Flow (Settings -> Security), one row in private.studio_replacements per attempt:
--   1. verified  The operator enters a code from the authenticator they KEEP (the retained factor).
--                The app counts the attempt (studio_mfa_attempt), Supabase verifies the code (the
--                session is now aal2 with the retained factor), and the app calls
--                studio_replacement_begin with the secret key. The row is bound to this session,
--                the retained factor and the target factor, and expires after 15 minutes.
--   2. revoked   studio_replacement_revoke (operator session, same session, retained factor):
--                this app's approval of the target ends at once, and every session registered with
--                it is unregistered. The retained factor must still be approved and verified.
--   3. removed   The app removes the target from Supabase Auth (mfa.unenroll; Supabase requires aal2
--                and downgrades only sessions upgraded with that factor). studio_replacement_removed
--                then checks in auth.mfa_factors that the factor is really gone.
--   4. completed studio_mfa_register approves ONE new factor for this user only if it was created
--                after the replacement started, is verified in this same session, and the row has
--                not expired. The two-factor limit still applies. The row is then closed.
--   cancelled / expired: closed without approving anything. A revoked factor is never re-approved.
--
-- Partial failures: if removal from Supabase fails after step 2, the row stays "revoked" (it does not
-- expire) until the removal is retried and confirmed, or the operator cancels. The factor can no
-- longer open the studio either way (its approval is gone); a verified factor left in Supabase Auth
-- is listed as "revoked, still registered" and can be removed later.
--
-- What protects what: the database enforces the binding, ordering, expiry, single use and limit for
-- the app's own approval. Supabase Auth itself does not know about replacements: anyone with an aal2
-- session for this user can unenroll or enrol factors through the Auth API directly, but a factor
-- this database has not approved never opens the studio (public.is_admin()).

create table private.studio_replacements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  retained_factor uuid not null,
  target_factor uuid not null,
  stage text not null default 'verified'
    check (stage in ('verified', 'revoked', 'removed', 'completed', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  new_factor uuid,
  closed_at timestamptz,
  check (retained_factor <> target_factor)
);
-- At most one open replacement per user (callers also serialize on the admin_grants row).
create unique index studio_replacements_one_open on private.studio_replacements (user_id)
  where stage in ('verified', 'revoked', 'removed');

revoke all on private.studio_replacements from public, anon, authenticated, service_role;

create or replace function private.studio_replace_ttl()
returns interval language sql immutable as $$ select interval '15 minutes' $$;

-- Closes this user's expired authorizations (stages verified and removed). A "revoked" row does not
-- expire: it marks a removal from Supabase Auth that still has to be confirmed or cancelled.
create or replace function private.studio_replacements_expire(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  closed record;
begin
  for closed in
    update private.studio_replacements set stage = 'expired', closed_at = now()
      where user_id = p_user and stage in ('verified', 'removed') and expires_at <= now()
      returning id
  loop
    insert into public.audit_events (actor, kind, detail)
      values (p_user, 'studio_mfa_replacement_expired', jsonb_build_object('replacement', closed.id));
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Begin (secret key only): called by the app right after it verified the retained factor
-- ---------------------------------------------------------------------------

create or replace function public.studio_replacement_begin(p_user uuid, p_session uuid, p_retained uuid, p_target uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform 1 from public.admin_grants where user_id = p_user and revoked_at is null for update;
  if not found then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  -- Fresh verification: Supabase has just upgraded this live session with the retained factor.
  if not exists (
    select 1 from auth.sessions s where s.id = p_session and s.user_id = p_user and s.aal = 'aal2'
      and s.factor_id = p_retained and (s.not_after is null or s.not_after > now())
  ) then
    perform private.fail('CN_MFA_SESSION_INVALID');
  end if;
  -- Only from a session that was already a full studio session (Settings -> Security).
  if not exists (
    select 1 from private.studio_sessions r where r.session_id = p_session and r.user_id = p_user
      and r.registered_at > now() - interval '12 hours'
  ) then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  if p_retained is null or p_target is null or p_retained = p_target then
    perform private.fail('CN_REPLACE_SAME');
  end if;
  -- Both factors are this user's approved factors; the retained one is still verified in Supabase Auth.
  if not exists (
    select 1 from private.studio_factors a
      join auth.mfa_factors f on f.id = a.factor_id and f.user_id = p_user and f.status = 'verified' and f.factor_type = 'totp'
      where a.factor_id = p_retained and a.user_id = p_user and a.revoked_at is null
  ) or not exists (
    select 1 from private.studio_factors a where a.factor_id = p_target and a.user_id = p_user and a.revoked_at is null
  ) then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  perform private.studio_replacements_expire(p_user);
  if exists (select 1 from private.studio_replacements where user_id = p_user and stage in ('verified', 'revoked', 'removed')) then
    perform private.fail('CN_REPLACE_OPEN');
  end if;
  insert into private.studio_replacements (user_id, session_id, retained_factor, target_factor, expires_at)
    values (p_user, p_session, p_retained, p_target, now() + private.studio_replace_ttl())
    returning id into new_id;
  -- The session is now upgraded with the retained factor; keep it registered under that factor.
  update private.studio_sessions set factor_id = p_retained, registered_at = now()
    where session_id = p_session and user_id = p_user;
  update private.studio_throttle set attempts = 0 where user_id = p_user;
  insert into public.audit_events (actor, kind, detail) values (p_user, 'studio_mfa_replacement_started',
    jsonb_build_object('replacement', new_id, 'retained', p_retained, 'target', p_target));
  return new_id;
end $$;

-- ---------------------------------------------------------------------------
-- 2-3. Revoke the app's approval, then confirm removal from Supabase Auth (operator session)
-- ---------------------------------------------------------------------------

-- Common checks for the operator's own open replacement, from the session it is bound to, which must
-- still be upgraded with the retained factor. Locks the grant row and the replacement row.
create or replace function private.studio_replacement_for_update(p_id uuid)
returns private.studio_replacements language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.jwt_session_id();
  row_ private.studio_replacements;
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  perform 1 from public.admin_grants where user_id = uid and revoked_at is null for update;
  select * into row_ from private.studio_replacements where id = p_id and user_id = uid for update;
  if not found then
    perform private.fail('CN_REPLACE_NOT_FOUND');
  end if;
  if row_.session_id is distinct from sid or not exists (
    select 1 from auth.sessions s where s.id = sid and s.user_id = uid and s.factor_id = row_.retained_factor
  ) then
    perform private.fail('CN_REPLACE_SESSION');
  end if;
  return row_;
end $$;

create or replace function public.studio_replacement_revoke(p_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  row_ private.studio_replacements := private.studio_replacement_for_update(p_id);
begin
  if row_.stage in ('revoked', 'removed') then
    return row_.stage; -- retry of a step that already happened
  end if;
  if row_.stage <> 'verified' then
    perform private.fail('CN_REPLACE_CLOSED');
  end if;
  if row_.expires_at <= now() then
    perform private.fail('CN_REPLACE_EXPIRED');
  end if;
  -- Never leave the operator without a usable approved factor.
  if not exists (
    select 1 from private.studio_factors a
      join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid and f.status = 'verified' and f.factor_type = 'totp'
      where a.factor_id = row_.retained_factor and a.user_id = uid and a.revoked_at is null
  ) then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  update private.studio_factors set revoked_at = now()
    where factor_id = row_.target_factor and user_id = uid and revoked_at is null;
  delete from private.studio_sessions where user_id = uid and factor_id = row_.target_factor;
  insert into public.audit_events (actor, kind, detail) values (uid, 'studio_mfa_factor_revoked',
    jsonb_build_object('factor', row_.target_factor, 'replacement', row_.id));
  if exists (select 1 from auth.mfa_factors where id = row_.target_factor) then
    update private.studio_replacements set stage = 'revoked' where id = row_.id;
    return 'revoked';
  end if;
  -- Already gone from Supabase Auth (for example removed earlier through the Auth API).
  update private.studio_replacements set stage = 'removed' where id = row_.id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'studio_mfa_factor_unenrolled',
    jsonb_build_object('factor', row_.target_factor, 'replacement', row_.id));
  return 'removed';
end $$;

create or replace function public.studio_replacement_removed(p_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  row_ private.studio_replacements := private.studio_replacement_for_update(p_id);
begin
  if row_.stage = 'removed' then
    return 'removed';
  end if;
  if row_.stage <> 'revoked' then
    perform private.fail('CN_REPLACE_CLOSED');
  end if;
  -- The database checks Supabase Auth's own table; the app's word is not enough.
  if exists (select 1 from auth.mfa_factors where id = row_.target_factor) then
    perform private.fail('CN_REPLACE_FACTOR_PRESENT');
  end if;
  update private.studio_replacements set stage = 'removed' where id = row_.id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'studio_mfa_factor_unenrolled',
    jsonb_build_object('factor', row_.target_factor, 'replacement', row_.id));
  return 'removed';
end $$;

create or replace function public.studio_replacement_cancel(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  row_ private.studio_replacements;
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  perform 1 from public.admin_grants where user_id = uid and revoked_at is null for update;
  select * into row_ from private.studio_replacements where id = p_id and user_id = uid for update;
  if not found then
    perform private.fail('CN_REPLACE_NOT_FOUND');
  end if;
  if row_.stage not in ('verified', 'revoked', 'removed') then
    return; -- already closed
  end if;
  -- A revoked approval stays revoked: cancelling never restores the old factor.
  update private.studio_replacements set stage = 'cancelled', closed_at = now() where id = row_.id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'studio_mfa_replacement_cancelled',
    jsonb_build_object('replacement', row_.id, 'stage', row_.stage));
end $$;

-- A factor whose approval this app revoked but which is still registered in Supabase Auth, after the
-- app removed it there: records the removal (the database checks it is really gone).
create or replace function public.studio_revoked_factor_removed(p_factor uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  if not exists (select 1 from private.studio_factors where factor_id = p_factor and user_id = uid and revoked_at is not null) then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  if exists (select 1 from auth.mfa_factors where id = p_factor) then
    perform private.fail('CN_REPLACE_FACTOR_PRESENT');
  end if;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'studio_mfa_factor_unenrolled', jsonb_build_object('factor', p_factor));
end $$;

-- ---------------------------------------------------------------------------
-- 4. Registration: the enrolment window, or one open replacement authorization
-- ---------------------------------------------------------------------------

create or replace function public.studio_mfa_register(p_user uuid, p_session uuid, p_factor uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  grant_row public.admin_grants;
  is_new boolean := false;
  repl private.studio_replacements;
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
    -- A factor this app once approved and then revoked is never approved again.
    if exists (select 1 from private.studio_factors where factor_id = p_factor) then
      perform private.fail('CN_MFA_FACTOR_INVALID');
    end if;
    perform private.studio_replacements_expire(p_user);
    -- A replacement authorizes one factor, created after it started, verified in the session it is bound to.
    select * into repl from private.studio_replacements r
      where r.user_id = p_user and r.stage = 'removed' and r.session_id = p_session and r.expires_at > now()
        and exists (select 1 from auth.mfa_factors f where f.id = p_factor and f.created_at >= r.created_at)
      for update;
    if not found and (grant_row.enroll_until is null or grant_row.enroll_until <= now()) then
      perform private.fail('CN_ENROLL_CLOSED');
    end if;
    if (select count(*) from private.studio_factors where user_id = p_user and revoked_at is null) >= 2 then
      perform private.fail('CN_MFA_FACTOR_LIMIT');
    end if;
    insert into private.studio_factors (factor_id, user_id) values (p_factor, p_user);
    is_new := true;
    insert into public.audit_events (actor, kind, detail)
      values (p_user, 'studio_mfa_factor_approved', jsonb_build_object('factor', p_factor));
    if repl.id is not null then
      update private.studio_replacements set stage = 'completed', new_factor = p_factor, closed_at = now() where id = repl.id;
      insert into public.audit_events (actor, kind, detail) values (p_user, 'studio_mfa_replacement_completed',
        jsonb_build_object('replacement', repl.id, 'factor', p_factor, 'replaced', repl.target_factor));
    end if;
  end if;
  insert into private.studio_sessions (session_id, user_id, factor_id) values (p_session, p_user, p_factor)
    on conflict (session_id) do update set factor_id = excluded.factor_id, registered_at = now()
    where private.studio_sessions.user_id = excluded.user_id;
  update private.studio_throttle set attempts = 0 where user_id = p_user;
  insert into public.audit_events (actor, kind, detail)
    values (p_user, 'studio_mfa_verified', jsonb_build_object('factor', p_factor, 'new_factor', is_new));
end $$;

-- ---------------------------------------------------------------------------
-- 5. Studio state: adds the open replacement and revoked factors still registered in Supabase Auth
-- ---------------------------------------------------------------------------

create or replace function public.studio_access()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.jwt_session_id();
  grant_row public.admin_grants;
  operator boolean;
  approved uuid[];
  factors jsonb;
  unapproved integer;
  throttle_row private.studio_throttle;
  locked timestamptz;
  repl private.studio_replacements;
  leftovers jsonb;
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
  select coalesce(jsonb_agg(jsonb_build_object('id', a.factor_id, 'label', private.studio_factor_label(a.label, f.friendly_name),
      'approved_at', a.approved_at) order by a.approved_at), '[]'::jsonb) into factors
    from private.studio_factors a
    join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid and f.status = 'verified'
    where a.user_id = uid and a.revoked_at is null;
  -- Verified in Supabase Auth but not approved here (includes revoked factors still registered).
  select count(*) into unapproved from auth.mfa_factors f
    where f.user_id = uid and f.status = 'verified' and not (f.id = any (approved));
  select coalesce(jsonb_agg(jsonb_build_object('id', a.factor_id, 'label', private.studio_factor_label(a.label, f.friendly_name),
      'revoked_at', a.revoked_at) order by a.revoked_at), '[]'::jsonb) into leftovers
    from private.studio_factors a
    join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid
    where a.user_id = uid and a.revoked_at is not null;
  select * into throttle_row from private.studio_throttle where user_id = uid;
  if found and throttle_row.attempts >= private.studio_max_attempts()
     and throttle_row.window_started_at > now() - private.studio_window() then
    locked := throttle_row.window_started_at + private.studio_window();
  end if;
  if operator then
    perform private.studio_replacements_expire(uid);
  end if;
  select * into repl from private.studio_replacements
    where user_id = uid and stage in ('verified', 'revoked', 'removed');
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
    'factors', factors,
    'unapproved_factors', unapproved,
    'revoked_factors', leftovers,
    'replacement', case when repl.id is null then null else jsonb_build_object(
      'id', repl.id, 'stage', repl.stage, 'retained', repl.retained_factor, 'target', repl.target_factor,
      'expires_at', repl.expires_at, 'this_session', repl.session_id = sid,
      'can_enroll', repl.stage = 'removed' and repl.expires_at > now() and repl.session_id = sid) end,
    'locked_until', locked);
end $$;

-- ---------------------------------------------------------------------------
-- 6. Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_replacement_begin(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.studio_replacement_begin(uuid, uuid, uuid, uuid) to service_role;
revoke execute on function public.studio_replacement_revoke(uuid), public.studio_replacement_removed(uuid),
  public.studio_replacement_cancel(uuid), public.studio_revoked_factor_removed(uuid) from public, anon;
grant execute on function public.studio_replacement_revoke(uuid), public.studio_replacement_removed(uuid),
  public.studio_replacement_cancel(uuid), public.studio_revoked_factor_removed(uuid) to authenticated;
-- studio_access() and studio_mfa_register() keep their grants through create or replace.
