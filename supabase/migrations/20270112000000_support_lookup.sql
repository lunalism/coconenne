-- Migration 33: the telephone assistant looks up public product, price, policy and support details (docs/MCP.md).
--
-- Needs migrations 26, 27, 31 and 32. Changes nothing visitors see. Nothing can be looked up until the operator switches it on
-- and adds a key, both in Studio.
--
-- * One call, public.mcp_open(), checks the key, counts the request and answers with details any visitor can already read:
--   it only calls the functions the site's own pages use. No table is open, and nothing here takes SQL, a table name or an address.
-- * Keys: only the SHA-256 of a random 256-bit key is kept. The key itself is made in the operator's browser and never sent here.
-- * The switches are append-only like the sale settings. No row means everything is off.
-- * Counts say which tool was asked for and how often. Never a question, an answer, a caller, a number or an address.
-- * The price check keeps what the store's public pages said when the operator last looked.

create or replace function private.mcp_settings_valid(p_data jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_data) = 'object' and (select count(*) = 6 and bool_and(k in ('enabled', 'products', 'prices', 'sale', 'policies', 'support') and jsonb_typeof(v) = 'boolean') from jsonb_each(p_data) e(k, v)), false)
$$;

create table private.mcp_settings (
  id integer generated always as identity primary key,
  data jsonb not null check (private.mcp_settings_valid(data)),
  note text check (note is null or (length(note) between 1 and 200 and note !~ '[[:cntrl:]<>]')),
  restored_from integer references private.mcp_settings (id),
  actor uuid,
  created_at timestamptz not null default now()
);
create or replace function private.mcp_settings_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_MCP_HISTORY');
  return null;
end $$;
create trigger mcp_settings_guard before update or delete on private.mcp_settings for each row execute function private.mcp_settings_guard();

create table private.mcp_keys (
  id integer generated always as identity primary key,
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) between 1 and 40 and label = btrim(label) and label !~ '[[:cntrl:]<>]'),
  created_at timestamptz not null default now(),
  actor uuid,
  last_used_at timestamptz,
  revoked_at timestamptz
);
-- Sixty rows at most, one per minute of the hour, written over an hour later.
create table private.mcp_minutes (slot smallint primary key check (slot between 0 and 59), minute timestamptz not null, n integer not null);
create table private.mcp_days (day date not null, tool text not null check (tool ~ '^[a-z_]{1,40}$'), n integer not null, primary key (day, tool));
-- The latest time and the number of each kind of refusal. Four rows at most.
create table private.mcp_refusals (kind text primary key check (kind in ('denied', 'limited', 'off', 'unknown')), n integer not null, last_at timestamptz not null);
create table private.mcp_price_checks (id integer generated always as identity primary key, data jsonb not null, actor uuid, checked_at timestamptz not null default now());

create or replace function private.mcp_refused(p_kind text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  -- At most one write every five seconds for a kind: wrong keys in a row must not become work for the database.
  insert into private.mcp_refusals as r (kind, n, last_at) values (p_kind, 1, now())
    on conflict (kind) do update set n = r.n + 1, last_at = now() where r.last_at < now() - interval '5 seconds';
  return jsonb_build_object('state', p_kind);
end $$;

create or replace function private.mcp_now()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select data from private.mcp_settings order by id desc limit 1), '{"enabled": false, "products": false, "prices": false, "sale": false, "policies": false, "support": false}'::jsonb)
$$;

-- What one lookup may see. Callers have already been let in: the assistant by its key, the operator by private.require_admin().
create or replace function private.mcp_answer(p_tool text, p_slug text, p_locale text, p_flags jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  needed text := case p_tool when 'get_product_price' then 'prices' when 'get_sale_status' then 'sale' when 'get_purchase_info' then 'sale' when 'get_policy' then 'policies' when 'get_support_info' then 'support' else 'products' end;
  answer jsonb;
begin
  if not ((p_flags -> 'enabled')::boolean and (p_flags -> needed)::boolean) then return jsonb_build_object('state', 'off', 'at', now()); end if;
  answer := jsonb_build_object('state', 'ok', 'flags', p_flags, 'at', now(),
    'languages', (select coalesce(jsonb_agg(l.locale order by l.locale), '[]'::jsonb) from public.storefront_locale_publication() l where l.published));
  if p_tool = 'get_policy' then
    if p_slug is null or p_slug not in ('terms', 'privacy', 'refund', 'license', 'legal') or p_locale is null or p_locale not in ('ko', 'en', 'ja') or (p_slug = 'legal' and p_locale <> 'ja') then return jsonb_build_object('state', 'unknown'); end if;
    return answer || jsonb_build_object('policy', public.policy_page(p_slug, p_locale, null), 'legal', public.legal_status(), 'seller', public.seller_public());
  elsif p_tool = 'get_support_info' then
    -- The assistant's own number is taken out: callers already reached it.
    return answer || jsonb_build_object('seller', public.seller_public(), 'assistant', public.ai_support() - 'phone');
  end if;
  return answer || jsonb_build_object('controls', public.sale_controls(), 'offers', public.external_sale(), 'listings', public.external_listings(),
    'hidden', (select coalesce(jsonb_agg(p ->> 'key'), '[]'::jsonb) from jsonb_array_elements(public.content_public('product')) p where not (p -> 'shown')::boolean),
    'catalog', (select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'title', c.title, 'price_krw', c.price_krw, 'orderable', c.orderable, 'reason', c.reason, 'category', c.category, 'duration_months', c.duration_months,
        'dated', c.dated, 'year_from', c.year_from, 'year_to', c.year_to, 'colour', c.colour, 'series', c.series)), '[]'::jsonb) from public.catalog_sale() c),
    'check', (select jsonb_build_object('at', k.checked_at, 'rows', k.data) from private.mcp_price_checks k order by k.id desc limit 1));
end $$;

create or replace function public.mcp_open(p_key text, p_tool text, p_slug text default null, p_locale text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  known integer;
  so_far integer;
  answer jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return private.mcp_refused('denied'); end if;
  select id into known from private.mcp_keys where hash = p_key and revoked_at is null;
  if known is null then return private.mcp_refused('denied'); end if;
  if p_tool is null or p_tool not in ('connect', 'search_products', 'get_product_details', 'get_product_price', 'get_sale_status', 'get_purchase_info', 'get_policy', 'get_support_info') then
    return private.mcp_refused('unknown');
  end if;
  insert into private.mcp_minutes as m (slot, minute, n) values (extract(minute from now())::smallint, date_trunc('minute', now()), 1)
    on conflict (slot) do update set n = case when m.minute = excluded.minute then m.n + 1 else 1 end, minute = excluded.minute returning n into so_far;
  if so_far > 120 then return private.mcp_refused('limited'); end if;
  update private.mcp_keys set last_used_at = now() where id = known;
  insert into private.mcp_days as d (day, tool, n) values ((now() at time zone 'Asia/Seoul')::date, p_tool, 1) on conflict (day, tool) do update set n = d.n + 1;
  if p_tool = 'connect' then return jsonb_build_object('state', 'ok'); end if;
  answer := private.mcp_answer(p_tool, p_slug, p_locale, private.mcp_now());
  if answer ->> 'state' <> 'ok' then return private.mcp_refused(answer ->> 'state'); end if;
  return answer;
end $$;

-- The operator's own look at what an answer would be made from. p_as_on: as if every switch were on, to check before switching on.
create or replace function public.studio_mcp_preview(p_tool text, p_slug text, p_locale text, p_as_on boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_tool is null or p_tool not in ('search_products', 'get_product_details', 'get_product_price', 'get_sale_status', 'get_purchase_info', 'get_policy', 'get_support_info') then return jsonb_build_object('state', 'unknown'); end if;
  return private.mcp_answer(p_tool, p_slug, p_locale, case when p_as_on then '{"enabled": true, "products": true, "prices": true, "sale": true, "policies": true, "support": true}'::jsonb else private.mcp_now() end);
end $$;

create or replace function public.studio_mcp()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'note', note, 'restored_from', restored_from, 'at', created_at) order by id desc), '[]'::jsonb) from (select * from private.mcp_settings order by id desc limit 20) c),
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'at', created_at, 'last_used_at', last_used_at, 'revoked_at', revoked_at) order by id desc), '[]'::jsonb) from (select * from private.mcp_keys order by id desc limit 20) k),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'tool', tool, 'n', n) order by day desc, tool), '[]'::jsonb) from private.mcp_days where day > (now() at time zone 'Asia/Seoul')::date - 31),
    'refusals', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'n', n, 'last_at', last_at) order by kind), '[]'::jsonb) from private.mcp_refusals),
    'policies', (select coalesce(jsonb_agg(jsonb_build_object('slug', i.slug, 'locale', i.locale, 'version', i.version, 'effective_on', i.effective_on, 'in_force', i.effective_on <= private.seoul_day(now())) order by i.slug, i.locale), '[]'::jsonb) from public.policy_index() i),
    'check', (select jsonb_build_object('at', checked_at, 'rows', data) from private.mcp_price_checks order by id desc limit 1));
end $$;

create or replace function public.studio_mcp_save(p_revision integer, p_data jsonb, p_note text, p_restore integer, p_confirmed boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  old private.mcp_settings;
  next_data jsonb := p_data;
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('mcp_settings', 0));
  select * into old from private.mcp_settings order by id desc limit 1;
  if coalesce(old.id, 0) is distinct from p_revision then perform private.fail('CN_MCP_STALE'); end if;
  if p_restore is not null then
    select data into next_data from private.mcp_settings where id = p_restore;
  end if;
  if next_data is null or not private.mcp_settings_valid(next_data) then perform private.fail('CN_MCP_INVALID'); end if;
  if old.data = next_data then return old.id; end if;
  if p_confirmed is not true then perform private.fail('CN_MCP_CONFIRM'); end if;
  begin
    insert into private.mcp_settings (data, note, restored_from, actor) values (next_data, nullif(btrim(p_note), ''), p_restore, uid) returning id into saved;
  exception when check_violation then perform private.fail('CN_MCP_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'mcp_settings_saved', jsonb_build_object('id', saved, 'restored_from', p_restore, 'data', next_data));
  return saved;
end $$;

-- Two keys can work at once, so that a new one is in place before the old one stops.
create or replace function public.studio_mcp_key_add(p_hash text, p_label text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('mcp_keys', 0));
  if (select count(*) from private.mcp_keys where revoked_at is null) >= 2 then perform private.fail('CN_MCP_KEYS'); end if;
  begin
    insert into private.mcp_keys (hash, label, actor) values (p_hash, btrim(p_label), uid) returning id into saved;
  exception when check_violation or unique_violation or not_null_violation then perform private.fail('CN_MCP_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'mcp_key_added', jsonb_build_object('id', saved));
  return saved;
end $$;
create or replace function public.studio_mcp_key_revoke(p_id integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  update private.mcp_keys set revoked_at = now() where id = p_id and revoked_at is null;
  if found then insert into public.audit_events (actor, kind, detail) values (uid, 'mcp_key_revoked', jsonb_build_object('id', p_id)); end if;
end $$;

create or replace function public.studio_mcp_check_save(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  saved integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 150 or length(p_rows::text) > 40000
    or exists (select 1 from jsonb_array_elements(p_rows) r where jsonb_typeof(r) <> 'object' or coalesce(r ->> 'listing', '') !~ '^[a-z-]{1,40}$'
      or coalesce(r ->> 'result', '') not in ('same', 'different', 'missing', 'unknown') or coalesce(jsonb_typeof(r -> 'site'), 'null') not in ('null', 'number') or coalesce(jsonb_typeof(r -> 'store'), 'null') not in ('null', 'number'))
  then perform private.fail('CN_MCP_INVALID'); end if;
  insert into private.mcp_price_checks (data, actor) values (p_rows, uid) returning id into saved;
  insert into public.audit_events (actor, kind, detail) values (uid, 'mcp_prices_checked', jsonb_build_object('id', saved, 'different', (select count(*) from jsonb_array_elements(p_rows) r where r ->> 'result' in ('different', 'missing'))));
  return saved;
end $$;

revoke all on private.mcp_settings, private.mcp_keys, private.mcp_minutes, private.mcp_days, private.mcp_refusals, private.mcp_price_checks from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.mcp_open(text, text, text, text), public.studio_mcp(), public.studio_mcp_save(integer, jsonb, text, integer, boolean), public.studio_mcp_key_add(text, text), public.studio_mcp_key_revoke(integer), public.studio_mcp_check_save(jsonb), public.studio_mcp_preview(text, text, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.mcp_open(text, text, text, text) to anon;
grant execute on function public.studio_mcp(), public.studio_mcp_save(integer, jsonb, text, integer, boolean), public.studio_mcp_key_add(text, text), public.studio_mcp_key_revoke(integer), public.studio_mcp_check_save(jsonb), public.studio_mcp_preview(text, text, text, boolean) to authenticated;
