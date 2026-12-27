-- Migration 24: selling on outside platforms (Gumroad first), and switches that stop new orders and new members here.
--
-- Needs every earlier migration. Changes nothing by itself: both new switches start ON, as the site works today. The owner
-- turns them off in Studio → 설정 → 사이트 운영 when the site moves to outside sales.
--
-- * Products keep their ids, prices, files and purchase history. An offer only says where a product can be bought.
-- * Every colour of a diary is already its own product, so an offer needs no separate option id. A platform where the
--   colours are versions of one page uses that page's address with its documented version parameter.
-- * An address is shown to visitors only after it was checked (link_state = 'ok'); changing it needs a new check.
-- * Only https addresses on the platform's own hosts are stored. The site and this table apply the same rule.
-- * No customer data: nobody's visit, name or purchase on the platform is recorded.

create table private.sales_platforms (
  code text primary key check (code ~ '^[a-z][a-z0-9]{1,19}$'),
  name text not null,
  hosts text[] not null check (cardinality(hosts) > 0),
  enabled boolean not null default false
);
insert into private.sales_platforms (code, name, hosts, enabled) values
  ('gumroad', 'Gumroad', array['gumroad.com'], true),
  ('booth', 'BOOTH', array['booth.pm'], false),
  ('etsy', 'Etsy', array['etsy.com'], false),
  ('kmong', '크몽', array['kmong.com'], false);

create or replace function private.offer_url_valid(p_platform text, p_url text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_url) <= 500 and p_url ~ '^https://[a-z0-9.-]+/[A-Za-z0-9/_.~%-]+(\?[A-Za-z0-9_.~%+&=-]+)?$' and p_url !~ '\.\.'
    and exists (select 1 from private.sales_platforms p, unnest(p.hosts) h
      where p.code = p_platform and p.enabled and (split_part(p_url, '/', 3) = h or split_part(p_url, '/', 3) like '%.' || h))
    -- Gumroad: a product page, with nothing but the documented version choice after it.
    and (p_platform <> 'gumroad' or p_url ~ '^https://([a-z0-9-]+\.)?gumroad\.com/l/[A-Za-z0-9_-]{1,100}(\?variant=[A-Za-z0-9_.~%+-]{1,200})?$'), false)
$$;

create table private.external_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  platform text not null references private.sales_platforms (code),
  -- 'all': every language that has no offer of its own.
  locale text not null check (locale in ('all', 'ko', 'en', 'ja')),
  url text not null,
  -- The platform's own id of the product, for sales figures later. Never shown.
  external_ref text check (external_ref is null or external_ref ~ '^[A-Za-z0-9_=.-]{1,100}$'),
  price_mode text not null default 'at_seller' check (price_mode in ('exact', 'from', 'about', 'at_seller', 'hidden')),
  -- In the currency's smallest unit: 990 is US$9.90, 10000 is ₩10,000.
  price_minor integer check (price_minor is null or price_minor between 1 and 100000000),
  currency text check (currency is null or currency in ('KRW', 'USD', 'JPY', 'EUR')),
  button_label text check (button_label is null or (length(button_label) between 1 and 40 and button_label !~ '[[:cntrl:]<>]')),
  state text not null default 'preparing' check (state in ('on_sale', 'preparing', 'stopped')),
  visible boolean not null default true,
  sort_order integer not null default 100 check (sort_order between 0 and 100000),
  link_state text not null default 'unchecked' check (link_state in ('unchecked', 'ok', 'problem')),
  link_note text check (link_note is null or link_note ~ '^[a-z0-9_]{1,40}$'),
  checked_at timestamptz,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, locale, platform),
  constraint external_offers_price check ((price_mode in ('exact', 'from', 'about')) = (price_minor is not null) and (price_minor is null) = (currency is null)),
  constraint external_offers_checked check ((link_state = 'unchecked') = (checked_at is null))
);
create trigger external_offers_touch before update on private.external_offers for each row execute function private.touch_updated_at();

-- What a visitor may know: checked offers on sale, and that a sale has stopped. An address with a problem is simply absent.
create or replace function public.external_sale()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'platform', o.platform, 'locale', o.locale, 'state', o.state,
      'url', case when o.state = 'on_sale' then o.url end, 'price_mode', o.price_mode, 'price_minor', o.price_minor, 'currency', o.currency, 'button_label', o.button_label)
      order by o.sort_order, o.platform, p.slug), '[]'::jsonb)
  from private.external_offers o join public.products p on p.id = o.product_id
  where p.status = 'published' and o.visible
    and ((o.state = 'on_sale' and o.link_state = 'ok' and private.offer_url_valid(o.platform, o.url)) or o.state = 'stopped')
$$;

create or replace function public.studio_external_offers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'platforms', (select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'hosts', to_jsonb(hosts), 'enabled', enabled) order by enabled desc, code) from private.sales_platforms),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'title', p.title, 'status', p.status, 'category', c.code, 'series', p.series, 'colour', p.colour,
        'duration_months', p.duration_months, 'dated', p.dated, 'year_from', p.year_from, 'year_to', p.year_to, 'price_krw', p.price_krw) order by p.sort_order, p.slug), '[]'::jsonb)
      from public.products p join public.product_categories c on c.id = p.category_id where p.status <> 'archived'),
    'offers', (select coalesce(jsonb_agg(to_jsonb(o) - 'product_id' || jsonb_build_object('slug', p.slug) order by p.sort_order, p.slug, o.locale), '[]'::jsonb)
      from private.external_offers o join public.products p on p.id = o.product_id));
end $$;

-- Saves one offer. p_revision 0 adds it; otherwise it must be the revision the form was opened with.
create or replace function public.studio_external_offer_save(p_slug text, p_platform text, p_locale text, p_revision integer, p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod uuid;
  old private.external_offers;
  saved private.external_offers;
begin
  select id into prod from public.products where slug = p_slug;
  if prod is null then perform private.fail('CN_PRODUCT_UNAVAILABLE'); end if;
  if not private.offer_url_valid(p_platform, p_values ->> 'url') then perform private.fail('CN_OFFER_URL'); end if;
  perform pg_advisory_xact_lock(hashtextextended('offer:' || prod::text, 0));
  select * into old from private.external_offers where product_id = prod and platform = p_platform and locale = p_locale;
  if coalesce(old.revision, 0) is distinct from p_revision then perform private.fail('CN_OFFER_STALE'); end if;
  begin
    insert into private.external_offers as o (product_id, platform, locale, url, external_ref, price_mode, price_minor, currency, button_label, state, visible, sort_order)
    values (prod, p_platform, p_locale, p_values ->> 'url', p_values ->> 'external_ref', coalesce(p_values ->> 'price_mode', 'at_seller'), (p_values ->> 'price_minor')::integer,
      p_values ->> 'currency', p_values ->> 'button_label', coalesce(p_values ->> 'state', 'preparing'), coalesce((p_values ->> 'visible')::boolean, true), coalesce((p_values ->> 'sort_order')::integer, 100))
    on conflict (product_id, locale, platform) do update set url = excluded.url, external_ref = excluded.external_ref, price_mode = excluded.price_mode, price_minor = excluded.price_minor,
      currency = excluded.currency, button_label = excluded.button_label, state = excluded.state, visible = excluded.visible, sort_order = excluded.sort_order, revision = o.revision + 1,
      link_state = case when o.url = excluded.url then o.link_state else 'unchecked' end, link_note = case when o.url = excluded.url then o.link_note end,
      checked_at = case when o.url = excluded.url then o.checked_at end
    returning * into saved;
  exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    perform private.fail('CN_OFFER_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_offer_saved', jsonb_build_object('slug', p_slug, 'platform', p_platform, 'locale', p_locale,
    'state', saved.state, 'url_changed', old.url is distinct from saved.url));
  return jsonb_build_object('id', saved.id, 'revision', saved.revision, 'link_state', saved.link_state);
end $$;

-- The result of looking at the address: by the site's server, or by the operator who opened it. Only for the address that was checked.
create or replace function public.studio_external_offer_checked(p_id uuid, p_url text, p_ok boolean, p_note text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  prod text;
begin
  if p_ok is null or p_note is null or p_note !~ '^[a-z0-9_]{1,40}$' then perform private.fail('CN_OFFER_INVALID'); end if;
  update private.external_offers o set link_state = case when p_ok then 'ok' else 'problem' end, link_note = p_note, checked_at = now()
    where o.id = p_id and o.url = p_url returning (select slug from public.products where id = o.product_id) into prod;
  if prod is null then perform private.fail('CN_OFFER_STALE'); end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_offer_checked', jsonb_build_object('slug', prod, 'ok', p_ok, 'note', p_note));
  return true;
end $$;

create or replace function public.studio_external_offer_remove(p_id uuid, p_revision integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  gone private.external_offers;
begin
  delete from private.external_offers where id = p_id and revision = p_revision returning * into gone;
  if gone.id is null then perform private.fail('CN_OFFER_STALE'); end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'external_offer_removed', jsonb_build_object('slug', (select slug from public.products where id = gone.product_id),
    'platform', gone.platform, 'locale', gone.locale, 'url', gone.url));
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- New orders and new members: closed here as well, not only in the pages
-- ---------------------------------------------------------------------------

alter table private.feature_switches drop constraint feature_switches_name_check;
alter table private.feature_switches add constraint feature_switches_name_check
  check (name in ('account_closure', 'retention_destruction', 'card_sandbox', 'card_live', 'own_orders', 'new_members'));
insert into private.feature_switches (name, enabled) values ('own_orders', true), ('new_members', true);

-- Any way of adding an order, bank transfer or card, ends here. Existing orders are not touched by it.
create or replace function private.orders_open()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.feature_on('own_orders') then perform private.fail('CN_ORDERS_CLOSED'); end if;
  return new;
end $$;
create trigger orders_open before insert on public.orders for each row execute function private.orders_open();

-- May the signed-in person use an account here? With new members closed: operators, anyone with an order, and anyone who
-- was a member before it closed.
create or replace function public.member_admitted()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
begin
  return private.feature_on('new_members')
    or exists (select 1 from public.admin_grants g where g.user_id = uid and g.revoked_at is null)
    or exists (select 1 from public.orders o where o.user_id = uid)
    or exists (select 1 from auth.users u join private.feature_switches f on f.name = 'new_members' where u.id = uid and u.created_at < f.changed_at);
end $$;

-- For Supabase Auth's “Before User Created” hook: refuses to create the account at all. Works only once the owner selects it
-- in the Supabase dashboard; member_admitted() covers the time before that.
create or replace function public.before_user_created(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if private.feature_on('new_members') then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'CN_MEMBERS_CLOSED'));
end $$;

create table private.site_settings (
  id boolean primary key default true check (id),
  -- The company that runs the servers, when it is not the one the site recognises by itself.
  hosting_provider text check (hosting_provider is null or (length(hosting_provider) between 2 and 80 and hosting_provider !~ '[[:cntrl:]<>]')),
  updated_at timestamptz not null default now()
);
insert into private.site_settings default values;

create or replace function public.site_public()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('hosting_provider', (select hosting_provider from private.site_settings))
$$;

-- The site settings page, and how many earlier customers there are. Counts only: no names, addresses or order numbers.
create or replace function public.studio_site()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'hosting_provider', (select hosting_provider from private.site_settings),
    'switches', (select jsonb_object_agg(name, jsonb_build_object('enabled', enabled, 'changed_at', changed_at)) from private.feature_switches where name in ('own_orders', 'new_members')),
    'products', jsonb_build_object('published', (select count(*) from public.products where status = 'published'), 'draft', (select count(*) from public.products where status = 'draft')),
    'earlier', jsonb_build_object(
      'members', (select count(*) from auth.users), 'operators', (select count(*) from public.admin_grants where revoked_at is null),
      'buyers', (select count(distinct user_id) from public.orders where status in ('paid', 'refund_requested')),
      'paid', (select count(*) from public.orders where status = 'paid'), 'unpaid', (select count(*) from public.orders where status = 'awaiting_payment'),
      'refunding', (select count(*) from public.orders where status = 'refund_requested'), 'orders', (select count(*) from public.orders)),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('at', occurred_at, 'kind', kind) order by id desc), '[]'::jsonb)
      from (select id, occurred_at, kind from public.audit_events where order_id is null order by id desc limit 8) a));
end $$;

create or replace function public.studio_site_switch(p_name text, p_on boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_on is null or p_name is null or p_name not in ('own_orders', 'new_members') then perform private.fail('CN_SWITCH_INVALID'); end if;
  update private.feature_switches set enabled = p_on, changed_at = now() where name = p_name and enabled <> p_on;
  if found then insert into public.audit_events (actor, kind, detail) values (uid, 'site_switch', jsonb_build_object('name', p_name, 'on', p_on)); end if;
  return p_on;
end $$;

create or replace function public.studio_site_save(p_hosting_provider text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  begin
    update private.site_settings set hosting_provider = nullif(btrim(p_hosting_provider), ''), updated_at = now() where id;
  exception when check_violation then perform private.fail('CN_SITE_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'site_settings_saved', jsonb_build_object('fields', jsonb_build_array('hosting_provider')));
  return true;
end $$;

revoke all on private.sales_platforms, private.external_offers, private.site_settings from public, anon, authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.external_sale(), public.studio_external_offers(), public.studio_external_offer_save(text, text, text, integer, jsonb),
  public.studio_external_offer_checked(uuid, text, boolean, text), public.studio_external_offer_remove(uuid, integer), public.member_admitted(), public.before_user_created(jsonb),
  public.site_public(), public.studio_site(), public.studio_site_switch(text, boolean), public.studio_site_save(text) from public, anon, authenticated, service_role;
grant execute on function public.external_sale(), public.site_public() to anon, authenticated;
grant execute on function public.studio_external_offers(), public.studio_external_offer_save(text, text, text, integer, jsonb),
  public.studio_external_offer_checked(uuid, text, boolean, text), public.studio_external_offer_remove(uuid, integer), public.member_admitted(),
  public.studio_site(), public.studio_site_switch(text, boolean), public.studio_site_save(text) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.before_user_created(jsonb) to supabase_auth_admin;
  end if;
end $$;
