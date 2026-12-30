-- Migration 32: the telephone assistant, apart from the main number, and no mobile numbers in public contact details.
--
-- Needs migration 18. Changes nothing visitors see by itself: without a saved row, or while the switch is off, there is no assistant.
--
-- * support_phone (migration 9) stays the main number. The assistant has its own number, names, hours, notices and switch.
-- * Every save is a new row; the newest is in force. Rows are never changed or removed, so earlier settings can be put back.
-- * public.ai_support() answers null while the switch is off: the number does not reach the site at all, not even hidden.
-- * Turning it on needs a number, a name and a notice in three languages, and a confirmation: calls are recorded, so visitors
--   have to read that before they call.
-- * A mobile number (01x) is refused here and, from now on, in support_phone and privacy_phone. Saved rows are not touched.
-- * No customer data. The audit log names changed fields, never values.

create or replace function private.seller_phone_valid(p_value text)
returns boolean language sql immutable set search_path = '' as $$
  select p_value ~ '^(0[0-9]{1,3}-[0-9]{3,4}-[0-9]{4}|1[0-9]{3}-[0-9]{4})$' and p_value !~ '^[01][0-9]*(-0+)+$' and p_value !~ '^01'
$$;

create or replace function private.ai_support_valid(p_data jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  k text;
  most integer;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_data)) <> 11
    or jsonb_typeof(p_data -> 'visible') is distinct from 'boolean' or not p_data ? 'phone' then return false; end if;
  if jsonb_typeof(p_data -> 'phone') not in ('null', 'string') or not coalesce(private.seller_phone_valid(p_data ->> 'phone'), true) then return false; end if;
  foreach k in array array['name_ko', 'name_en', 'name_ja', 'hours_ko', 'hours_en', 'hours_ja', 'notice_ko', 'notice_en', 'notice_ja'] loop
    most := case split_part(k, '_', 1) when 'name' then 40 when 'hours' then 100 else 400 end;
    if not p_data ? k or not (jsonb_typeof(p_data -> k) = 'null' or (jsonb_typeof(p_data -> k) = 'string' and length(p_data ->> k) between 1 and most
      and p_data ->> k = btrim(p_data ->> k) and p_data ->> k !~ '[[:cntrl:]<>\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]')) then return false; end if;
  end loop;
  return not (p_data -> 'visible')::boolean or not exists (select 1 from unnest(array['phone', 'name_ko', 'name_en', 'name_ja', 'notice_ko', 'notice_en', 'notice_ja']) f where p_data ->> f is null);
end $$;

create table private.ai_support (
  id integer generated always as identity primary key,
  data jsonb not null check (private.ai_support_valid(data)),
  note text check (note is null or (length(note) between 1 and 200 and note !~ '[[:cntrl:]<>]')),
  restored_from integer references private.ai_support (id),
  actor uuid,
  created_at timestamptz not null default now()
);
create or replace function private.ai_support_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_AI_HISTORY');
  return null;
end $$;
create trigger ai_support_guard before update or delete on private.ai_support for each row execute function private.ai_support_guard();

-- For visitors: the details while the switch is on, otherwise null.
create or replace function public.ai_support()
returns jsonb language sql stable security definer set search_path = '' as $$
  select (select case when (data -> 'visible')::boolean then data - 'visible' end from private.ai_support order by id desc limit 1)
$$;

create or replace function public.studio_ai_support()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'note', note, 'restored_from', restored_from, 'at', created_at) order by id desc), '[]'::jsonb)
    from (select * from private.ai_support order by id desc limit 20) c);
end $$;

-- p_revision: the id the form was opened with, 0 when nothing was saved yet. p_restore: take an earlier row instead of p_data.
create or replace function public.studio_ai_support_save(p_revision integer, p_data jsonb, p_note text, p_restore integer, p_confirmed boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  old private.ai_support;
  next_data jsonb := p_data;
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai_support', 0));
  select * into old from private.ai_support order by id desc limit 1;
  if coalesce(old.id, 0) is distinct from p_revision then perform private.fail('CN_AI_STALE'); end if;
  if p_restore is not null then
    select data into next_data from private.ai_support where id = p_restore;
  end if;
  if next_data is null or not private.ai_support_valid(next_data) then perform private.fail('CN_AI_INVALID'); end if;
  if exists (select 1 from private.seller_settings s where s.id and s.support_phone = next_data ->> 'phone') then perform private.fail('CN_AI_SAME'); end if;
  if old.data = next_data then return old.id; end if;
  if (next_data -> 'visible')::boolean and p_confirmed is not true then perform private.fail('CN_AI_CONFIRM'); end if;
  begin
    insert into private.ai_support (data, note, restored_from, actor) values (next_data, nullif(btrim(p_note), ''), p_restore, uid) returning id into saved;
  exception when check_violation then perform private.fail('CN_AI_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'ai_support_saved', jsonb_build_object('id', saved, 'restored_from', p_restore, 'visible', next_data -> 'visible',
    'fields', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(next_data) k where old.data -> k is distinct from next_data -> k)));
  return saved;
end $$;

revoke all on private.ai_support from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.ai_support(), public.studio_ai_support(), public.studio_ai_support_save(integer, jsonb, text, integer, boolean) from public, anon, authenticated, service_role;
grant execute on function public.ai_support() to anon, authenticated;
grant execute on function public.studio_ai_support(), public.studio_ai_support_save(integer, jsonb, text, integer, boolean) to authenticated;
