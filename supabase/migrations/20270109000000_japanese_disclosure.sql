-- Migration 30: Japanese spellings of the seller, the state of the report to the authority, and 特定商取引法に基づく表記 in Studio (P4.10-A.2).
--
-- * Three public display fields: business_name_ja, representative_ja, address_ja. They start empty; Japanese pages then use the English
--   spelling, as before. A site version that does not know them keeps saving the others (a key that is left out keeps its value).
-- * private.seller_filing: how far a report of changes to the authority has come. For operators only: no public function returns it,
--   and the public report number stays exactly as saved. There is no field for a receipt number on purpose.
-- * The Japanese disclosure page is one more policy document, slug 'legal', Japanese only: the same drafts, versions, history,
--   restoration, operator gate and checks (migrations 22 and 27). It is not one of the twelve.
-- * Publishing a version of it does not show it. private.legal_display does, and only after a version is in force and the
--   details it must name are saved; a missing telephone number has to be accepted by name, and that is recorded.
-- * public.studio_policy_release_publish_with_legal publishes the twelve policies and this page in one transaction.
-- * Publishes nothing and shows nothing by itself.

-- 1. Japanese spellings ------------------------------------------------------

create or replace function private.seller_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
    'support_phone', 'support_email', 'support_hours', 'confirmation_timing',
    'business_name_en', 'representative_en', 'address_en', 'closed_days', 'privacy_officer', 'privacy_email', 'privacy_phone',
    'business_name_ja', 'representative_ja', 'address_ja']
$$;

create or replace function private.seller_field_valid(p_key text, p_value text)
returns boolean language sql immutable set search_path = '' as $$
  select p_value is null or (
    p_value = regexp_replace(btrim(p_value), '\s+', ' ', 'g')
    and length(p_value) >= 1
    and p_value !~ '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]'
    and coalesce(case p_key
      when 'business_name' then length(p_value) <= 100
      when 'representative' then length(p_value) <= 60
      when 'business_number' then p_value ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$'
      when 'address' then length(p_value) <= 200
      when 'mail_order_number' then length(p_value) <= 60 and p_value ~ '[0-9]' and p_value ~ '^[0-9A-Za-z가-힣() .-]+$'
      when 'registration_authority' then length(p_value) <= 60
      when 'support_phone' then private.seller_phone_valid(p_value)
      when 'support_email' then length(p_value) <= 254 and p_value ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$'
      when 'support_hours' then length(p_value) <= 200
      when 'confirmation_timing' then length(p_value) <= 200
      when 'business_name_en' then length(p_value) <= 100 and p_value !~ '[가-힣]'
      when 'representative_en' then length(p_value) <= 60 and p_value !~ '[가-힣]'
      when 'address_en' then length(p_value) <= 200 and p_value !~ '[가-힣]'
      when 'closed_days' then length(p_value) <= 200
      when 'privacy_officer' then length(p_value) <= 60
      when 'privacy_email' then length(p_value) <= 254 and p_value ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$'
      when 'privacy_phone' then private.seller_phone_valid(p_value)
      when 'business_name_ja' then length(p_value) <= 100 and p_value !~ '[가-힣]'
      when 'representative_ja' then length(p_value) <= 60 and p_value !~ '[가-힣]'
      when 'address_ja' then length(p_value) <= 200 and p_value !~ '[가-힣]'
    end, false)
  )
$$;

alter table private.seller_settings
  add column business_name_ja text check (private.seller_field_valid('business_name_ja', business_name_ja)),
  add column representative_ja text check (private.seller_field_valid('representative_ja', representative_ja)),
  add column address_ja text check (private.seller_field_valid('address_ja', address_ja));

-- As migration 18, with the three new columns.
create or replace function public.studio_seller_settings_save(p_values jsonb, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  keys text[] := private.seller_keys();
  k text;
  cur private.seller_settings;
  old_values jsonb;
  next_values jsonb;
  changed text[];
  next_revision integer;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_values) key where not key = any (keys))
     or not p_values ?& keys[1:10]
     or exists (select 1 from jsonb_each(p_values) e where jsonb_typeof(e.value) not in ('string', 'null')) then
    perform private.fail('CN_SELLER_FIELDS');
  end if;
  foreach k in array keys loop
    if not private.seller_field_valid(k, p_values ->> k) then
      perform private.fail('CN_SELLER_INVALID');
    end if;
  end loop;
  select * into cur from private.seller_settings where id for update;
  if not found then
    insert into private.seller_settings (id) values (true) returning * into cur;
  end if;
  if p_revision is distinct from cur.revision then
    perform private.fail('CN_SELLER_STALE');
  end if;
  old_values := private.seller_values(cur);
  next_values := old_values || p_values;
  select array_agg(key order by n) into changed
    from unnest(keys) with ordinality as u(key, n) where (old_values ->> key) is distinct from (next_values ->> key);
  if changed is null then
    return jsonb_build_object('revision', cur.revision, 'changed', '[]'::jsonb);
  end if;
  update private.seller_settings set
    business_name = next_values ->> 'business_name', representative = next_values ->> 'representative',
    business_number = next_values ->> 'business_number', address = next_values ->> 'address',
    mail_order_number = next_values ->> 'mail_order_number', registration_authority = next_values ->> 'registration_authority',
    support_phone = next_values ->> 'support_phone', support_email = next_values ->> 'support_email',
    support_hours = next_values ->> 'support_hours', confirmation_timing = next_values ->> 'confirmation_timing',
    business_name_en = next_values ->> 'business_name_en', representative_en = next_values ->> 'representative_en',
    address_en = next_values ->> 'address_en', closed_days = next_values ->> 'closed_days',
    privacy_officer = next_values ->> 'privacy_officer', privacy_email = next_values ->> 'privacy_email',
    privacy_phone = next_values ->> 'privacy_phone',
    business_name_ja = next_values ->> 'business_name_ja', representative_ja = next_values ->> 'representative_ja', address_ja = next_values ->> 'address_ja',
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id
    returning revision into next_revision;
  insert into private.seller_history (revision, changed, before, after, saved_by) values (next_revision, changed,
    (select jsonb_object_agg(c, old_values -> c) from unnest(changed) c),
    (select jsonb_object_agg(c, next_values -> c) from unnest(changed) c), uid);
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'seller_settings_updated', jsonb_build_object('fields', to_jsonb(changed), 'revision', next_revision));
  return jsonb_build_object('revision', next_revision, 'changed', to_jsonb(changed));
end $$;

-- 2. Report to the authority -------------------------------------------------

create table private.seller_filing (
  id boolean primary key default true check (id),
  status text not null check (status in ('reported', 'preparing', 'processing', 'accepted', 'check')),
  submitted_on date,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
revoke all on private.seller_filing from public, anon, authenticated, service_role;

create or replace function public.studio_seller_filing()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select to_jsonb(f) - '{id,updated_by}'::text[] from private.seller_filing f where f.id);
end $$;

create or replace function public.studio_seller_filing_save(p_status text, p_submitted_on date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_status is null or p_status not in ('reported', 'preparing', 'processing', 'accepted', 'check')
     or p_submitted_on > private.seoul_day(now()) then
    perform private.fail('CN_FILING_INVALID');
  end if;
  insert into private.seller_filing (id, status, submitted_on, updated_by) values (true, p_status, p_submitted_on, uid)
    on conflict (id) do update set status = excluded.status, submitted_on = excluded.submitted_on, updated_at = now(), updated_by = uid;
  insert into public.audit_events (actor, kind, detail) values (uid, 'seller_filing_updated', jsonb_build_object('status', p_status));
end $$;

-- 3. The Japanese disclosure page ---------------------------------------------

alter table private.policy_documents drop constraint policy_documents_slug_check;
alter table private.policy_documents add constraint policy_documents_slug_check
  check (slug in ('terms', 'privacy', 'refund', 'license') or (slug = 'legal' and locale = 'ja'));

create table private.legal_display (
  id boolean primary key default true check (id),
  visible boolean not null default false,
  footer_link boolean not null default false,
  accepted_missing text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (visible or not footer_link)
);
revoke all on private.legal_display from public, anon, authenticated, service_role;

create or replace function private.legal_visible()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select d.visible from private.legal_display d where d.id), false)
$$;

-- As migration 22, with the new document.
create or replace function public.studio_policy_start(p_slug text, p_locale text, p_from uuid, p_content jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  origin private.policy_documents;
  created uuid;
begin
  perform private.policy_promote();
  if p_from is not null then
    select * into origin from private.policy_documents where id = p_from and slug = p_slug and locale = p_locale;
    if not found then
      perform private.fail('CN_POLICY_NOT_FOUND');
    end if;
    p_content := origin.content;
  end if;
  if p_slug is null or p_slug not in ('terms', 'privacy', 'refund', 'license', 'legal') or p_locale is null or p_locale not in ('ko', 'en', 'ja')
     or (p_slug = 'legal' and p_locale <> 'ja')
     or not private.policy_content_ok(p_content) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  insert into private.policy_documents (slug, locale, content, based_on, source_id, created_by, updated_by)
    values (p_slug, p_locale, p_content, p_from, origin.source_id, uid, uid)
    on conflict do nothing returning id into created;
  if created is null then
    perform private.fail('CN_POLICY_OPEN');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_started', jsonb_build_object('policy', p_slug, 'locale', p_locale, 'document', created, 'from', p_from));
  return created;
end $$;

-- As migration 27, copying the Japanese spellings too.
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
        'business_name_en', 'representative_en', 'address_en', 'privacy_officer',
        'business_name_ja', 'representative_ja', 'address_ja']) k)),
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id = d.id returning * into d;
  insert into public.audit_events (actor, kind, detail) values (uid, case when p_publish_at is null then 'policy_published' else 'policy_scheduled' end,
    jsonb_build_object('policy', d.slug, 'locale', d.locale, 'document', d.id, 'version', d.version, 'effective_on', d.effective_on, 'publish_at', d.publish_at));
  return jsonb_build_object('state', d.state, 'version', d.version, 'publish_at', d.publish_at, 'effective_on', d.effective_on);
end $$;

-- As migration 22; the Japanese disclosure answers as if it did not exist until it is shown.
create or replace function public.policy_page(p_slug text, p_locale text, p_version integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  current private.policy_documents := private.policy_in_force(p_slug, p_locale, now());
  upcoming private.policy_documents;
  chosen private.policy_documents;
begin
  if p_slug = 'legal' and not private.legal_visible() then
    return jsonb_build_object('current', null, 'upcoming', null, 'chosen', null, 'versions', '[]'::jsonb);
  end if;
  select * into upcoming from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.state in ('scheduled', 'published')
    and d.publish_at <= now() and d.version > coalesce(current.version, 0) order by d.version limit 1;
  if p_version is not null then
    select * into chosen from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.version = p_version
      and d.state in ('scheduled', 'published') and d.publish_at <= now();
  end if;
  return jsonb_build_object('current', private.policy_public(current), 'upcoming', private.policy_public(upcoming), 'chosen', private.policy_public(chosen),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', d.version, 'effective_on', d.effective_on, 'change_note', d.change_note) order by d.version desc)
      from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.state in ('scheduled', 'published') and d.publish_at <= now()), '[]'::jsonb));
end $$;

create or replace function public.policy_index()
returns table (slug text, locale text, title text, version integer, effective_on date)
language sql stable security definer set search_path = '' as $$
  select distinct on (d.slug, d.locale) d.slug, d.locale, d.content ->> 'title', d.version, d.effective_on
  from private.policy_documents d where d.state in ('scheduled', 'published') and d.publish_at <= now()
    and (d.slug <> 'legal' or private.legal_visible())
  order by d.slug, d.locale, (d.effective_on <= private.seoul_day(now())) desc,
    case when d.effective_on <= private.seoul_day(now()) then -d.version else d.version end
$$;

-- For visitors: whether the page is shown and linked.
create or replace function public.legal_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('visible', private.legal_visible() and (private.policy_in_force('legal', 'ja', now())).id is not null,
    'footer', coalesce((select d.footer_link from private.legal_display d where d.id), false) and (private.policy_in_force('legal', 'ja', now())).id is not null)
$$;

create or replace function private.legal_missing()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s jsonb;
begin
  select to_jsonb(k) into s from private.seller_settings k where k.id;
  return jsonb_build_object(
    'required', coalesce((select jsonb_agg(f order by i) from unnest(array['business_name', 'representative', 'address', 'support_email']) with ordinality u(f, i)
      where nullif(btrim(coalesce(s ->> f, '')), '') is null), '[]'::jsonb),
    'acceptable', coalesce((select jsonb_agg(f order by i) from unnest(array['support_phone']) with ordinality u(f, i)
      where nullif(btrim(coalesce(s ->> f, '')), '') is null), '[]'::jsonb));
end $$;

create or replace function private.legal_details(p_accepted text[])
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  missing jsonb := private.legal_missing();
  acceptable text[] := array(select jsonb_array_elements_text(missing -> 'acceptable'));
begin
  if jsonb_array_length(missing -> 'required') > 0 then
    perform private.fail('CN_LEGAL_SELLER');
  end if;
  if not acceptable <@ coalesce(p_accepted, '{}') then
    perform private.fail('CN_LEGAL_ACCEPT');
  end if;
  return acceptable;
end $$;

create or replace function public.studio_legal()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  open_row private.policy_documents;
begin
  perform private.require_admin();
  perform private.policy_promote();
  select * into open_row from private.policy_documents d where d.slug = 'legal' and d.state in ('draft', 'review', 'scheduled');
  return jsonb_build_object(
    'visible', private.legal_visible(),
    'footer', coalesce((select d.footer_link from private.legal_display d where d.id), false),
    'in_force', (private.policy_in_force('legal', 'ja', now())).id,
    'missing', private.legal_missing(),
    'open', case when open_row.id is not null then jsonb_build_object('document', open_row.id, 'state', open_row.state, 'revision', open_row.revision,
      'sha256', private.policy_sha256(open_row.content), 'content', open_row.content) end,
    'rows', coalesce((select jsonb_agg(private.policy_row(d) order by d.created_at desc) from private.policy_documents d where d.slug = 'legal'), '[]'::jsonb));
end $$;

-- Hiding always works. Showing needs a version in force and the details.
create or replace function public.studio_legal_display(p_visible boolean, p_footer boolean, p_accepted text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  accepted text[] := '{}';
begin
  if p_visible is null or p_footer is null or (p_footer and not p_visible) then
    perform private.fail('CN_LEGAL_INVALID');
  end if;
  if p_visible then
    if (private.policy_in_force('legal', 'ja', now())).id is null then
      perform private.fail('CN_LEGAL_NOT_PUBLISHED');
    end if;
    accepted := private.legal_details(p_accepted);
  end if;
  insert into private.legal_display (id, visible, footer_link, accepted_missing, updated_by) values (true, p_visible, p_footer, accepted, uid)
    on conflict (id) do update set visible = excluded.visible, footer_link = excluded.footer_link, accepted_missing = excluded.accepted_missing, updated_at = now(), updated_by = uid;
  insert into public.audit_events (actor, kind, detail) values (uid, 'legal_display_updated',
    jsonb_build_object('visible', p_visible, 'footer', p_footer, 'accepted_missing', accepted));
end $$;

-- The twelve and this page, one effective day, one transaction. p_sha256: the text the operator read.
create or replace function public.studio_policy_release_publish_with_legal(p_release uuid, p_effective_on date, p_accepted text[], p_confirmed boolean, p_legal uuid, p_sha256 text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  answer jsonb := public.studio_policy_release_publish(p_release, p_effective_on, p_accepted, p_confirmed);
  d private.policy_documents;
  published jsonb;
begin
  select * into d from private.policy_documents where id = p_legal and slug = 'legal' and state in ('draft', 'review') for update;
  if not found then
    perform private.fail('CN_POLICY_STATE');
  end if;
  if private.policy_sha256(d.content) is distinct from p_sha256 then
    perform private.fail('CN_POLICY_RELEASE_CHANGED');
  end if;
  update private.policy_documents set effective_on = p_effective_on, change_note = coalesce(change_note,
      case when not exists (select 1 from private.policy_documents k where k.slug = 'legal' and k.version is not null) then '初版' end) where id = d.id;
  published := public.studio_policy_publish(d.id, d.revision, null, true);
  -- With a later effective day the page is shown from that day on: visitors see nothing before a version is in force.
  insert into private.legal_display (id, visible, footer_link, accepted_missing, updated_by) values (true, true, true, private.legal_details(p_accepted), uid)
    on conflict (id) do update set visible = true, footer_link = true, accepted_missing = excluded.accepted_missing, updated_at = now(), updated_by = uid;
  insert into public.audit_events (actor, kind, detail) values (uid, 'legal_published_with_release', jsonb_build_object('release', p_release, 'document', d.id, 'version', published -> 'version'));
  return answer || jsonb_build_object('legal', published);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_seller_filing(), public.studio_seller_filing_save(text, date), public.legal_status(), public.studio_legal(),
  public.studio_legal_display(boolean, boolean, text[]), public.studio_policy_release_publish_with_legal(uuid, date, text[], boolean, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.legal_status() to anon, authenticated;
grant execute on function public.studio_seller_filing(), public.studio_seller_filing_save(text, date), public.studio_legal(),
  public.studio_legal_display(boolean, boolean, text[]), public.studio_policy_release_publish_with_legal(uuid, date, text[], boolean, uuid, text) to authenticated;
