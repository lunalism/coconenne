-- Policies come in Japanese too: a text that still says 「確認中」 (to be confirmed) must not be published either.
-- The function is the one of migration 22 (20270101000000_policy_documents.sql) with that word added to the check;
-- nothing else changes, and no stored row is touched. Its grants stay as they are (create or replace keeps them).
create or replace function public.studio_policy_publish(p_id uuid, p_revision integer, p_publish_at timestamptz, p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.policy_documents := private.policy_open_row(p_id, p_revision, array['draft', 'review']);
  at_time timestamptz := coalesce(p_publish_at, now());
  last_version integer;
  last_effective date;
  s private.seller_settings;
begin
  if p_confirmed is not true then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  if p_publish_at is not null and (p_publish_at <= now() or p_publish_at > now() + interval '1 year') then
    perform private.fail('CN_POLICY_TIME_INVALID');
  end if;
  if d.content::text ~* '확인 중|確認中|to be confirmed' then
    perform private.fail('CN_POLICY_UNSETTLED');
  end if;
  if d.change_note is null then
    perform private.fail('CN_POLICY_NOTE_REQUIRED');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('policy:' || d.slug || ':' || d.locale, 0));
  select max(version), max(effective_on) into last_version, last_effective from private.policy_documents
    where slug = d.slug and locale = d.locale and version is not null;
  if d.effective_on is null or d.effective_on < private.seoul_day(at_time) or d.effective_on < last_effective
     or (last_version is not null and d.effective_on < private.seoul_day(at_time) + case d.notice when 'advance' then 7 when 'reconsent' then 30 else 0 end) then
    perform private.fail('CN_POLICY_EFFECTIVE_INVALID');
  end if;
  select * into s from private.seller_settings where id;
  update private.policy_documents set state = case when p_publish_at is null then 'published' else 'scheduled' end,
    version = coalesce(last_version, 0) + 1, publish_at = at_time, published_at = case when p_publish_at is null then at_time end, published_by = uid,
    identity = jsonb_build_object('seller_revision', coalesce(s.revision, 0), 'values', (select jsonb_object_agg(k, to_jsonb(s) -> k)
      from unnest(array['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
        'business_name_en', 'representative_en', 'address_en', 'privacy_officer']) k)),
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id = d.id returning * into d;
  insert into public.audit_events (actor, kind, detail) values (uid, case when p_publish_at is null then 'policy_published' else 'policy_scheduled' end,
    jsonb_build_object('policy', d.slug, 'locale', d.locale, 'document', d.id, 'version', d.version, 'effective_on', d.effective_on, 'publish_at', d.publish_at));
  return jsonb_build_object('state', d.state, 'version', d.version, 'publish_at', d.publish_at, 'effective_on', d.effective_on);
end $$;
