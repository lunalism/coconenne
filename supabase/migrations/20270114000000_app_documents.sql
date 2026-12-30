-- Migration 35: support page, privacy policy and terms of each app, written and published in Studio (P4.10-A.6).
--
-- * Apart from the site's own policies: own tables, own functions, own inserts. The twelve policies and their joint release
--   (migrations 22, 29) do not know these documents, and an app's text cannot print the seller's details.
-- * private.apps: one row per app with its facts (version, App Store address, contact ...). Visitors read nothing of an app
--   until it is shown. A change of a fact needs no new document version; every earlier state is kept in private.app_changes.
-- * private.app_documents: one row per version of one document in one language, with the states and rules of migration 22.
--   A published row never changes and no row is deleted.
-- * origin_url: a text that was already in force at another address before this site had it. It keeps the day it really applied
--   from, is listed in the history and can be read there, and is never shown as the text in force here.
-- * Several documents of one app can be published in one transaction, each in all three languages.
-- * Publishes nothing and shows nothing by itself.

create or replace function private.app_info_ok(i jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(i) = 'object'
    and (select array_agg(k order by k) from jsonb_object_keys(i) k) = array['app_id', 'build', 'bundle_id', 'email', 'icon', 'languages', 'min_os', 'name', 'platform', 'released_on', 'store_url', 'version']
    and private.policy_text_ok(i -> 'name', 60)
    and i ->> 'app_id' ~ '^([0-9]{6,12})?$' and i ->> 'bundle_id' ~ '^([A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+)?$' and length(i ->> 'bundle_id') <= 155
    and i ->> 'version' ~ '^[0-9]{1,4}(\.[0-9]{1,4}){0,2}$' and i ->> 'build' ~ '^[0-9.]{0,18}$'
    and i ->> 'released_on' ~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$'
    and i ->> 'platform' in ('iPhone', 'iPad', 'iPhone, iPad', 'Mac') and i ->> 'min_os' ~ '^[0-9]{1,2}(\.[0-9]{1,2}){0,2}$'
    and jsonb_typeof(i -> 'languages') = 'array' and jsonb_array_length(i -> 'languages') between 1 and 3 and i -> 'languages' <@ '["ko", "en", "ja"]'
    and i ->> 'icon' ~ '^(/[a-z0-9][a-z0-9/_.-]{0,150})?$' and i ->> 'icon' !~ '\.\.'
    and i ->> 'store_url' ~ '^(https://apps\.apple\.com/[A-Za-z0-9/._-]{1,150})?$'
    and length(i ->> 'email') <= 254 and i ->> 'email' ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$', false)
$$;

-- A document's text: the rules of the policies, with the app's facts as the only inserts and no block of seller details.
create or replace function private.app_content_ok(c jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(private.policy_content_ok(regexp_replace(c::text, '\{\{app\.(name|version|min_os|platform|email)\}\}', 'app', 'g')::jsonb)
    and regexp_replace(c::text, '\{\{app\.(name|version|min_os|platform|email)\}\}', 'app', 'g') !~ '\{\{'
    and not exists (select 1 from jsonb_array_elements(c -> 'clauses') e(clause), jsonb_array_elements(e.clause -> 'body') b(item)
      where jsonb_typeof(b.item) = 'object' and b.item ? 'seller'), false)
$$;

create table private.apps (
  slug text primary key check (slug ~ '^[a-z][a-z0-9-]{0,39}$'),
  info jsonb not null check (private.app_info_ok(info)),
  shown boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table private.app_changes (
  id bigint generated always as identity primary key,
  app text not null references private.apps (slug),
  revision integer not null,
  before jsonb,
  after jsonb not null,
  changed_at timestamptz not null default now(),
  changed_by uuid
);
create trigger app_changes_immutable before update or delete on private.app_changes for each row execute function private.forbid_change();

create table private.app_documents (
  id uuid primary key default gen_random_uuid(),
  app text not null references private.apps (slug),
  kind text not null check (kind in ('support', 'privacy', 'terms')),
  locale text not null check (locale in ('ko', 'en', 'ja')),
  version integer check (version > 0),
  state text not null default 'draft' check (state in ('draft', 'review', 'scheduled', 'published', 'archived')),
  content jsonb not null check (private.app_content_ok(content)),
  change_note text check (change_note is null or private.policy_text_ok(to_jsonb(change_note), 300)),
  notice text not null default 'none' check (notice in ('none', 'advance', 'reconsent')),
  effective_on date,
  publish_at timestamptz,
  published_at timestamptz,
  origin_url text check (origin_url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9._~/-]*)?$' and length(origin_url) <= 300),
  based_on uuid references private.app_documents (id),
  -- For a translation: the Korean version its text was last checked against.
  source_id uuid references private.app_documents (id),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  published_by uuid,
  unique (app, kind, locale, version),
  check ((state in ('scheduled', 'published')) = (version is not null and publish_at is not null and effective_on is not null and change_note is not null)),
  check ((state = 'published') = (published_at is not null)),
  check (origin_url is null or (state = 'published' and version = 1))
);
create unique index app_documents_one_open on private.app_documents (app, kind, locale) where state in ('draft', 'review', 'scheduled');
revoke all on private.apps, private.app_changes, private.app_documents from public, anon, authenticated, service_role;

create or replace function private.app_documents_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.state in ('published', 'archived')
     or (old.state = 'scheduled' and old.publish_at <= now()
       and (new.state <> 'published' or to_jsonb(new) - '{state,published_at}'::text[] <> to_jsonb(old) - '{state,published_at}'::text[]))
     or new.id <> old.id or new.app <> old.app or new.kind <> old.kind or new.locale <> old.locale or new.created_at <> old.created_at then
    raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger app_documents_guard before update or delete on private.app_documents for each row execute function private.app_documents_guard();
create or replace function private.apps_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.slug <> old.slug then
    raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger apps_guard before update or delete on private.apps for each row execute function private.apps_guard();

-- The version in force here: published, its day has come, and written for this site.
create or replace function private.app_in_force(p_app text, p_kind text, p_locale text, p_at timestamptz)
returns private.app_documents language sql stable security definer set search_path = '' as $$
  select d.* from private.app_documents d
  where d.app = p_app and d.kind = p_kind and d.locale = p_locale and d.state in ('scheduled', 'published') and d.origin_url is null
    and d.publish_at <= p_at and d.effective_on <= private.seoul_day(p_at)
  order by d.version desc limit 1
$$;

create or replace function private.app_public(d private.app_documents)
returns jsonb language sql stable set search_path = '' as $$
  select case when d.id is null then null else jsonb_build_object('version', d.version, 'effective_on', d.effective_on, 'published_at', d.publish_at,
    'change_note', d.change_note, 'origin_url', d.origin_url, 'content', d.content) end
$$;

-- One document for visitors, with the app's facts. Null while the app is not shown.
create or replace function public.app_page(p_app text, p_kind text, p_locale text, p_version integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a private.apps;
  current private.app_documents;
  upcoming private.app_documents;
  chosen private.app_documents;
begin
  select * into a from private.apps where slug = p_app and shown;
  if not found then
    return null;
  end if;
  current := private.app_in_force(p_app, p_kind, p_locale, now());
  select * into upcoming from private.app_documents d where d.app = p_app and d.kind = p_kind and d.locale = p_locale and d.state in ('scheduled', 'published')
    and d.origin_url is null and d.publish_at <= now() and d.version > coalesce(current.version, 0) order by d.version limit 1;
  if p_version is not null then
    select * into chosen from private.app_documents d where d.app = p_app and d.kind = p_kind and d.locale = p_locale and d.version = p_version
      and d.state in ('scheduled', 'published') and d.publish_at <= now();
  end if;
  return jsonb_build_object('info', a.info, 'current', private.app_public(current), 'upcoming', private.app_public(upcoming), 'chosen', private.app_public(chosen),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', d.version, 'effective_on', d.effective_on, 'change_note', d.change_note, 'origin_url', d.origin_url) order by d.version desc)
      from private.app_documents d where d.app = p_app and d.kind = p_kind and d.locale = p_locale and d.state in ('scheduled', 'published') and d.publish_at <= now()), '[]'::jsonb));
end $$;

-- Which documents of shown apps can be read, with the app's facts, for links, the product page and the sitemap.
create or replace function public.app_index()
returns table (app text, kind text, locale text, title text, info jsonb) language sql stable security definer set search_path = '' as $$
  select distinct on (d.app, d.kind, d.locale) d.app, d.kind, d.locale, d.content ->> 'title', a.info
  from private.app_documents d join private.apps a on a.slug = d.app and a.shown
  where d.state in ('scheduled', 'published') and d.origin_url is null and d.publish_at <= now()
  order by d.app, d.kind, d.locale, d.version desc
$$;

-- As migration 24, with the documents of apps: times only.
create or replace function public.content_schedule()
returns jsonb language sql stable security definer set search_path = '' as $$
  with due(at) as (
    select v.publish_at from private.content_versions v where v.state in ('scheduled', 'published')
    union all select d.publish_at from private.policy_documents d where d.state in ('scheduled', 'published')
    union all select d.effective_on::timestamp at time zone 'Asia/Seoul' from private.policy_documents d where d.state in ('scheduled', 'published')
    union all select d.publish_at from private.app_documents d where d.state in ('scheduled', 'published')
    union all select d.effective_on::timestamp at time zone 'Asia/Seoul' from private.app_documents d where d.state in ('scheduled', 'published'))
  select jsonb_build_object('last', max(at) filter (where at <= now()), 'next', min(at) filter (where at > now())) from due
$$;

-- ---------------------------------------------------------------------------
-- Studio
-- ---------------------------------------------------------------------------

create or replace function private.app_promote()
returns void language sql volatile security definer set search_path = '' as $$
  update private.app_documents set state = 'published', published_at = publish_at where state = 'scheduled' and publish_at <= now()
$$;

create or replace function private.app_document_row(d private.app_documents)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(d) - '{content,created_by,updated_by,published_by}'::text[] || jsonb_build_object('title', d.content ->> 'title',
    'clauses', jsonb_array_length(d.content -> 'clauses'), 'sha256', private.policy_sha256(d.content),
    'created_name', (select p.display_name from public.profiles p where p.id = d.created_by),
    'updated_name', (select p.display_name from public.profiles p where p.id = d.updated_by),
    'in_force', d.id is not distinct from (private.app_in_force(d.app, d.kind, d.locale, now())).id)
$$;

create or replace function public.studio_apps()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.app_promote();
  return coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'info', a.info, 'shown', a.shown, 'revision', a.revision, 'updated_at', a.updated_at,
      'documents', coalesce((select jsonb_agg(private.app_document_row(d) order by d.kind, d.locale, d.created_at desc) from private.app_documents d where d.app = a.slug), '[]'::jsonb),
      'changes', coalesce((select jsonb_agg(jsonb_build_object('revision', c.revision, 'before', c.before, 'after', c.after, 'changed_at', c.changed_at,
          'name', (select p.display_name from public.profiles p where p.id = c.changed_by)) order by c.id desc)
        from (select * from private.app_changes x where x.app = a.slug order by x.id desc limit 50) c), '[]'::jsonb)) order by a.created_at, a.slug)
    from private.apps a), '[]'::jsonb);
end $$;

create or replace function public.studio_app_document(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  d private.app_documents;
begin
  perform private.require_admin();
  perform private.app_promote();
  select * into d from private.app_documents where id = p_id;
  if not found then
    perform private.fail('CN_POLICY_NOT_FOUND');
  end if;
  return private.app_document_row(d) || jsonb_build_object('content', d.content, 'info', (select a.info from private.apps a where a.slug = d.app));
end $$;

-- A new app (p_revision 0) or a change of its facts. A new app starts hidden.
create or replace function public.studio_app_save(p_slug text, p_revision integer, p_info jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  a private.apps;
begin
  if p_slug is null or p_slug !~ '^[a-z][a-z0-9-]{0,39}$' or not private.app_info_ok(p_info) then
    perform private.fail('CN_APP_INVALID');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('app:' || p_slug, 0));
  select * into a from private.apps where slug = p_slug for update;
  if coalesce(a.revision, 0) is distinct from p_revision then
    perform private.fail('CN_APP_STALE');
  end if;
  if a.slug is null then
    insert into private.apps (slug, info, updated_by) values (p_slug, p_info, uid);
  elsif a.info = p_info then
    return a.revision;
  else
    update private.apps set info = p_info, revision = revision + 1, updated_at = now(), updated_by = uid where slug = p_slug;
  end if;
  insert into private.app_changes (app, revision, before, after, changed_by) values (p_slug, p_revision + 1, a.info, p_info, uid);
  insert into public.audit_events (actor, kind, detail) values (uid, 'app_saved', jsonb_build_object('app', p_slug, 'revision', p_revision + 1));
  return p_revision + 1;
end $$;

-- Whether visitors can open the app's documents. Showing needs all three documents in force in all three languages, so that no link is empty.
create or replace function public.studio_app_show(p_slug text, p_shown boolean, p_confirmed boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_confirmed is not true or p_shown is null then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  if p_shown and exists (select 1 from unnest(array['support', 'privacy', 'terms']) k(kind) cross join unnest(array['ko', 'en', 'ja']) l(locale)
      where (private.app_in_force(p_slug, k.kind, l.locale, now())).id is null) then
    perform private.fail('CN_APP_INCOMPLETE');
  end if;
  update private.apps set shown = p_shown, updated_at = now(), updated_by = uid where slug = p_slug;
  if not found then
    perform private.fail('CN_APP_NOT_FOUND');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, case when p_shown then 'app_shown' else 'app_hidden' end, jsonb_build_object('app', p_slug));
  return p_shown;
end $$;

create or replace function public.studio_app_document_start(p_app text, p_kind text, p_locale text, p_from uuid, p_content jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  origin private.app_documents;
  created uuid;
begin
  perform private.app_promote();
  if p_from is not null then
    select * into origin from private.app_documents where id = p_from and app = p_app and kind = p_kind and locale = p_locale;
    if not found then
      perform private.fail('CN_POLICY_NOT_FOUND');
    end if;
    p_content := origin.content;
  end if;
  if not exists (select 1 from private.apps where slug = p_app) then
    perform private.fail('CN_APP_NOT_FOUND');
  end if;
  if p_kind is null or p_kind not in ('support', 'privacy', 'terms') or p_locale is null or p_locale not in ('ko', 'en', 'ja') or not private.app_content_ok(p_content) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  insert into private.app_documents (app, kind, locale, content, based_on, source_id, created_by, updated_by)
    values (p_app, p_kind, p_locale, p_content, p_from, origin.source_id, uid, uid) on conflict do nothing returning id into created;
  if created is null then
    perform private.fail('CN_POLICY_OPEN');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'app_document_started', jsonb_build_object('app', p_app, 'document_kind', p_kind, 'locale', p_locale, 'document', created, 'from', p_from));
  return created;
end $$;

-- The text that applied at another address before: version 1, with its real day. Only while nothing else was published here.
create or replace function public.studio_app_document_origin(p_app text, p_kind text, p_locale text, p_content jsonb, p_effective_on date, p_origin_url text, p_change_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  created uuid;
begin
  if not exists (select 1 from private.apps where slug = p_app) then
    perform private.fail('CN_APP_NOT_FOUND');
  end if;
  if p_kind is null or p_kind not in ('support', 'privacy', 'terms') or p_locale is null or p_locale not in ('ko', 'en', 'ja') or not private.app_content_ok(p_content)
     or p_origin_url is null or p_origin_url !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9._~/-]*)?$' or p_change_note is null or not private.policy_text_ok(to_jsonb(p_change_note), 300)
     or p_effective_on is null or p_effective_on > private.seoul_day(now()) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('app:' || p_app || ':' || p_kind || ':' || p_locale, 0));
  if exists (select 1 from private.app_documents where app = p_app and kind = p_kind and locale = p_locale and version is not null) then
    perform private.fail('CN_APP_ORIGIN_LATE');
  end if;
  insert into private.app_documents (app, kind, locale, version, state, content, change_note, effective_on, publish_at, published_at, origin_url, created_by, updated_by, published_by)
    values (p_app, p_kind, p_locale, 1, 'published', p_content, p_change_note, p_effective_on, now(), now(), p_origin_url, uid, uid, uid) returning id into created;
  insert into public.audit_events (actor, kind, detail) values (uid, 'app_document_origin', jsonb_build_object('app', p_app, 'document_kind', p_kind, 'locale', p_locale, 'document', created, 'effective_on', p_effective_on, 'origin', p_origin_url));
  return created;
end $$;

create or replace function private.app_open_row(p_id uuid, p_revision integer, p_states text[])
returns private.app_documents language plpgsql security definer set search_path = '' as $$
declare
  d private.app_documents;
begin
  perform private.app_promote();
  select * into d from private.app_documents where id = p_id for update;
  if not found then
    perform private.fail('CN_POLICY_NOT_FOUND');
  end if;
  if not d.state = any (p_states) then
    perform private.fail('CN_POLICY_STATE');
  end if;
  if p_revision is distinct from d.revision then
    perform private.fail('CN_POLICY_STALE');
  end if;
  return d;
end $$;

create or replace function public.studio_app_document_save(p_id uuid, p_revision integer, p_content jsonb, p_change_note text, p_notice text, p_effective_on date, p_source uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.app_documents := private.app_open_row(p_id, p_revision, array['draft', 'review']);
  note text := nullif(btrim(coalesce(p_change_note, '')), '');
begin
  if not private.app_content_ok(p_content) or p_notice is null or p_notice not in ('none', 'advance', 'reconsent')
     or (note is not null and not private.policy_text_ok(to_jsonb(note), 300))
     or (p_source is not null and not exists (select 1 from private.app_documents k where k.id = p_source and k.app = d.app and k.kind = d.kind and k.locale = 'ko' and d.locale <> 'ko')) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  update private.app_documents set content = p_content, change_note = note, notice = p_notice, effective_on = p_effective_on, source_id = p_source,
    revision = revision + 1, updated_at = now(), updated_by = uid where id = d.id returning * into d;
  return jsonb_build_object('revision', d.revision, 'updated_at', d.updated_at);
end $$;

create or replace function public.studio_app_document_move(p_id uuid, p_revision integer, p_to text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.app_documents := private.app_open_row(p_id, p_revision, array['draft', 'review', 'scheduled']);
begin
  if p_to is null or p_to not in ('review', 'draft', 'archived') or p_to = d.state or (p_to = 'review' and d.state <> 'draft') then
    perform private.fail('CN_POLICY_STATE');
  end if;
  update private.app_documents set state = p_to, version = null, publish_at = null, published_by = null,
    revision = revision + 1, updated_at = now(), updated_by = uid where id = d.id;
  insert into public.audit_events (actor, kind, detail) values (uid, case when d.state = 'scheduled' then 'app_document_schedule_cancelled' else 'app_document_moved' end,
    jsonb_build_object('app', d.app, 'document_kind', d.kind, 'locale', d.locale, 'document', d.id, 'from', d.state, 'to', p_to));
  return p_to;
end $$;

create or replace function public.studio_app_document_publish(p_id uuid, p_revision integer, p_publish_at timestamptz, p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.app_documents := private.app_open_row(p_id, p_revision, array['draft', 'review']);
  at_time timestamptz := coalesce(p_publish_at, now());
  last_version integer;
  last_effective date;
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
  perform pg_advisory_xact_lock(hashtextextended('app:' || d.app || ':' || d.kind || ':' || d.locale, 0));
  select max(version), max(effective_on) into last_version, last_effective from private.app_documents
    where app = d.app and kind = d.kind and locale = d.locale and version is not null;
  if d.effective_on is null or d.effective_on < private.seoul_day(at_time) or d.effective_on < last_effective
     or (last_version is not null and d.effective_on < private.seoul_day(at_time) + case d.notice when 'advance' then 7 when 'reconsent' then 30 else 0 end) then
    perform private.fail('CN_POLICY_EFFECTIVE_INVALID');
  end if;
  update private.app_documents set state = case when p_publish_at is null then 'published' else 'scheduled' end,
    version = coalesce(last_version, 0) + 1, publish_at = at_time, published_at = case when p_publish_at is null then at_time end, published_by = uid,
    revision = revision + 1, updated_at = now(), updated_by = uid where id = d.id returning * into d;
  insert into public.audit_events (actor, kind, detail) values (uid, case when p_publish_at is null then 'app_document_published' else 'app_document_scheduled' end,
    jsonb_build_object('app', d.app, 'document_kind', d.kind, 'locale', d.locale, 'document', d.id, 'version', d.version, 'effective_on', d.effective_on, 'publish_at', d.publish_at));
  return jsonb_build_object('state', d.state, 'version', d.version, 'publish_at', d.publish_at, 'effective_on', d.effective_on);
end $$;

-- One, two or three documents of one app, each in all three languages, now or at one time, or none of them.
-- p_documents: [{document, sha256}] as the operator read them; a text changed since then stops everything.
create or replace function public.studio_app_publish_together(p_app text, p_documents jsonb, p_effective_on date, p_publish_at timestamptz, p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  entry record;
  answer jsonb;
  published jsonb := '[]'::jsonb;
begin
  if p_confirmed is not true then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  if jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents) not in (3, 6, 9) then
    perform private.fail('CN_APP_SET_INCOMPLETE');
  end if;
  perform private.app_promote();
  perform 1 from private.app_documents where app = p_app and state in ('draft', 'review') order by id for update;
  if (select count(distinct (d.kind, d.locale)) from jsonb_array_elements(p_documents) e(item) join private.app_documents d on d.id::text = e.item ->> 'document'
        and d.app = p_app and d.state in ('draft', 'review')) <> jsonb_array_length(p_documents)
     or exists (select 1 from jsonb_array_elements(p_documents) e(item) join private.app_documents d on d.id::text = e.item ->> 'document' group by d.kind having count(*) <> 3) then
    perform private.fail('CN_APP_SET_INCOMPLETE');
  end if;
  for entry in select d.*, e.item ->> 'sha256' as seen from jsonb_array_elements(p_documents) e(item) join private.app_documents d on d.id::text = e.item ->> 'document'
    order by d.kind, d.locale
  loop
    if private.policy_sha256(entry.content) is distinct from entry.seen then
      perform private.fail('CN_POLICY_STALE');
    end if;
    update private.app_documents set effective_on = p_effective_on where id = entry.id;
    answer := public.studio_app_document_publish(entry.id, entry.revision, p_publish_at, true);
    published := published || jsonb_build_array(jsonb_build_object('kind', entry.kind, 'locale', entry.locale, 'document', entry.id, 'version', answer -> 'version'));
  end loop;
  insert into public.audit_events (actor, kind, detail) values (uid, 'app_documents_together', jsonb_build_object('app', p_app, 'effective_on', p_effective_on, 'publish_at', p_publish_at, 'documents', published));
  return published;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.app_page(text, text, text, integer), public.app_index(), public.content_schedule(), public.studio_apps(), public.studio_app_document(uuid),
  public.studio_app_save(text, integer, jsonb), public.studio_app_show(text, boolean, boolean), public.studio_app_document_start(text, text, text, uuid, jsonb),
  public.studio_app_document_origin(text, text, text, jsonb, date, text, text), public.studio_app_document_save(uuid, integer, jsonb, text, text, date, uuid),
  public.studio_app_document_move(uuid, integer, text), public.studio_app_document_publish(uuid, integer, timestamptz, boolean),
  public.studio_app_publish_together(text, jsonb, date, timestamptz, boolean) from public, anon, authenticated, service_role;
grant execute on function public.app_page(text, text, text, integer), public.app_index(), public.content_schedule() to anon, authenticated;
grant execute on function public.studio_apps(), public.studio_app_document(uuid), public.studio_app_save(text, integer, jsonb), public.studio_app_show(text, boolean, boolean),
  public.studio_app_document_start(text, text, text, uuid, jsonb), public.studio_app_document_origin(text, text, text, jsonb, date, text, text),
  public.studio_app_document_save(uuid, integer, jsonb, text, text, date, uuid), public.studio_app_document_move(uuid, integer, text),
  public.studio_app_document_publish(uuid, integer, timestamptz, boolean), public.studio_app_publish_together(text, jsonb, date, timestamptz, boolean) to authenticated;
