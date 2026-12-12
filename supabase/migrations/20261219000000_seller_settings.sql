-- COCONENNE migration 9: seller and customer-support details, edited in Studio → 설정 → 판매자·고객지원.
-- Applies on top of migrations 1–8. Adds one private settings row, a public read of the display fields
-- and two operator functions. It does not touch products, prices, payment accounts, consent documents,
-- consent records or orders: saving these details never publishes, activates or rewrites anything.
--
-- 1. private.seller_settings: exactly one row (id = true), every value NULL until the owner saves real
--    details in Studio. Values are stored in canonical form (trimmed, single spaces, formatted numbers);
--    check constraints apply the same rules as the save function. No Data API privilege at all.
--    revision, updated_at and updated_by are internal and never returned by the public read.
-- 2. public.seller_info(): the ten display fields only, for anon and authenticated (footer, purchase and
--    order pages). Every field it returns is public by design.
-- 3. public.studio_seller_settings() and public.studio_seller_settings_save(jsonb, integer): full Studio
--    authorization (private.require_admin: grant + registered aal2 session). The save takes all ten
--    fields as one jsonb object (string or null each), refuses unknown or missing keys, validates every
--    value, refuses a stale revision (another save happened since the form was loaded) and audits the
--    changed field NAMES only, never the values.
-- No real seller data appears in this file.

-- ---------------------------------------------------------------------------
-- 1. Settings row and validation
-- ---------------------------------------------------------------------------

create or replace function private.seller_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
    'support_phone', 'support_email', 'support_hours', 'confirmation_timing']
$$;

-- True when p_value is NULL (unset) or a canonical, valid value for p_key. Mirrors lib/commerce/seller.ts.
create or replace function private.seller_field_valid(p_key text, p_value text)
returns boolean language sql immutable set search_path = '' as $$
  select p_value is null or (
    p_value = regexp_replace(btrim(p_value), '\s+', ' ', 'g')
    and length(p_value) >= 1
    and p_value !~ '[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]'
    and coalesce(case p_key
      when 'business_name' then length(p_value) <= 100
      when 'representative' then length(p_value) <= 60
      when 'business_number' then p_value ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$'
      when 'address' then length(p_value) <= 200
      when 'mail_order_number' then length(p_value) <= 60 and p_value ~ '[0-9]' and p_value ~ '^[0-9A-Za-z가-힣() .-]+$'
      when 'registration_authority' then length(p_value) <= 60
      when 'support_phone' then p_value ~ '^(0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}|1[0-9]{3}-[0-9]{4})$'
      when 'support_email' then length(p_value) <= 254 and p_value ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$'
      when 'support_hours' then length(p_value) <= 200
      when 'confirmation_timing' then length(p_value) <= 200
    end, false)
  )
$$;

create table private.seller_settings (
  id boolean primary key default true check (id),
  business_name text check (private.seller_field_valid('business_name', business_name)),
  representative text check (private.seller_field_valid('representative', representative)),
  business_number text check (private.seller_field_valid('business_number', business_number)),
  address text check (private.seller_field_valid('address', address)),
  mail_order_number text check (private.seller_field_valid('mail_order_number', mail_order_number)),
  registration_authority text check (private.seller_field_valid('registration_authority', registration_authority)),
  support_phone text check (private.seller_field_valid('support_phone', support_phone)),
  support_email text check (private.seller_field_valid('support_email', support_email)),
  support_hours text check (private.seller_field_valid('support_hours', support_hours)),
  confirmation_timing text check (private.seller_field_valid('confirmation_timing', confirmation_timing)),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- The one row, empty: nothing is shown as seller information until the owner saves it in Studio.
insert into private.seller_settings (id) values (true);

revoke all on private.seller_settings from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Public read: display fields only
-- ---------------------------------------------------------------------------

create or replace function public.seller_info()
returns table (business_name text, representative text, business_number text, address text, mail_order_number text,
  registration_authority text, support_phone text, support_email text, support_hours text, confirmation_timing text)
language sql stable security definer set search_path = '' as $$
  select s.business_name, s.representative, s.business_number, s.address, s.mail_order_number, s.registration_authority,
    s.support_phone, s.support_email, s.support_hours, s.confirmation_timing
  from private.seller_settings s where s.id
$$;

-- ---------------------------------------------------------------------------
-- 3. Studio read and save (full Studio authorization)
-- ---------------------------------------------------------------------------

create or replace function public.studio_seller_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s private.seller_settings;
begin
  perform private.require_admin();
  select * into s from private.seller_settings where id;
  return jsonb_build_object(
    'values', jsonb_build_object('business_name', s.business_name, 'representative', s.representative,
      'business_number', s.business_number, 'address', s.address, 'mail_order_number', s.mail_order_number,
      'registration_authority', s.registration_authority, 'support_phone', s.support_phone, 'support_email', s.support_email,
      'support_hours', s.support_hours, 'confirmation_timing', s.confirmation_timing),
    'revision', coalesce(s.revision, 0),
    'updated_at', s.updated_at);
end $$;

-- Saves all ten fields at once. p_revision is the revision the form was loaded with. Returns
-- {revision, changed: [field names]}; an identical save changes nothing and writes no audit row.
create or replace function public.studio_seller_settings_save(p_values jsonb, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  keys text[] := private.seller_keys();
  k text;
  cur private.seller_settings;
  changed text[];
  next_revision integer;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object'
     or (select coalesce(array_agg(key order by key), '{}') from jsonb_object_keys(p_values) key)
        is distinct from (select array_agg(x order by x) from unnest(keys) x)
     or exists (select 1 from jsonb_each(p_values) e where jsonb_typeof(e.value) not in ('string', 'null')) then
    perform private.fail('CN_SELLER_FIELDS');
  end if;
  foreach k in array keys loop
    if not private.seller_field_valid(k, p_values ->> k) then
      perform private.fail('CN_SELLER_INVALID');
    end if;
  end loop;
  select * into cur from private.seller_settings where id for update;
  if not found then
    insert into private.seller_settings (id) values (true) returning * into cur;
  end if;
  if p_revision is distinct from cur.revision then
    perform private.fail('CN_SELLER_STALE');
  end if;
  select array_agg(key order by n) into changed
    from unnest(keys) with ordinality as u(key, n)
    where (to_jsonb(cur) ->> key) is distinct from (p_values ->> key);
  if changed is null then
    return jsonb_build_object('revision', cur.revision, 'changed', '[]'::jsonb);
  end if;
  update private.seller_settings set
    business_name = p_values ->> 'business_name', representative = p_values ->> 'representative',
    business_number = p_values ->> 'business_number', address = p_values ->> 'address',
    mail_order_number = p_values ->> 'mail_order_number', registration_authority = p_values ->> 'registration_authority',
    support_phone = p_values ->> 'support_phone', support_email = p_values ->> 'support_email',
    support_hours = p_values ->> 'support_hours', confirmation_timing = p_values ->> 'confirmation_timing',
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id
    returning revision into next_revision;
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'seller_settings_updated', jsonb_build_object('fields', to_jsonb(changed), 'revision', next_revision));
  return jsonb_build_object('revision', next_revision, 'changed', to_jsonb(changed));
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.seller_info(), public.studio_seller_settings(), public.studio_seller_settings_save(jsonb, integer)
  from public, anon, authenticated, service_role;
-- Storefront: the display fields, for everyone.
grant execute on function public.seller_info() to anon, authenticated;
-- Operators (each re-checks full Studio authorization in SQL).
grant execute on function public.studio_seller_settings(), public.studio_seller_settings_save(jsonb, integer) to authenticated;
