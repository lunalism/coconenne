-- Migration 31: one place to switch outside selling on and off, for everything or for one language, and “판매 종료” as a state.
--
-- Needs migrations 24 and 26. Changes nothing by itself: without a row everything is on, as the site works before it.
--
-- * Every save is a new row; the newest is in force. Rows are never changed or removed, so an earlier setting can be put back.
-- * These switches only take links to the outside store away or bring them back. They cannot open orders, payments or
--   membership of this site (private.feature_switches), and nothing here reads or writes those.
-- * 'ended' is for a product that will not come back; 'stopped' is a pause. Both leave the product page without a button.
-- * No customer data.

create or replace function private.sale_controls_valid(p_data jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  k text;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_data)) <> 9 then return false; end if;
  foreach k in array array['all', 'ko', 'en', 'ja', 'free', 'outside_free'] loop
    if jsonb_typeof(p_data -> k) is distinct from 'boolean' then return false; end if;
  end loop;
  foreach k in array array['notice_ko', 'notice_en', 'notice_ja'] loop
    if not p_data ? k or not (jsonb_typeof(p_data -> k) = 'null' or (jsonb_typeof(p_data -> k) = 'string' and length(p_data ->> k) between 1 and 200 and p_data ->> k !~ '[[:cntrl:]<>]')) then return false; end if;
  end loop;
  return true;
end $$;

create table private.sale_controls (
  id integer generated always as identity primary key,
  data jsonb not null check (private.sale_controls_valid(data)),
  note text check (note is null or (length(note) between 1 and 200 and note !~ '[[:cntrl:]<>]')),
  restored_from integer references private.sale_controls (id),
  actor uuid,
  created_at timestamptz not null default now()
);
create or replace function private.sale_controls_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform private.fail('CN_SALE_HISTORY');
  return null;
end $$;
create trigger sale_controls_guard before update or delete on private.sale_controls for each row execute function private.sale_controls_guard();

-- What the site needs: the settings in force, or null while none were saved.
create or replace function public.sale_controls()
returns jsonb language sql stable security definer set search_path = '' as $$
  select (select data from private.sale_controls order by id desc limit 1)
$$;

create or replace function public.studio_sale_controls()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'note', note, 'restored_from', restored_from, 'at', created_at) order by id desc), '[]'::jsonb)
    from (select * from private.sale_controls order by id desc limit 20) c);
end $$;

-- p_revision: the id the form was opened with, 0 when nothing was saved yet. p_restore: take an earlier row's settings instead of p_data.
create or replace function public.studio_sale_controls_save(p_revision integer, p_data jsonb, p_note text, p_restore integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  old private.sale_controls;
  next_data jsonb := p_data;
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('sale_controls', 0));
  select * into old from private.sale_controls order by id desc limit 1;
  if coalesce(old.id, 0) is distinct from p_revision then perform private.fail('CN_SALE_STALE'); end if;
  if p_restore is not null then
    select data into next_data from private.sale_controls where id = p_restore;
  end if;
  if next_data is null or not private.sale_controls_valid(next_data) then perform private.fail('CN_SALE_INVALID'); end if;
  if old.data = next_data then return old.id; end if;
  begin
    insert into private.sale_controls (data, note, restored_from, actor) values (next_data, nullif(btrim(p_note), ''), p_restore, uid) returning id into saved;
  exception when check_violation then perform private.fail('CN_SALE_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'sale_controls_saved', jsonb_build_object('id', saved, 'restored_from', p_restore,
    'all', next_data -> 'all', 'ko', next_data -> 'ko', 'en', next_data -> 'en', 'ja', next_data -> 'ja', 'free', next_data -> 'free', 'outside_free', next_data -> 'outside_free'));
  return saved;
end $$;

-- ---------------------------------------------------------------------------
-- 'ended' beside 'stopped'
-- ---------------------------------------------------------------------------

alter table private.external_offers drop constraint external_offers_state_check;
alter table private.external_offers add constraint external_offers_state_check check (state in ('on_sale', 'preparing', 'stopped', 'ended'));

create or replace function public.external_sale()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'platform', o.platform, 'locale', o.locale, 'state', o.state,
      'url', case when o.state = 'on_sale' then o.url end, 'price_mode', o.price_mode, 'price_minor', o.price_minor, 'currency', o.currency, 'button_label', o.button_label)
      order by o.sort_order, o.platform, p.slug), '[]'::jsonb)
  from private.external_offers o join public.products p on p.id = o.product_id
  where p.status = 'published' and o.visible
    and ((o.state = 'on_sale' and o.link_state = 'ok' and private.offer_url_valid(o.platform, o.url)) or o.state in ('stopped', 'ended'))
$$;

create or replace function public.external_listings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'link_state', link_state) order by id), '[]'::jsonb) from private.external_listings),
    'held', (select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'locale', o.locale) order by p.slug, o.locale), '[]'::jsonb)
      from private.external_offers o join public.products p on p.id = o.product_id
      where p.status = 'published' and not (o.visible and ((o.state = 'on_sale' and o.link_state = 'ok') or o.state in ('stopped', 'ended')))))
$$;

create or replace function private.listing_valid(p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  item jsonb;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data -> 'options') is distinct from 'array' or jsonb_array_length(p_data -> 'options') > 40 then return false; end if;
  if exists (select 1 from jsonb_object_keys(p_data) k where k not in ('title', 'url', 'language', 'state', 'currency', 'price_minor', 'all_colours', 'options')) then return false; end if;
  if not private.offer_url_valid('gumroad', p_data ->> 'url') or position('?' in p_data ->> 'url') > 0 then return false; end if;
  if coalesce(length(p_data ->> 'title') not between 1 and 200 or p_data ->> 'title' ~ '[[:cntrl:]<>]', true) or jsonb_typeof(p_data -> 'all_colours') is distinct from 'boolean'
    or coalesce(p_data ->> 'language' not in ('ko', 'en', 'ja'), true) or coalesce(p_data ->> 'state' not in ('on_sale', 'preparing', 'stopped', 'ended'), true) or coalesce(p_data ->> 'currency' not in ('KRW', 'USD', 'JPY', 'EUR'), true)
    or not private.listing_price_valid(p_data -> 'price_minor') then return false; end if;
  for item in select * from jsonb_array_elements(p_data -> 'options') loop
    if jsonb_typeof(item) is distinct from 'object' or coalesce(item ->> 'key' !~ '^[a-z0-9-]{1,40}$', true) or coalesce(length(item ->> 'name') not between 1 and 100 or item ->> 'name' ~ '[[:cntrl:]<>]', true)
      or coalesce(item ->> 'state' not in ('on_sale', 'preparing', 'stopped', 'ended'), true) or jsonb_typeof(item -> 'checked') is distinct from 'boolean' or not private.listing_price_valid(item -> 'price_minor') then return false; end if;
  end loop;
  return (select count(*) = count(distinct o ->> 'key') from jsonb_array_elements(p_data -> 'options') o);
end $$;

revoke all on private.sale_controls from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.sale_controls(), public.studio_sale_controls(), public.studio_sale_controls_save(integer, jsonb, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.sale_controls() to anon, authenticated;
grant execute on function public.studio_sale_controls(), public.studio_sale_controls_save(integer, jsonb, text, integer) to authenticated;
