-- 28. Studio → 설정 → 보안 → 예비 인증 앱 추가 (P4.10-A).
-- Until now a second authenticator could be added only after the owner opened admin_grants.enroll_until with SQL. The operator
-- can now open a window from Studio, by proving the authenticator they already have once more. The window is short, for one new
-- authenticator, and only for the session that proved it. Nothing here revokes, replaces or removes an authenticator, the limit
-- of two stays, and a signed-in session alone is never enough. No codes, keys or QR data reach the database.

create table private.studio_spares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  verified_factor uuid not null,
  stage text not null default 'open' check (stage in ('open', 'completed', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  new_factor uuid,
  closed_at timestamptz,
  check (new_factor is distinct from verified_factor)
);
create unique index studio_spares_one_open on private.studio_spares (user_id) where stage = 'open';
revoke all on private.studio_spares from public, anon, authenticated, service_role;

create or replace function private.studio_spare_ttl()
returns interval language sql immutable set search_path = '' as $$ select interval '10 minutes' $$;

create or replace function private.studio_spares_expire(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  closed record;
begin
  for closed in update private.studio_spares set stage = 'expired', closed_at = now()
    where user_id = p_user and stage = 'open' and expires_at <= now() returning id
  loop
    insert into public.audit_events (actor, kind, detail) values (p_user, 'studio_mfa_spare_expired', jsonb_build_object('spare', closed.id));
  end loop;
end $$;

-- Secret key only: the app counts the attempt (studio_mfa_attempt) and Supabase verifies the code just before this call.
create or replace function public.studio_spare_begin(p_user uuid, p_session uuid, p_factor uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  perform 1 from public.admin_grants where user_id = p_user and revoked_at is null for update;
  if not found then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  -- This live session was verified with that authenticator in the last two minutes, not merely at sign-in.
  if not exists (
    select 1 from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id
    where s.id = p_session and s.user_id = p_user and s.aal = 'aal2' and s.factor_id = p_factor
      and (s.not_after is null or s.not_after > now())
      and c.authentication_method = 'totp' and c.updated_at > now() - interval '2 minutes'
  ) then
    perform private.fail('CN_MFA_SESSION_INVALID');
  end if;
  if not exists (
    select 1 from private.studio_sessions r where r.session_id = p_session and r.user_id = p_user
      and r.registered_at > now() - interval '12 hours'
  ) then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  if not exists (
    select 1 from private.studio_factors a
      join auth.mfa_factors f on f.id = a.factor_id and f.user_id = p_user and f.status = 'verified' and f.factor_type = 'totp'
      where a.factor_id = p_factor and a.user_id = p_user and a.revoked_at is null
  ) then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  if (select count(*) from private.studio_factors where user_id = p_user and revoked_at is null) >= 2 then
    perform private.fail('CN_MFA_FACTOR_LIMIT');
  end if;
  perform private.studio_replacements_expire(p_user);
  if exists (select 1 from private.studio_replacements where user_id = p_user and stage in ('verified', 'revoked', 'removed')) then
    perform private.fail('CN_REPLACE_OPEN');
  end if;
  perform private.studio_spares_expire(p_user);
  if exists (select 1 from private.studio_spares where user_id = p_user and stage = 'open') then
    perform private.fail('CN_SPARE_OPEN');
  end if;
  insert into private.studio_spares (user_id, session_id, verified_factor, expires_at)
    values (p_user, p_session, p_factor, now() + private.studio_spare_ttl()) returning id into new_id;
  update private.studio_sessions set factor_id = p_factor, registered_at = now() where session_id = p_session and user_id = p_user;
  update private.studio_throttle set attempts = 0 where user_id = p_user;
  insert into public.audit_events (actor, kind, detail) values (p_user, 'studio_mfa_spare_started',
    jsonb_build_object('spare', new_id, 'verified_with', p_factor));
  return new_id;
end $$;

-- Closing the window from any studio session of the same operator. The authenticator in use is not touched.
create or replace function public.studio_spare_cancel(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  perform 1 from public.admin_grants where user_id = uid and revoked_at is null for update;
  update private.studio_spares set stage = 'cancelled', closed_at = now() where id = p_id and user_id = uid and stage = 'open';
  if found then
    insert into public.audit_events (actor, kind, detail) values (uid, 'studio_mfa_spare_cancelled', jsonb_build_object('spare', p_id));
  elsif not exists (select 1 from private.studio_spares where id = p_id and user_id = uid) then
    perform private.fail('CN_SPARE_NOT_FOUND');
  end if;
end $$;

-- The function of migration 6 with the spare authorization beside the replacement one; everything else is unchanged.
create or replace function public.studio_mfa_register(p_user uuid, p_session uuid, p_factor uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  grant_row public.admin_grants;
  is_new boolean := false;
  repl private.studio_replacements;
  spare private.studio_spares;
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
    perform private.studio_spares_expire(p_user);
    -- A replacement authorizes one factor, created after it started, verified in the session it is bound to.
    select * into repl from private.studio_replacements r
      where r.user_id = p_user and r.stage = 'removed' and r.session_id = p_session and r.expires_at > now()
        and exists (select 1 from auth.mfa_factors f where f.id = p_factor and f.created_at >= r.created_at)
      for update;
    -- So does a spare authorization (migration 28), under the same conditions.
    select * into spare from private.studio_spares r
      where r.user_id = p_user and r.stage = 'open' and r.session_id = p_session and r.expires_at > now()
        and exists (select 1 from auth.mfa_factors f where f.id = p_factor and f.created_at >= r.created_at)
      for update;
    if repl.id is null and spare.id is null and (grant_row.enroll_until is null or grant_row.enroll_until <= now()) then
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
    if spare.id is not null then
      update private.studio_spares set stage = 'completed', new_factor = p_factor, closed_at = now() where id = spare.id;
      insert into public.audit_events (actor, kind, detail) values (p_user, 'studio_mfa_spare_completed',
        jsonb_build_object('spare', spare.id, 'factor', p_factor, 'verified_with', spare.verified_factor));
    end if;
  end if;
  insert into private.studio_sessions (session_id, user_id, factor_id) values (p_session, p_user, p_factor)
    on conflict (session_id) do update set factor_id = excluded.factor_id, registered_at = now()
    where private.studio_sessions.user_id = excluded.user_id;
  update private.studio_throttle set attempts = 0 where user_id = p_user;
  insert into public.audit_events (actor, kind, detail)
    values (p_user, 'studio_mfa_verified', jsonb_build_object('factor', p_factor, 'new_factor', is_new));
end $$;

-- The function of migration 6 with 'spare' added to its answer; everything else is unchanged.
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
  spare private.studio_spares;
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
    perform private.studio_spares_expire(uid);
  end if;
  select * into repl from private.studio_replacements
    where user_id = uid and stage in ('verified', 'revoked', 'removed');
  select * into spare from private.studio_spares where user_id = uid and stage = 'open';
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
    'spare', case when spare.id is null then null else jsonb_build_object(
      'id', spare.id, 'verified', spare.verified_factor, 'expires_at', spare.expires_at, 'this_session', spare.session_id = sid,
      'can_enroll', spare.expires_at > now() and spare.session_id = sid) end,
    'locked_until', locked);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_spare_begin(uuid, uuid, uuid), public.studio_spare_cancel(uuid) from public, anon, authenticated;
grant execute on function public.studio_spare_begin(uuid, uuid, uuid) to service_role;
grant execute on function public.studio_spare_cancel(uuid) to authenticated;
