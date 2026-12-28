-- 29. The twelve policies (four policies, three languages) go public together, or not at all (P4.10-A).
--
-- * A release names the twelve approved versions by document and by the SHA-256 of their text. If one word of one text changes
--   after approval, nothing is published until the operator approves again.
-- * Publication calls the existing studio_policy_publish (migrations 22 and 27) twelve times inside one transaction with one
--   effective day. Any refusal undoes all of it, so visitors never see some languages or some policies only.
-- * Required business details are checked in the database. The few a sole trader may not have yet (phone, mail-order number,
--   English spelling) stop publication unless the operator names each one as knowingly missing; the names are recorded.
-- * Going back to an earlier release publishes new versions with the earlier texts. A published version is never changed.
-- * Nothing is published by this migration.

create table private.policy_releases (
  id uuid primary key default gen_random_uuid(),
  stage text not null default 'approved' check (stage in ('approved', 'published', 'withdrawn')),
  -- [{slug, locale, document, sha256}], twelve of them; versions are added at publication.
  documents jsonb not null check (jsonb_typeof(documents) = 'array'),
  restored_from uuid references private.policy_releases (id),
  effective_on date,
  accepted_missing text[] not null default '{}',
  seller_revision integer,
  approved_at timestamptz not null default now(),
  approved_by uuid,
  closed_at timestamptz,
  closed_by uuid,
  check ((stage = 'published') = (effective_on is not null and seller_revision is not null)),
  check ((stage = 'approved') = (closed_at is null))
);
create unique index policy_releases_one_open on private.policy_releases ((true)) where stage = 'approved';
revoke all on private.policy_releases from public, anon, authenticated, service_role;

create or replace function private.policy_releases_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.stage <> 'approved' then
    raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger policy_releases_guard before update or delete on private.policy_releases
  for each row execute function private.policy_releases_guard();

create or replace function private.policy_sha256(p_content jsonb)
returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex') $$;

-- Every slot there must be, in reading order.
create or replace function private.policy_slots()
returns table (n integer, slug text, locale text) language sql immutable set search_path = '' as $$
  select ((s.i - 1) * 3 + l.i)::integer, s.slug, l.locale
  from unnest(array['terms', 'privacy', 'refund', 'license']) with ordinality s(slug, i)
    cross join unnest(array['ko', 'en', 'ja']) with ordinality l(locale, i) order by 1
$$;

-- Details the policies need. required: never without. acceptable: may be missing only when the operator says so by name.
create or replace function private.policy_missing_details()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s jsonb;
begin
  select to_jsonb(k) into s from private.seller_settings k where k.id;
  return jsonb_build_object(
    'required', coalesce((select jsonb_agg(f order by i) from unnest(array['business_name', 'representative', 'business_number', 'address',
      'support_email', 'privacy_officer', 'privacy_email']) with ordinality u(f, i) where nullif(btrim(coalesce(s ->> f, '')), '') is null), '[]'::jsonb),
    'acceptable', coalesce((select jsonb_agg(f order by i) from unnest(array['support_phone', 'mail_order_number', 'business_name_en',
      'representative_en', 'address_en']) with ordinality u(f, i) where nullif(btrim(coalesce(s ->> f, '')), '') is null), '[]'::jsonb));
end $$;

create or replace function private.policy_release_row(r private.policy_releases)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when r.id is null then null else to_jsonb(r) - '{approved_by,closed_by}'::text[] || jsonb_build_object(
    'approved_name', (select p.display_name from public.profiles p where p.id = r.approved_by),
    'documents', (select jsonb_agg(e.item || jsonb_build_object('title', d.content ->> 'title', 'state', d.state, 'version', d.version,
        'changed', private.policy_sha256(d.content) <> e.item ->> 'sha256') order by e.i)
      from jsonb_array_elements(r.documents) with ordinality e(item, i) left join private.policy_documents d on d.id = (e.item ->> 'document')::uuid)) end
$$;

-- What the release screen needs: the approved set, the texts being written, the missing details and earlier releases.
create or replace function public.studio_policy_release()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  current private.policy_releases;
begin
  perform private.require_admin();
  perform private.policy_promote();
  select * into current from private.policy_releases where stage = 'approved';
  return jsonb_build_object(
    'approved', private.policy_release_row(current),
    'candidates', (select jsonb_agg(jsonb_build_object('slug', s.slug, 'locale', s.locale, 'document', d.id, 'state', d.state, 'revision', d.revision,
        'first', not exists (select 1 from private.policy_documents k where k.slug = s.slug and k.locale = s.locale and k.version is not null),
        'change_note', d.change_note, 'sha256', private.policy_sha256(d.content), 'content', d.content) order by s.n)
      from private.policy_slots() s left join private.policy_documents d on d.slug = s.slug and d.locale = s.locale and d.state in ('draft', 'review', 'scheduled')),
    'missing', private.policy_missing_details(),
    'today', private.seoul_day(now()),
    'history', coalesce((select jsonb_agg(private.policy_release_row(r) order by r.closed_at desc) from private.policy_releases r where r.stage = 'published'), '[]'::jsonb));
end $$;

-- Approve exactly these texts. p_documents: [{document, sha256}] as the operator read them; twelve, one per slot.
create or replace function public.studio_policy_release_approve(p_documents jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  chosen jsonb;
  created uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('policy-release', 0));
  if jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents) <> 12 then
    perform private.fail('CN_POLICY_RELEASE_INCOMPLETE');
  end if;
  perform 1 from private.policy_documents where state in ('draft', 'review') order by id for update;
  select jsonb_agg(jsonb_build_object('slug', s.slug, 'locale', s.locale, 'document', d.id, 'sha256', e.item ->> 'sha256') order by s.n) into chosen
    from private.policy_slots() s
    join private.policy_documents d on d.slug = s.slug and d.locale = s.locale and d.state in ('draft', 'review')
    join jsonb_array_elements(p_documents) e(item) on e.item ->> 'document' = d.id::text;
  -- Twelve different slots: the same text named twice must not hide a missing one.
  if chosen is null or jsonb_array_length(chosen) <> 12
     or (select count(distinct (e.item ->> 'slug', e.item ->> 'locale')) from jsonb_array_elements(chosen) e(item)) <> 12 then
    perform private.fail('CN_POLICY_RELEASE_INCOMPLETE');
  end if;
  if exists (select 1 from jsonb_array_elements(chosen) e(item) join private.policy_documents d on d.id = (e.item ->> 'document')::uuid
             where private.policy_sha256(d.content) is distinct from e.item ->> 'sha256') then
    perform private.fail('CN_POLICY_STALE');
  end if;
  if exists (select 1 from jsonb_array_elements(chosen) e(item) join private.policy_documents d on d.id = (e.item ->> 'document')::uuid
             where d.content::text ~* '확인 중|確認中|to be confirmed') then
    perform private.fail('CN_POLICY_UNSETTLED');
  end if;
  -- A first version has nothing to explain; later ones must say what changed.
  update private.policy_documents d set change_note = case d.locale when 'ko' then '첫 공개' when 'ja' then '初版' else 'First version' end
    where d.id in (select (e.item ->> 'document')::uuid from jsonb_array_elements(chosen) e(item)) and d.change_note is null
      and not exists (select 1 from private.policy_documents k where k.slug = d.slug and k.locale = d.locale and k.version is not null);
  if exists (select 1 from jsonb_array_elements(chosen) e(item) join private.policy_documents d on d.id = (e.item ->> 'document')::uuid where d.change_note is null) then
    perform private.fail('CN_POLICY_NOTE_REQUIRED');
  end if;
  update private.policy_releases set stage = 'withdrawn', closed_at = now(), closed_by = uid where stage = 'approved';
  insert into private.policy_releases (documents, approved_by) values (chosen, uid) returning id into created;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_release_approved', jsonb_build_object('release', created, 'documents', chosen));
  return created;
end $$;

create or replace function public.studio_policy_release_withdraw(p_release uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  perform pg_advisory_xact_lock(hashtextextended('policy-release', 0));
  update private.policy_releases set stage = 'withdrawn', closed_at = now(), closed_by = uid where id = p_release and stage = 'approved';
  if not found then
    perform private.fail('CN_POLICY_RELEASE_STATE');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_release_withdrawn', jsonb_build_object('release', p_release));
end $$;

create or replace function private.policy_release_details(p_accepted text[])
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  missing jsonb := private.policy_missing_details();
  acceptable text[] := array(select jsonb_array_elements_text(missing -> 'acceptable'));
begin
  if jsonb_array_length(missing -> 'required') > 0 then
    perform private.fail('CN_POLICY_RELEASE_SELLER');
  end if;
  if not acceptable <@ coalesce(p_accepted, '{}') then
    perform private.fail('CN_POLICY_RELEASE_ACCEPT');
  end if;
  return acceptable;
end $$;

-- All twelve now, with one effective day. One transaction: a refusal of any one leaves every page as it was.
create or replace function public.studio_policy_release_publish(p_release uuid, p_effective_on date, p_accepted text[], p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r private.policy_releases;
  accepted text[];
  entry record;
  answer jsonb;
  published jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('policy-release', 0));
  if p_confirmed is not true then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  select * into r from private.policy_releases where id = p_release and stage = 'approved' for update;
  if not found then
    perform private.fail('CN_POLICY_RELEASE_STATE');
  end if;
  if p_effective_on is null or p_effective_on < private.seoul_day(now()) then
    perform private.fail('CN_POLICY_EFFECTIVE_INVALID');
  end if;
  accepted := private.policy_release_details(p_accepted);
  -- In a fixed order, so two operators cannot lock each other out.
  perform 1 from private.policy_documents d where d.id in (select (e.item ->> 'document')::uuid from jsonb_array_elements(r.documents) e(item)) order by d.id for update;
  for entry in select e.item, d.id, d.revision, d.state, d.content from jsonb_array_elements(r.documents) with ordinality e(item, i)
    left join private.policy_documents d on d.id = (e.item ->> 'document')::uuid order by e.i
  loop
    if entry.id is null or entry.state not in ('draft', 'review') then
      perform private.fail('CN_POLICY_STATE');
    end if;
    if private.policy_sha256(entry.content) <> entry.item ->> 'sha256' then
      perform private.fail('CN_POLICY_RELEASE_CHANGED');
    end if;
    update private.policy_documents set effective_on = p_effective_on where id = entry.id;
    answer := public.studio_policy_publish(entry.id, entry.revision, null, true);
    published := published || jsonb_build_array(entry.item || jsonb_build_object('version', answer -> 'version'));
  end loop;
  if jsonb_array_length(published) <> 12 then
    perform private.fail('CN_POLICY_RELEASE_INCOMPLETE');
  end if;
  update private.policy_releases set stage = 'published', documents = published, effective_on = p_effective_on, accepted_missing = accepted,
    seller_revision = coalesce((select s.revision from private.seller_settings s where s.id), 0), closed_at = now(), closed_by = uid where id = r.id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_release_published',
    jsonb_build_object('release', r.id, 'effective_on', p_effective_on, 'accepted_missing', accepted, 'documents', published));
  return jsonb_build_object('release', r.id, 'effective_on', p_effective_on, 'documents', published);
end $$;

-- Back to the texts of an earlier release, today, as new versions. Texts that already apply are left alone.
create or replace function public.studio_policy_release_restore(p_release uuid, p_note text, p_accepted text[], p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r private.policy_releases;
  accepted text[];
  entry record;
  live private.policy_documents;
  document uuid;
  answer jsonb;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  day date := private.seoul_day(now());
  restored jsonb := '[]'::jsonb;
  copies integer := 0;
  created uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('policy-release', 0));
  if p_confirmed is not true then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  if note is null then
    perform private.fail('CN_POLICY_NOTE_REQUIRED');
  end if;
  select * into r from private.policy_releases where id = p_release and stage = 'published';
  if not found then
    perform private.fail('CN_POLICY_RELEASE_STATE');
  end if;
  accepted := private.policy_release_details(p_accepted);
  for entry in select e.item, d.id, d.slug, d.locale, d.content from jsonb_array_elements(r.documents) with ordinality e(item, i)
    join private.policy_documents d on d.id = (e.item ->> 'document')::uuid order by e.i
  loop
    live := private.policy_in_force(entry.slug, entry.locale, now());
    if live.content is not distinct from entry.content then
      restored := restored || jsonb_build_array(jsonb_build_object('slug', entry.slug, 'locale', entry.locale, 'document', live.id,
        'sha256', private.policy_sha256(live.content), 'version', live.version));
      continue;
    end if;
    -- Refused (CN_POLICY_OPEN) while a new version of this text is being written: archive that one first.
    document := public.studio_policy_start(entry.slug, entry.locale, entry.id, null);
    update private.policy_documents set change_note = note, effective_on = day where id = document;
    answer := public.studio_policy_publish(document, 1, null, true);
    restored := restored || jsonb_build_array(jsonb_build_object('slug', entry.slug, 'locale', entry.locale, 'document', document,
      'sha256', entry.item ->> 'sha256', 'version', answer -> 'version'));
    copies := copies + 1;
  end loop;
  if copies = 0 then
    perform private.fail('CN_POLICY_RELEASE_SAME');
  end if;
  insert into private.policy_releases (stage, documents, restored_from, effective_on, accepted_missing, seller_revision, approved_by, closed_at, closed_by)
    values ('published', restored, r.id, day, accepted, coalesce((select s.revision from private.seller_settings s where s.id), 0), uid, now(), uid) returning id into created;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_release_restored',
    jsonb_build_object('release', created, 'from', r.id, 'copies', copies, 'documents', restored));
  return jsonb_build_object('release', created, 'copies', copies, 'documents', restored);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_policy_release(), public.studio_policy_release_approve(jsonb), public.studio_policy_release_withdraw(uuid),
  public.studio_policy_release_publish(uuid, date, text[], boolean), public.studio_policy_release_restore(uuid, text, text[], boolean) from public, anon;
grant execute on function public.studio_policy_release(), public.studio_policy_release_approve(jsonb), public.studio_policy_release_withdraw(uuid),
  public.studio_policy_release_publish(uuid, date, text[], boolean), public.studio_policy_release_restore(uuid, text, text[], boolean) to authenticated;
