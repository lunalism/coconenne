-- Migration 12: explicit diary series membership and series pricing (DEC-069).
--
-- A product belongs to a series only when an operator assigned it (products.series); category, duration or
-- title never group products. Each member stays its own sellable product (SKU): its URL, price, file,
-- readiness and existing orders are unchanged. Members carry the details the customer chooses by (duration,
-- dated or undated, years, colour), and no two members of one series share the same choice.
-- Writes no rows: every existing product keeps series null until an operator assigns it in Studio.

alter table public.products
  add column series text check (series is null or series ~ '^[a-z][a-z0-9-]{1,39}$'),
  add constraint products_series_member check (
    series is null or (duration_months is not null and dated is not null and colour is not null and (dated is false or year_from is not null)));

-- One member per choice in a series (years by whole year; a single-year edition has year_to null or equal).
create unique index products_series_choice on public.products
  (series, duration_months, dated, coalesce(year_from, 0), coalesce(year_to, year_from, 0), lower(colour)) where series is not null;

-- Storefront: catalog_sale also returns the series (public, published rows only, as before). The return type
-- changes, so the function is recreated with the same privileges.
drop function public.catalog_sale();
create function public.catalog_sale()
returns table (slug text, title text, description text, cover_path text, sort_order integer,
  price_krw integer, orderable boolean, reason text, category text, category_name text,
  duration_months integer, dated boolean, year_from integer, month_from integer, year_to integer, month_to integer,
  colour text, issue_year integer, issue_month integer, series text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  accounts boolean := private.has_active_account();
begin
  return query
    select p.slug, p.title, p.description, p.cover_path, p.sort_order, p.price_krw, b.blockers = '{}'::text[] and accounts,
      case when b.blockers <> '{}'::text[] then b.blockers[1] when not accounts then 'no_payment_account' end,
      c.code, c.name, p.duration_months, p.dated, p.year_from, p.month_from, p.year_to, p.month_to,
      p.colour, p.issue_year, p.issue_month, p.series
    from public.products p
    join public.product_categories c on c.id = p.category_id
    cross join lateral (select private.product_blockers(p.id) as blockers) b
    where p.status = 'published'
    order by p.sort_order, p.slug;
end $$;

-- Assigns (p_add) or releases (p_remove) series members. Full Studio authorization. A product already in
-- another series, a non-diary product, missing details or a second member with the same choice are refused
-- and nothing changes. Repeating a call changes nothing (members stay members, non-members stay out).
-- Never touches price, status, files, notices or orders.
create or replace function public.studio_set_series(p_series text, p_add text[], p_remove text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod record;
  added text[] := '{}';
  removed text[] := '{}';
  wanted text;
begin
  if p_series is null or p_series !~ '^[a-z][a-z0-9-]{1,39}$' then
    perform private.fail('CN_SERIES_INVALID');
  end if;
  if coalesce(cardinality(p_add), 0) + coalesce(cardinality(p_remove), 0) = 0 or coalesce(cardinality(p_add), 0) + coalesce(cardinality(p_remove), 0) > 500 then
    perform private.fail('CN_SERIES_INVALID');
  end if;
  if exists (select 1 from unnest(coalesce(p_add, '{}')) a join unnest(coalesce(p_remove, '{}')) r on a = r) then
    perform private.fail('CN_SERIES_INVALID');
  end if;
  -- Lock in a fixed order (by id) so concurrent calls cannot deadlock.
  for prod in
    select p.id, p.slug, p.series, c.kind
    from public.products p join public.product_categories c on c.id = p.category_id
    where p.slug = any(coalesce(p_add, '{}') || coalesce(p_remove, '{}'))
    order by p.id for update of p
  loop
    if prod.slug = any(coalesce(p_add, '{}')) then
      if prod.kind <> 'diary' then perform private.fail('CN_SERIES_NOT_DIARY'); end if;
      if prod.series is not null and prod.series <> p_series then perform private.fail('CN_SERIES_CONFLICT'); end if;
      if prod.series is null then
        update public.products set series = p_series where id = prod.id;
        added := added || prod.slug;
      end if;
    elsif prod.series = p_series then
      update public.products set series = null where id = prod.id;
      removed := removed || prod.slug;
    elsif prod.series is not null then
      perform private.fail('CN_SERIES_CONFLICT');
    end if;
  end loop;
  -- Every named product must exist.
  for wanted in select unnest(coalesce(p_add, '{}') || coalesce(p_remove, '{}')) loop
    if not exists (select 1 from public.products where slug = wanted) then perform private.fail('CN_PRODUCT_NOT_FOUND'); end if;
  end loop;
  if cardinality(added) + cardinality(removed) > 0 then
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'product_series', jsonb_build_object('series', p_series, 'added', to_jsonb(added), 'removed', to_jsonb(removed)));
  end if;
  return cardinality(added) + cardinality(removed);
exception
  when check_violation then perform private.fail('CN_SERIES_DETAILS'); return 0;
  when unique_violation then perform private.fail('CN_SERIES_DUPLICATE'); return 0;
end $$;

-- Sets one price per duration on every member of a series, as reviewed. p_prices: {"<months>": won}.
-- p_expected: {"<slug>": price seen in the preview, or null} for exactly the current members. If the members
-- changed, or a member's price is neither the one seen nor already the new one, nothing changes
-- (CN_STALE_PREVIEW). A member whose duration has no price is refused (CN_SERIES_PRICE_MISSING). Repeating
-- the same call changes nothing. Prices apply to new orders only; status, files, notices, accounts and
-- existing orders are untouched. One audit row per changed product (as studio_set_product_price) and one
-- summary row when something changed.
create or replace function public.studio_series_prices(p_series text, p_prices jsonb, p_expected jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod record;
  proposed integer;
  seen jsonb;
  changed integer := 0;
  members integer := 0;
  value jsonb;
  key text;
begin
  if p_series is null or p_series !~ '^[a-z][a-z0-9-]{1,39}$' then
    perform private.fail('CN_SERIES_INVALID');
  end if;
  if jsonb_typeof(p_prices) is distinct from 'object' or jsonb_typeof(p_expected) is distinct from 'object' then
    perform private.fail('CN_PRICE_INVALID');
  end if;
  for key, value in select * from jsonb_each(p_prices) loop
    if key !~ '^[1-9][0-9]?$' or jsonb_typeof(value) <> 'number' then
      perform private.fail('CN_PRICE_INVALID');
    end if;
    if key::integer > 60 or value::numeric <> floor(value::numeric) or value::numeric not between 1 and 10000000 then
      perform private.fail('CN_PRICE_INVALID');
    end if;
  end loop;
  for prod in select id, slug, price_krw, duration_months from public.products where series = p_series order by id for update loop
    members := members + 1;
    if not (p_expected ? prod.slug) then perform private.fail('CN_STALE_PREVIEW'); end if;
    seen := p_expected -> prod.slug;
    proposed := (p_prices ->> prod.duration_months::text)::integer;
    if proposed is null then perform private.fail('CN_SERIES_PRICE_MISSING'); end if;
    if prod.price_krw is distinct from proposed then
      if jsonb_typeof(seen) not in ('null', 'number') then perform private.fail('CN_STALE_PREVIEW'); end if;
      if jsonb_typeof(seen) = 'null' and prod.price_krw is not null then perform private.fail('CN_STALE_PREVIEW'); end if;
      if jsonb_typeof(seen) = 'number' and prod.price_krw is distinct from (seen::numeric)::integer then perform private.fail('CN_STALE_PREVIEW'); end if;
      update public.products set price_krw = proposed where id = prod.id;
      insert into public.audit_events (actor, kind, detail)
        values (uid, 'product_price', jsonb_build_object('slug', prod.slug, 'from', prod.price_krw, 'to', proposed, 'series', p_series));
      changed := changed + 1;
    end if;
  end loop;
  if members = 0 then perform private.fail('CN_SERIES_EMPTY'); end if;
  if (select count(*) from jsonb_object_keys(p_expected)) <> members then perform private.fail('CN_STALE_PREVIEW'); end if;
  if changed > 0 then
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'series_prices', jsonb_build_object('series', p_series, 'members', members, 'changed', changed));
  end if;
  return changed;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on function public.catalog_sale(), public.studio_set_series(text, text[], text[]),
  public.studio_series_prices(text, jsonb, jsonb) from public, anon, authenticated, service_role;
-- Storefront: published products only, as before.
grant execute on function public.catalog_sale() to anon, authenticated;
-- Operators (each re-checks full Studio authorization in SQL).
grant execute on function public.studio_set_series(text, text[], text[]), public.studio_series_prices(text, jsonb, jsonb) to authenticated;
