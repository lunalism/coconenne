-- Studio authenticator labels (DEC-045). Supabase Auth sets a factor's friendly_name at enrolment
-- and offers no API to change it, so an owner-chosen label is kept here, keyed by factor id.
-- Labels are display text only: access is still decided by factor ids in public.is_admin().
--   * Enrolment: the app passes the chosen name to Supabase as friendly_name; it is the label until renamed.
--   * Rename: public.studio_factor_rename(factor id, label), only for a fully authenticated operator
--     (public.is_admin(): grant + registered aal2 session) and only for that operator's own approved
--     factor. No secret, factor or session changes.

alter table private.studio_factors add column label text;

-- 1-40 characters after trimming, no control characters.
create or replace function private.studio_label_valid(p_label text)
returns boolean language sql immutable set search_path = '' as $$
  select p_label is not null and p_label = btrim(p_label) and char_length(p_label) between 1 and 40
    and p_label !~ '[[:cntrl:]]'
$$;

alter table private.studio_factors add constraint studio_factors_label_valid
  check (label is null or private.studio_label_valid(label));

create or replace function private.studio_factor_label(p_label text, p_friendly text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(p_label, nullif(left(btrim(coalesce(p_friendly, '')), 60), ''), '인증 앱')
$$;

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
  -- Approved factors with their display label (owner-set label, else the name given at enrolment).
  select coalesce(jsonb_agg(jsonb_build_object('id', a.factor_id, 'label', private.studio_factor_label(a.label, f.friendly_name),
      'approved_at', a.approved_at) order by a.approved_at), '[]'::jsonb) into factors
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
    'factors', factors,
    'unapproved_factors', unapproved,
    'locked_until', locked);
end $$;

create or replace function public.studio_factor_rename(p_factor uuid, p_label text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  clean text := btrim(coalesce(p_label, ''));
begin
  if not public.is_admin() then
    perform private.fail('CN_ADMIN_REQUIRED', '42501');
  end if;
  if not private.studio_label_valid(clean) then
    perform private.fail('CN_LABEL_INVALID');
  end if;
  -- Own, approved, still-verified factor only; identified by id, never by position or time.
  perform 1 from private.studio_factors a
    join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid and f.status = 'verified'
    where a.factor_id = p_factor and a.user_id = uid and a.revoked_at is null
    for update of a;
  if not found then
    perform private.fail('CN_MFA_FACTOR_INVALID');
  end if;
  if exists (
    select 1 from private.studio_factors a
      join auth.mfa_factors f on f.id = a.factor_id and f.user_id = uid and f.status = 'verified'
      where a.user_id = uid and a.revoked_at is null and a.factor_id <> p_factor
        and lower(private.studio_factor_label(a.label, f.friendly_name)) = lower(clean)
  ) then
    perform private.fail('CN_LABEL_TAKEN');
  end if;
  update private.studio_factors set label = clean where factor_id = p_factor and user_id = uid;
  -- Ids only in the audit log; the label is visible in the studio itself.
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'studio_mfa_factor_renamed', jsonb_build_object('factor', p_factor));
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_factor_rename(uuid, text) from public, anon;
grant execute on function public.studio_factor_rename(uuid, text) to authenticated;
-- studio_access() keeps its grants (authenticated only) through create or replace.
