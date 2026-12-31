-- Migration 36: search engines and AI crawlers, managed in Studio without a new deployment.
--
-- Changes nothing by itself: without a row the site stays out of search and training crawlers are refused, as the code's own
-- defaults say (lib/seo/settings.ts). The real site is the only one that can open to search at all (lib/seo/indexing.ts):
-- the same row in a test database opens nothing.
--
-- * Every save is a new row; the newest is in force. Rows are never changed or removed, so an earlier setting can be put back.
-- * private.search_engines is what the operator writes down about each search service. The site never reads it.
-- * No customer data.

create or replace function private.search_settings_valid(p_data jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  k text;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_data)) <> 8 then return false; end if;
  foreach k in array array['indexing', 'ai_search', 'ai_training', 'google_extended', 'faq'] loop
    if jsonb_typeof(p_data -> k) is distinct from 'boolean' then return false; end if;
  end loop;
  -- The code a search service gives out to prove that the site is ours. It is published in the page, so it is no secret.
  foreach k in array array['verify_google', 'verify_naver', 'verify_bing'] loop
    if not p_data ? k or not (jsonb_typeof(p_data -> k) = 'null' or (jsonb_typeof(p_data -> k) = 'string' and p_data ->> k ~ '^[A-Za-z0-9_-]{8,100}$')) then return false; end if;
  end loop;
  return true;
end $$;

create table private.search_settings (
  id integer generated always as identity primary key,
  data jsonb not null check (private.search_settings_valid(data)),
  note text check (note is null or (length(note) between 1 and 200 and note !~ '[[:cntrl:]<>]')),
  restored_from integer references private.search_settings (id),
  actor uuid,
  created_at timestamptz not null default now()
);
create or replace function private.search_settings_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_SEARCH_HISTORY');
  return null;
end $$;
create trigger search_settings_guard before update or delete on private.search_settings for each row execute function private.search_settings_guard();

create table private.search_engines (
  engine text primary key check (engine in ('google', 'bing', 'naver', 'daum', 'yahoo_japan', 'indexnow')),
  state text not null check (state in ('none', 'preparing', 'submitted', 'verified', 'problem')),
  checked_on date,
  note text check (note is null or (length(note) between 1 and 300 and note !~ '[[:cntrl:]<>]')),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  actor uuid
);

-- What the site needs: the settings in force, or null while none were saved.
create or replace function public.search_settings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select (select data from private.search_settings order by id desc limit 1)
$$;

create or replace function public.studio_search()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'note', note, 'restored_from', restored_from, 'at', created_at) order by id desc), '[]'::jsonb)
      from (select * from private.search_settings order by id desc limit 20) c),
    'engines', (select coalesce(jsonb_agg(jsonb_build_object('engine', engine, 'state', state, 'checked_on', checked_on, 'note', note, 'revision', revision, 'updated_at', updated_at) order by engine), '[]'::jsonb) from private.search_engines));
end $$;

-- p_revision: the id the form was opened with, 0 when nothing was saved yet. p_restore: take an earlier row's settings instead of p_data.
create or replace function public.studio_search_save(p_revision integer, p_data jsonb, p_note text, p_restore integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  old private.search_settings;
  next_data jsonb := p_data;
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('search_settings', 0));
  select * into old from private.search_settings order by id desc limit 1;
  if coalesce(old.id, 0) is distinct from p_revision then perform private.fail('CN_SEARCH_STALE'); end if;
  if p_restore is not null then
    select data into next_data from private.search_settings where id = p_restore;
  end if;
  if next_data is null or not private.search_settings_valid(next_data) then perform private.fail('CN_SEARCH_INVALID'); end if;
  if old.data = next_data then return old.id; end if;
  begin
    insert into private.search_settings (data, note, restored_from, actor) values (next_data, nullif(btrim(p_note), ''), p_restore, uid) returning id into saved;
  exception when check_violation then perform private.fail('CN_SEARCH_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'search_settings_saved', jsonb_build_object('id', saved, 'restored_from', p_restore, 'indexing', next_data -> 'indexing',
    'ai_search', next_data -> 'ai_search', 'ai_training', next_data -> 'ai_training', 'google_extended', next_data -> 'google_extended', 'faq', next_data -> 'faq'));
  return saved;
end $$;

create or replace function public.studio_search_engine_save(p_engine text, p_revision integer, p_state text, p_checked_on date, p_note text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  current_revision integer;
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('search_engines', 0));
  select revision into current_revision from private.search_engines where engine = p_engine;
  if coalesce(current_revision, 0) is distinct from p_revision then perform private.fail('CN_SEARCH_STALE'); end if;
  if p_state is null or p_checked_on > (now() at time zone 'Asia/Seoul')::date then perform private.fail('CN_SEARCH_INVALID'); end if;
  begin
    insert into private.search_engines (engine, state, checked_on, note, actor) values (p_engine, p_state, p_checked_on, nullif(btrim(p_note), ''), uid)
    on conflict (engine) do update set state = excluded.state, checked_on = excluded.checked_on, note = excluded.note, actor = excluded.actor, revision = private.search_engines.revision + 1, updated_at = now()
    returning revision into saved;
  exception when check_violation or not_null_violation then perform private.fail('CN_SEARCH_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'search_engine_noted', jsonb_build_object('engine', p_engine, 'state', p_state));
  return saved;
end $$;

revoke all on private.search_settings, private.search_engines from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.search_settings(), public.studio_search(), public.studio_search_save(integer, jsonb, text, integer), public.studio_search_engine_save(text, integer, text, date, text) from public, anon, authenticated, service_role;
grant execute on function public.search_settings() to anon, authenticated;
grant execute on function public.studio_search(), public.studio_search_save(integer, jsonb, text, integer), public.studio_search_engine_save(text, integer, text, date, text) to authenticated;
