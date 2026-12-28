-- Migration 26: the outside product pages themselves, so that one address, version name or price is changed in one place.
--
-- Needs every earlier migration. Changes nothing by itself: without a row here the site uses its built-in record of the page
-- (lib/commerce/listings.ts), and every offer saved for a single product (migration 24) still comes first.
--
-- * A row replaces the built-in record of the same id completely. Removing it brings the built-in one back.
-- * Visitors get a button only while the address was checked (link_state = 'ok'). A version's own name is put into the
--   address only after it was seen on the page (options[].checked); until then the page opens and the buyer is told the name.
-- * Changing the address or a version's name takes the check away again.
-- * No customer data.

create or replace function private.listing_valid(p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  item jsonb;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data -> 'options') is distinct from 'array' or jsonb_array_length(p_data -> 'options') > 40 then return false; end if;
  if exists (select 1 from jsonb_object_keys(p_data) k where k not in ('title', 'url', 'language', 'state', 'currency', 'price_minor', 'all_colours', 'options')) then return false; end if;
  if not private.offer_url_valid('gumroad', p_data ->> 'url') or position('?' in p_data ->> 'url') > 0 then return false; end if;
  if coalesce(length(p_data ->> 'title') not between 1 and 200 or p_data ->> 'title' ~ '[[:cntrl:]<>]', true) or jsonb_typeof(p_data -> 'all_colours') is distinct from 'boolean'
    or coalesce(p_data ->> 'language' not in ('ko', 'en', 'ja'), true) or coalesce(p_data ->> 'state' not in ('on_sale', 'preparing', 'stopped'), true) or coalesce(p_data ->> 'currency' not in ('KRW', 'USD', 'JPY', 'EUR'), true)
    or not private.listing_price_valid(p_data -> 'price_minor') then return false; end if;
  for item in select * from jsonb_array_elements(p_data -> 'options') loop
    if jsonb_typeof(item) is distinct from 'object' or coalesce(item ->> 'key' !~ '^[a-z0-9-]{1,40}$', true) or coalesce(length(item ->> 'name') not between 1 and 100 or item ->> 'name' ~ '[[:cntrl:]<>]', true)
      or coalesce(item ->> 'state' not in ('on_sale', 'preparing', 'stopped'), true) or jsonb_typeof(item -> 'checked') is distinct from 'boolean' or not private.listing_price_valid(item -> 'price_minor') then return false; end if;
  end loop;
  return (select count(*) = count(distinct o ->> 'key') from jsonb_array_elements(p_data -> 'options') o);
end $$;
create or replace function private.listing_price_valid(p_price jsonb)
returns boolean language sql immutable set search_path = '' as $$
  -- 0 is free; null means the price is on the page.
  select coalesce(case jsonb_typeof(p_price) when 'null' then true when 'number' then p_price::text ~ '^[0-9]{1,9}$' and p_price::text::integer <= 100000000 end, false)
$$;

create table private.external_listings (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  data jsonb not null check (private.listing_valid(data)),
  link_state text not null default 'unchecked' check (link_state in ('unchecked', 'ok', 'problem')),
  link_note text check (link_note is null or link_note ~ '^[a-z0-9_]{1,40}$'),
  checked_at timestamptz,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);

-- What the site needs: the stored records, and the products whose own offer is held back (hidden, not on sale or not checked).
-- Those stay “not on sale”: the built-in record must not bring back what the operator took away.
create or replace function public.external_listings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'link_state', link_state) order by id), '[]'::jsonb) from private.external_listings),
    'held', (select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'locale', o.locale) order by p.slug, o.locale), '[]'::jsonb)
      from private.external_offers o join public.products p on p.id = o.product_id
      where p.status = 'published' and not (o.visible and ((o.state = 'on_sale' and o.link_state = 'ok') or o.state = 'stopped'))))
$$;

create or replace function public.studio_external_listings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]'::jsonb) from private.external_listings l);
end $$;

-- p_revision 0 adds the record. Whatever the form says, every version starts unchecked unless its name and address are as stored.
create or replace function public.studio_external_listing_save(p_id text, p_revision integer, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  old private.external_listings;
  saved private.external_listings;
  same boolean;
  next_data jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('listing:' || coalesce(p_id, ''), 0));
  select * into old from private.external_listings where id = p_id;
  if coalesce(old.revision, 0) is distinct from p_revision then perform private.fail('CN_LISTING_STALE'); end if;
  if not private.offer_url_valid('gumroad', p_data ->> 'url') then perform private.fail('CN_OFFER_URL'); end if;
  if not private.listing_valid(p_data) or p_id is null or p_id !~ '^[a-z][a-z0-9-]{1,39}$' then perform private.fail('CN_LISTING_INVALID'); end if;
  same := old.id is not null and old.data ->> 'url' = p_data ->> 'url';
  next_data := jsonb_set(p_data, '{options}', coalesce((select jsonb_agg(o || jsonb_build_object('checked', same and exists (
      select 1 from jsonb_array_elements(old.data -> 'options') b where b ->> 'key' = o ->> 'key' and b ->> 'name' = o ->> 'name' and (b ->> 'checked')::boolean)) order by n)
    from jsonb_array_elements(p_data -> 'options') with ordinality as t(o, n)), '[]'::jsonb));
  insert into private.external_listings as l (id, data) values (p_id, next_data)
  on conflict (id) do update set data = excluded.data, revision = l.revision + 1, updated_at = now(),
    link_state = case when same then l.link_state else 'unchecked' end, link_note = case when same then l.link_note end, checked_at = case when same then l.checked_at end
  returning * into saved;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_listing_saved', jsonb_build_object('id', p_id, 'state', saved.data ->> 'state', 'url_changed', not same));
  return jsonb_build_object('revision', saved.revision, 'link_state', saved.link_state);
end $$;

-- What was seen at the address: whether it opens, and which versions are there under exactly these names.
create or replace function public.studio_external_listing_checked(p_id text, p_revision integer, p_ok boolean, p_note text, p_keys text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_ok is null or p_note is null or p_note !~ '^[a-z0-9_]{1,40}$' or p_keys is null then perform private.fail('CN_LISTING_INVALID'); end if;
  update private.external_listings l set link_state = case when p_ok then 'ok' else 'problem' end, link_note = p_note, checked_at = now(),
      data = jsonb_set(data, '{options}', coalesce((select jsonb_agg(o || jsonb_build_object('checked', p_ok and o ->> 'key' = any (p_keys)) order by n) from jsonb_array_elements(data -> 'options') with ordinality as t(o, n)), '[]'::jsonb))
    where l.id = p_id and l.revision = p_revision;
  if not found then perform private.fail('CN_LISTING_STALE'); end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_listing_checked', jsonb_build_object('id', p_id, 'ok', p_ok, 'note', p_note, 'versions', cardinality(p_keys)));
  return true;
end $$;

create or replace function public.studio_external_listing_reset(p_id text, p_revision integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  gone private.external_listings;
begin
  delete from private.external_listings where id = p_id and revision = p_revision returning * into gone;
  if gone.id is null then perform private.fail('CN_LISTING_STALE'); end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_listing_reset', jsonb_build_object('id', p_id, 'data', gone.data));
  return true;
end $$;

revoke all on private.external_listings from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.external_listings(), public.studio_external_listings(), public.studio_external_listing_save(text, integer, jsonb),
  public.studio_external_listing_checked(text, integer, boolean, text, text[]), public.studio_external_listing_reset(text, integer) from public, anon, authenticated, service_role;
grant execute on function public.external_listings() to anon, authenticated;
grant execute on function public.studio_external_listings(), public.studio_external_listing_save(text, integer, jsonb),
  public.studio_external_listing_checked(text, integer, boolean, text, text[]), public.studio_external_listing_reset(text, integer) to authenticated;
