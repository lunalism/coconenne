-- Migration 25: texts, projects and pictures managed in Studio.
--
-- Needs migrations 1–6 and 22. Publishes nothing: until something is published in Studio, the site shows the texts it was
-- built with (lib/content/defaults.ts), so applying this changes no page.
--
-- * private.content_items: one row per thing that has texts (the home page, a project, a product, a diary edition, a colour).
--   `shown`, its place in a list and where it is listed. Not versioned; every change is in the audit log.
-- * private.content_versions: its texts, all languages together. draft → scheduled → published, or draft → discarded.
--   At most one unfinished version per item. A published version never changes: going back is a new version. No row is deleted.
-- * No job runs a scheduled publication: from publish_at on it counts as published in every query, by the database clock.
-- * An entry whose place was never set (sort null) keeps the place the site was built with.
-- * public.content_public() is all a visitor can read: the latest published version of what is shown. A draft, an earlier
--   version, a planned one and the name of a project that is not shown are never in its answer.
-- * private.media_files: pictures and videos in the private bucket content-media. One can be read by a visitor only while a
--   published text uses it (public.media_public). Files are never overwritten or deleted here; an unused one can be put away.

create or replace function private.content_kinds()
returns text[] language sql immutable set search_path = '' as $$ select array['home', 'site', 'project', 'product', 'series', 'edition', 'colour'] $$;

-- Addresses are https or a path of this site; nothing that a browser would run.
create or replace function private.content_url_ok(p_url text)
returns boolean language sql immutable set search_path = '' as $$
  select p_url = '' or (char_length(p_url) <= 500 and p_url ~ '^(/([A-Za-z0-9][A-Za-z0-9._~/-]*)?(#[A-Za-z0-9_-]+)?|https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9._~/?&=%#+@:,;!*()$''-]*)?|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+)$')
$$;

-- One value: text, a list of texts, a number or yes/no. Printed as text everywhere, never as HTML.
create or replace function private.content_value_ok(p_key text, v jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  t text := jsonb_typeof(v);
begin
  if p_key !~ '^[a-z][a-z0-9_]{0,39}$' then
    return false;
  elsif t in ('boolean', 'number', 'null') then
    return true;
  elsif t = 'string' then
    return char_length(v #>> '{}') <= 6000 and v #>> '{}' !~ '[\x01-\x09\x0b-\x1f\x7f\u200e\u200f\u2028-\u202e\u2060-\u2064\ufeff]'
      and (p_key !~ '_url$' or private.content_url_ok(v #>> '{}')) and (p_key !~ '_media$' or v #>> '{}' ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$');
  elsif t = 'array' then
    return jsonb_array_length(v) <= 60 and not exists (select 1 from jsonb_array_elements(v) e(item)
      where jsonb_typeof(e.item) <> 'string' or jsonb_typeof(e.item) = 'string' and not private.content_value_ok(p_key, e.item));
  end if;
  return false;
end $$;

-- {shared: {...}, ko: {...}, en: {...}, ja: {...}, checked: {en: "...", ja: "..."}}. checked: which Korean text a translation was last compared with.
create or replace function private.content_ok(c jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(c) is distinct from 'object' or octet_length(c::text) > 200000 or not c ?& array['shared', 'ko'] then false
    else not exists (select 1 from jsonb_each(c) part(name, body) where part.name not in ('shared', 'ko', 'en', 'ja', 'checked') or jsonb_typeof(part.body) <> 'object')
      and not exists (select 1 from jsonb_each(c) part(name, body)
        cross join lateral jsonb_each(case when jsonb_typeof(part.body) = 'object' then part.body else '{}'::jsonb end) f(key, value) where not private.content_value_ok(f.key, f.value)) end
$$;

create table private.content_items (
  kind text not null check (kind = any (private.content_kinds())),
  key text not null check (key ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),
  -- Part of the site itself: its name is public anyway, so visitors may be told that it is hidden.
  builtin boolean not null default false,
  shown text not null default 'shown' check (shown in ('shown', 'hidden', 'archived')),
  sort integer,
  on_home boolean not null default false,
  on_list boolean not null default true,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (kind, key)
);

create table private.content_versions (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  key text not null,
  version integer check (version > 0),
  state text not null default 'draft' check (state in ('draft', 'scheduled', 'published', 'discarded')),
  content jsonb not null check (private.content_ok(content)),
  note text check (note is null or char_length(note) between 1 and 300),
  publish_at timestamptz,
  based_on uuid references private.content_versions (id),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  published_by uuid,
  foreign key (kind, key) references private.content_items (kind, key),
  unique (kind, key, version),
  check ((state in ('scheduled', 'published')) = (version is not null and publish_at is not null))
);
create unique index content_versions_one_open on private.content_versions (kind, key) where state in ('draft', 'scheduled');
create index content_versions_visible on private.content_versions (kind, key, version desc) where state in ('scheduled', 'published');

create table private.media_files (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('image', 'video')),
  name text not null check (char_length(name) between 1 and 120 and name !~ '[\x01-\x1f\x7f/\\]'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'video/mp4')),
  bytes integer not null check (bytes between 1 and 20971520),
  width integer not null check (width between 1 and 12000),
  height integer not null check (height between 1 and 12000),
  -- {"original": path, "640": path, ...}: objects in the bucket content-media, each under this file's own id.
  paths jsonb not null check (jsonb_typeof(paths) = 'object' and paths ? 'original'),
  alt jsonb not null default '{}'::jsonb check (jsonb_typeof(alt) = 'object'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table private.content_items enable row level security;
alter table private.content_versions enable row level security;
alter table private.media_files enable row level security;
revoke all on private.content_items, private.content_versions, private.media_files from public, anon, authenticated, service_role;

create or replace function private.content_versions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.state in ('published', 'discarded') or new.id <> old.id or new.kind <> old.kind or new.key <> old.key or new.created_at <> old.created_at
     or (old.state = 'scheduled' and old.publish_at <= now() and (new.state <> 'published' or to_jsonb(new) - 'state' <> to_jsonb(old) - 'state')) then
    raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger content_versions_guard before update or delete on private.content_versions for each row execute function private.content_versions_guard();
create trigger content_items_keep before delete on private.content_items for each row execute function private.forbid_change();
create trigger media_files_keep before delete on private.media_files for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- Visitors
-- ---------------------------------------------------------------------------

create or replace function private.content_current(p_kind text, p_key text)
returns private.content_versions language sql stable security definer set search_path = '' as $$
  select v.* from private.content_versions v where v.kind = p_kind and v.key = p_key and v.state in ('scheduled', 'published') and v.publish_at <= now()
  order by v.version desc limit 1
$$;

create or replace function public.content_public(p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when i.shown = 'shown' then jsonb_build_object('key', i.key, 'shown', true, 'version', v.version, 'published_at', v.publish_at,
      'content', v.content - 'checked', 'sort', i.sort, 'on_home', i.on_home, 'on_list', i.on_list) else jsonb_build_object('key', i.key, 'shown', false) end order by i.sort nulls last, i.key), '[]'::jsonb)
  from private.content_items i left join lateral private.content_current(i.kind, i.key) v on true
  where i.kind = p_kind and case when i.shown = 'shown' then i.builtin or v.id is not null else i.builtin end
$$;

-- When something planned was last due and when the next is: times only, for lib/cache/due.ts. Policies count too.
create or replace function public.content_schedule()
returns jsonb language sql stable security definer set search_path = '' as $$
  with due(at) as (
    select v.publish_at from private.content_versions v where v.state in ('scheduled', 'published')
    union all select d.publish_at from private.policy_documents d where d.state in ('scheduled', 'published')
    union all select d.effective_on::timestamp at time zone 'Asia/Seoul' from private.policy_documents d where d.state in ('scheduled', 'published'))
  select jsonb_build_object('last', max(at) filter (where at <= now()), 'next', min(at) filter (where at > now())) from due
$$;

create or replace function private.media_used(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.shown = 'shown' and v.id is not null and v.content::text like '%' || p_id::text || '%')
$$;

create or replace function private.media_row(m private.media_files)
returns jsonb language sql stable set search_path = '' as $$
  select case when m.id is not null then to_jsonb(m) - '{created_by}'::text[] end
$$;

-- For the server that sends the file (never the path to a browser): only while a published text uses it.
create or replace function public.media_public(p_ids text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'alt', m.alt,
    'sizes', (select coalesce(jsonb_agg(k::integer order by k::integer), '[]'::jsonb) from jsonb_object_keys(m.paths) k where k <> 'original'))), '[]'::jsonb)
  from private.media_files m where m.id::text = any (string_to_array(left(p_ids, 4000), ',')) and private.media_used(m.id)
$$;
create or replace function public.media_object(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mime', m.mime, 'paths', m.paths, 'public', private.media_used(m.id)) from private.media_files m where m.id = p_id
$$;

-- ---------------------------------------------------------------------------
-- Studio
-- ---------------------------------------------------------------------------

create or replace function private.content_promote()
returns void language sql volatile security definer set search_path = '' as $$
  update private.content_versions set state = 'published' where state = 'scheduled' and publish_at <= now()
$$;

create or replace function private.content_version_row(v private.content_versions)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when v.id is not null then to_jsonb(v) - '{content,created_by,updated_by,published_by}'::text[]
    || jsonb_build_object('updated_name', (select p.display_name from public.profiles p where p.id = v.updated_by)) end
$$;

-- Everything of a kind, with the texts that count now and the unfinished ones.
create or replace function public.studio_content(p_kind text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.content_promote();
  return coalesce((select jsonb_agg(to_jsonb(i) - 'updated_by' || jsonb_build_object('current', private.content_version_row(c), 'content', c.content,
      'open', private.content_version_row(o), 'open_content', o.content) order by i.sort nulls last, i.key)
    from private.content_items i left join lateral private.content_current(i.kind, i.key) c on true
      left join private.content_versions o on o.kind = i.kind and o.key = i.key and o.state in ('draft', 'scheduled') where i.kind = p_kind), '[]'::jsonb);
end $$;

create or replace function public.studio_content_history(p_kind text, p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(private.content_version_row(v) || jsonb_build_object('content', v.content) order by v.created_at desc)
    from (select * from private.content_versions where kind = p_kind and key = p_key order by created_at desc limit 60) v), '[]'::jsonb);
end $$;

create or replace function private.content_item(p_kind text, p_key text, p_builtin boolean, p_uid uuid)
returns private.content_items language plpgsql security definer set search_path = '' as $$
declare
  i private.content_items;
begin
  if p_kind is null or p_key is null or not p_kind = any (private.content_kinds()) or p_key !~ '^[a-z0-9][a-z0-9_-]{0,79}$' then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  insert into private.content_items (kind, key, builtin, updated_by) values (p_kind, p_key, coalesce(p_builtin, false), p_uid) on conflict do nothing;
  select * into i from private.content_items where kind = p_kind and key = p_key for update;
  return i;
end $$;

-- Media named in a text must exist; a value that names another file is refused rather than shown as a gap.
create or replace function private.content_check(c jsonb)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.content_ok(c) then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  if exists (
    select 1 from jsonb_each(c) part(name, body) cross join lateral jsonb_each(part.body) f(key, value)
      cross join lateral jsonb_array_elements_text(case when jsonb_typeof(f.value) = 'array' then f.value else jsonb_build_array(f.value) end) m(id)
    where f.key ~ '_media$' and m.id <> '' and not exists (select 1 from private.media_files x where x.id::text = m.id and not x.archived)) then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
end $$;

-- A new draft. p_from: an earlier version of the same item (going back); otherwise the given texts.
create or replace function public.studio_content_start(p_kind text, p_key text, p_builtin boolean, p_content jsonb, p_from uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  i private.content_items;
  v private.content_versions;
begin
  perform private.content_promote();
  i := private.content_item(p_kind, p_key, p_builtin, uid);
  if p_from is not null then
    select content into p_content from private.content_versions where id = p_from and kind = p_kind and key = p_key;
  end if;
  perform private.content_check(p_content);
  insert into private.content_versions (kind, key, content, based_on, created_by, updated_by)
    values (p_kind, p_key, p_content, coalesce(p_from, (private.content_current(p_kind, p_key)).id), uid, uid) on conflict do nothing returning * into v;
  if v.id is null then
    perform private.fail('CN_CONTENT_OPEN');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'content_started', jsonb_build_object('kind', p_kind, 'key', p_key, 'id', v.id, 'from', p_from));
  return private.content_version_row(v);
end $$;

create or replace function private.content_open(p_id uuid, p_revision integer, p_states text[])
returns private.content_versions language plpgsql security definer set search_path = '' as $$
declare
  v private.content_versions;
begin
  perform private.content_promote();
  select * into v from private.content_versions where id = p_id for update;
  if not found then
    perform private.fail('CN_CONTENT_NOT_FOUND');
  elsif not v.state = any (p_states) then
    perform private.fail('CN_CONTENT_STATE');
  elsif p_revision is distinct from v.revision then
    perform private.fail('CN_CONTENT_STALE');
  end if;
  return v;
end $$;

create or replace function public.studio_content_save(p_id uuid, p_revision integer, p_content jsonb, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v private.content_versions := private.content_open(p_id, p_revision, array['draft']);
begin
  perform private.content_check(p_content);
  update private.content_versions set content = p_content, note = nullif(btrim(left(coalesce(p_note, ''), 300)), ''), revision = revision + 1, updated_at = now(), updated_by = uid
    where id = v.id returning * into v;
  return private.content_version_row(v);
end $$;

-- draft: takes a planned publication back. discarded: puts an unfinished version away.
create or replace function public.studio_content_move(p_id uuid, p_revision integer, p_to text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v private.content_versions := private.content_open(p_id, p_revision, array['draft', 'scheduled']);
  was text := v.state;
begin
  if p_to is null or p_to not in ('draft', 'discarded') or p_to = was then
    perform private.fail('CN_CONTENT_STATE');
  end if;
  update private.content_versions set state = p_to, version = null, publish_at = null, published_by = null, revision = revision + 1, updated_at = now(), updated_by = uid
    where id = v.id returning * into v;
  insert into public.audit_events (actor, kind, detail) values (uid, case when was = 'scheduled' then 'content_schedule_cancelled' else 'content_discarded' end,
    jsonb_build_object('kind', v.kind, 'key', v.key, 'id', v.id, 'to', p_to));
  return private.content_version_row(v);
end $$;

create or replace function private.content_publish(v private.content_versions, p_at timestamptz, p_uid uuid)
returns private.content_versions language plpgsql security definer set search_path = '' as $$
begin
  perform private.content_check(v.content);
  update private.content_versions set state = case when p_at is null then 'published' else 'scheduled' end, publish_at = coalesce(p_at, now()), published_by = p_uid,
    version = (select coalesce(max(x.version), 0) + 1 from private.content_versions x where x.kind = v.kind and x.key = v.key),
    revision = revision + 1, updated_at = now(), updated_by = p_uid where id = v.id returning * into v;
  insert into public.audit_events (actor, kind, detail) values (p_uid, case when p_at is null then 'content_published' else 'content_scheduled' end,
    jsonb_build_object('kind', v.kind, 'key', v.key, 'id', v.id, 'version', v.version, 'publish_at', v.publish_at));
  return v;
end $$;

create or replace function public.studio_content_publish(p_id uuid, p_revision integer, p_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v private.content_versions := private.content_open(p_id, p_revision, array['draft']);
begin
  if p_at is not null and (p_at <= now() or p_at > now() + interval '1 year') then
    perform private.fail('CN_CONTENT_TIME');
  end if;
  return private.content_version_row(private.content_publish(v, p_at, uid));
end $$;

-- Several items at once, all or none. rows: [{key, builtin, content, base}]; base: the version number the change was made from.
create or replace function public.studio_content_bulk(p_kind text, p_rows jsonb, p_note text, p_expected integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r jsonb;
  v private.content_versions;
  i private.content_items;
  n integer := 0;
begin
  perform private.content_promote();
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 100 or jsonb_array_length(p_rows) is distinct from p_expected
     or (select count(distinct x ->> 'key') from jsonb_array_elements(p_rows) x) <> jsonb_array_length(p_rows) then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  for r in select x from jsonb_array_elements(p_rows) x order by x ->> 'key' loop
    i := private.content_item(p_kind, r ->> 'key', (r ->> 'builtin')::boolean, uid);
    if coalesce((private.content_current(p_kind, r ->> 'key')).version, 0) is distinct from coalesce((r ->> 'base')::integer, 0) then
      perform private.fail('CN_CONTENT_STALE');
    end if;
    perform private.content_check(r -> 'content');
    v := null;
    insert into private.content_versions (kind, key, content, note, based_on, created_by, updated_by) values (p_kind, r ->> 'key', r -> 'content', nullif(btrim(left(coalesce(p_note, ''), 300)), ''),
      (private.content_current(p_kind, r ->> 'key')).id, uid, uid) on conflict do nothing returning * into v;
    if v.id is null then
      perform private.fail('CN_CONTENT_OPEN');
    end if;
    perform private.content_publish(v, null, uid);
    n := n + 1;
  end loop;
  return n;
end $$;

-- hidden and archived: gone from every page and from content_public at once. Its texts and history stay.
create or replace function public.studio_content_show(p_kind text, p_key text, p_builtin boolean, p_revision integer, p_shown text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  i private.content_items := private.content_item(p_kind, p_key, p_builtin, uid);
  was text := i.shown;
begin
  if p_shown is null or p_shown not in ('shown', 'hidden', 'archived') or p_kind not in ('project', 'product') then
    perform private.fail('CN_CONTENT_INVALID');
  elsif p_revision is distinct from i.revision then
    perform private.fail('CN_CONTENT_STALE');
  end if;
  update private.content_items set shown = p_shown, revision = revision + 1, updated_at = now(), updated_by = uid where kind = p_kind and key = p_key returning * into i;
  insert into public.audit_events (actor, kind, detail) values (uid, 'content_shown', jsonb_build_object('kind', p_kind, 'key', p_key, 'from', was, 'to', p_shown));
  return to_jsonb(i) - 'updated_by';
end $$;

-- The order of a list and where each entry is listed. rows: [{key, builtin, on_home, on_list, revision}], in order. revision 0: not stored yet.
create or replace function public.studio_content_arrange(p_kind text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r jsonb;
  n integer := 0;
  i private.content_items;
  known boolean;
begin
  if p_kind is distinct from 'project' or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  for r in select x from jsonb_array_elements(p_rows) with ordinality t(x, at) order by at loop
    known := exists (select 1 from private.content_items where kind = p_kind and key = r ->> 'key');
    i := private.content_item(p_kind, r ->> 'key', (r ->> 'builtin')::boolean, uid);
    if (case when known then i.revision else 0 end) is distinct from (r ->> 'revision')::integer then
      perform private.fail('CN_CONTENT_STALE');
    end if;
    n := n + 1;
    update private.content_items set sort = n * 10, on_home = coalesce((r ->> 'on_home')::boolean, false), on_list = coalesce((r ->> 'on_list')::boolean, true),
      revision = revision + 1, updated_at = now(), updated_by = uid where kind = p_kind and key = i.key;
  end loop;
  insert into public.audit_events (actor, kind, detail) values (uid, 'content_arranged', jsonb_build_object('kind', p_kind, 'order', (select jsonb_agg(x ->> 'key') from jsonb_array_elements(p_rows) x)));
  return n;
end $$;

create or replace function public.studio_media_add(p_id uuid, p_kind text, p_name text, p_mime text, p_bytes integer, p_width integer, p_height integer, p_paths jsonb, p_alt jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  m private.media_files;
begin
  if p_id is null or exists (select 1 from jsonb_each(p_paths) p(size, path) where p.size !~ '^(original|[1-9][0-9]{2,3})$' or jsonb_typeof(p.path) <> 'string' or p.path #>> '{}' !~ ('^' || p_id::text || '/[a-z0-9.-]{1,40}$')) then
    perform private.fail('CN_MEDIA_INVALID');
  end if;
  insert into private.media_files (id, kind, name, mime, bytes, width, height, paths, alt, created_by) values (p_id, p_kind, p_name, p_mime, p_bytes, p_width, p_height, p_paths, coalesce(p_alt, '{}'::jsonb), uid) returning * into m;
  insert into public.audit_events (actor, kind, detail) values (uid, 'media_added', jsonb_build_object('id', m.id, 'kind', m.kind, 'bytes', m.bytes));
  return private.media_row(m);
exception when check_violation or not_null_violation then
  perform private.fail('CN_MEDIA_INVALID');
end $$;

create or replace function public.studio_media()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(private.media_row(m) || jsonb_build_object('used', (select coalesce(jsonb_agg(distinct jsonb_build_object('kind', v.kind, 'key', v.key, 'state', case when v.state = 'draft' then 'draft' when v.publish_at > now() then 'scheduled' else 'public' end)), '[]'::jsonb)
      from private.content_versions v where v.content::text like '%' || m.id::text || '%' and (v.state in ('draft', 'scheduled') or v.id = (private.content_current(v.kind, v.key)).id))) order by m.created_at desc)
    from private.media_files m), '[]'::jsonb);
end $$;

-- A name, the alternative texts, or putting an unused file away. The file itself never changes.
create or replace function public.studio_media_change(p_id uuid, p_name text, p_alt jsonb, p_archived boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  m private.media_files;
begin
  if p_archived and exists (select 1 from private.content_versions v where v.content::text like '%' || p_id::text || '%'
      and (v.state in ('draft', 'scheduled') or v.id = (private.content_current(v.kind, v.key)).id)) then
    perform private.fail('CN_MEDIA_USED');
  end if;
  update private.media_files set name = p_name, alt = p_alt, archived = coalesce(p_archived, false) where id = p_id returning * into m;
  if m.id is null then
    perform private.fail('CN_MEDIA_INVALID');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'media_changed', jsonb_build_object('id', m.id, 'archived', m.archived));
  return private.media_row(m);
exception when check_violation or not_null_violation then
  perform private.fail('CN_MEDIA_INVALID');
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('content-media', 'content-media', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4']) on conflict (id) do nothing;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.content_public(text), public.content_schedule(), public.media_public(text), public.media_object(uuid), public.studio_content(text), public.studio_content_history(text, text),
  public.studio_content_start(text, text, boolean, jsonb, uuid), public.studio_content_save(uuid, integer, jsonb, text), public.studio_content_move(uuid, integer, text),
  public.studio_content_publish(uuid, integer, timestamptz), public.studio_content_bulk(text, jsonb, text, integer), public.studio_content_show(text, text, boolean, integer, text),
  public.studio_content_arrange(text, jsonb), public.studio_media_add(uuid, text, text, text, integer, integer, integer, jsonb, jsonb), public.studio_media(),
  public.studio_media_change(uuid, text, jsonb, boolean) from public, anon, authenticated, service_role;
grant execute on function public.content_public(text), public.content_schedule(), public.media_public(text) to anon, authenticated;
grant execute on function public.media_object(uuid) to service_role;
grant execute on function public.studio_content(text), public.studio_content_history(text, text), public.studio_content_start(text, text, boolean, jsonb, uuid),
  public.studio_content_save(uuid, integer, jsonb, text), public.studio_content_move(uuid, integer, text), public.studio_content_publish(uuid, integer, timestamptz),
  public.studio_content_bulk(text, jsonb, text, integer), public.studio_content_show(text, text, boolean, integer, text), public.studio_content_arrange(text, jsonb),
  public.studio_media_add(uuid, text, text, text, integer, integer, integer, jsonb, jsonb), public.studio_media(), public.studio_media_change(uuid, text, jsonb, boolean) to authenticated;
