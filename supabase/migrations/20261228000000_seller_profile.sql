-- Migration 18: seller details for the policy pages (English names, closed days, privacy contacts) and a save history.
--
-- Applies on top of migration 9 and edits none of the earlier files. Existing values stay exactly as saved; every new
-- field starts empty and nothing about it is shown until the owner saves it in Studio → 설정 → 판매자·고객지원.
--
-- * Seven new public display fields: business_name_en, representative_en, address_en, closed_days, privacy_officer,
--   privacy_email, privacy_phone. Saving is publishing, as before: the form asks for a confirmation first.
-- * public.seller_info() returns them too (every field it returns is public by design).
-- * The save accepts the ten earlier keys alone (the site version deployed before this migration) or all seventeen; a
--   key that is left out keeps its value, so the migration and the new site version can go live in either order.
-- * private.seller_history: what each save changed, before and after, readable by operators only. The audit log keeps
--   naming fields only.
-- * Phone numbers: 050x numbers are accepted; a number made only of zeros (the form's example) is refused.

create or replace function private.seller_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
    'support_phone', 'support_email', 'support_hours', 'confirmation_timing',
    'business_name_en', 'representative_en', 'address_en', 'closed_days', 'privacy_officer', 'privacy_email', 'privacy_phone']
$$;

create or replace function private.seller_phone_valid(p_value text)
returns boolean language sql immutable set search_path = '' as $$
  select p_value ~ '^(0[0-9]{1,3}-[0-9]{3,4}-[0-9]{4}|1[0-9]{3}-[0-9]{4})$' and p_value !~ '^[01][0-9]*(-0+)+$'
$$;

-- As migration 9 for the ten earlier keys, except the phone rule above.
create or replace function private.seller_field_valid(p_key text, p_value text)
returns boolean language sql immutable set search_path = '' as $$
  select p_value is null or (
    p_value = regexp_replace(btrim(p_value), '\s+', ' ', 'g')
    and length(p_value) >= 1
    and p_value !~ '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]'
    and coalesce(case p_key
      when 'business_name' then length(p_value) <= 100
      when 'representative' then length(p_value) <= 60
      when 'business_number' then p_value ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$'
      when 'address' then length(p_value) <= 200
      when 'mail_order_number' then length(p_value) <= 60 and p_value ~ '[0-9]' and p_value ~ '^[0-9A-Za-z가-힣() .-]+$'
      when 'registration_authority' then length(p_value) <= 60
      when 'support_phone' then private.seller_phone_valid(p_value)
      when 'support_email' then length(p_value) <= 254 and p_value ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$'
      when 'support_hours' then length(p_value) <= 200
      when 'confirmation_timing' then length(p_value) <= 200
      when 'business_name_en' then length(p_value) <= 100 and p_value !~ '[가-힣]'
      when 'representative_en' then length(p_value) <= 60 and p_value !~ '[가-힣]'
      when 'address_en' then length(p_value) <= 200 and p_value !~ '[가-힣]'
      when 'closed_days' then length(p_value) <= 200
      when 'privacy_officer' then length(p_value) <= 60
      when 'privacy_email' then length(p_value) <= 254 and p_value ~ '^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$'
      when 'privacy_phone' then private.seller_phone_valid(p_value)
    end, false)
  )
$$;

alter table private.seller_settings
  add column business_name_en text check (private.seller_field_valid('business_name_en', business_name_en)),
  add column representative_en text check (private.seller_field_valid('representative_en', representative_en)),
  add column address_en text check (private.seller_field_valid('address_en', address_en)),
  add column closed_days text check (private.seller_field_valid('closed_days', closed_days)),
  add column privacy_officer text check (private.seller_field_valid('privacy_officer', privacy_officer)),
  add column privacy_email text check (private.seller_field_valid('privacy_email', privacy_email)),
  add column privacy_phone text check (private.seller_field_valid('privacy_phone', privacy_phone));

create table private.seller_history (
  revision integer primary key,
  changed text[] not null,
  before jsonb not null,
  after jsonb not null,
  saved_at timestamptz not null default now(),
  saved_by uuid
);
revoke all on private.seller_history from public, anon, authenticated, service_role;
create trigger seller_history_immutable before update or delete on private.seller_history
  for each row execute function private.forbid_change();

drop function public.seller_info();
create function public.seller_info()
returns table (business_name text, representative text, business_number text, address text, mail_order_number text,
  registration_authority text, support_phone text, support_email text, support_hours text, confirmation_timing text,
  business_name_en text, representative_en text, address_en text, closed_days text, privacy_officer text, privacy_email text, privacy_phone text)
language sql stable security definer set search_path = '' as $$
  select s.business_name, s.representative, s.business_number, s.address, s.mail_order_number, s.registration_authority,
    s.support_phone, s.support_email, s.support_hours, s.confirmation_timing,
    s.business_name_en, s.representative_en, s.address_en, s.closed_days, s.privacy_officer, s.privacy_email, s.privacy_phone
  from private.seller_settings s where s.id
$$;

-- The seventeen display fields of a settings row as one object (null when unset).
create or replace function private.seller_values(s private.seller_settings)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_object_agg(k, to_jsonb(s) -> k) from unnest(private.seller_keys()) k
$$;

create or replace function public.studio_seller_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s private.seller_settings;
begin
  perform private.require_admin();
  select * into s from private.seller_settings where id;
  return jsonb_build_object('values', private.seller_values(s), 'revision', coalesce(s.revision, 0), 'updated_at', s.updated_at);
end $$;

create or replace function public.studio_seller_settings_save(p_values jsonb, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  keys text[] := private.seller_keys();
  k text;
  cur private.seller_settings;
  old_values jsonb;
  next_values jsonb;
  changed text[];
  next_revision integer;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_values) key where not key = any (keys))
     or not p_values ?& keys[1:10]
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
  old_values := private.seller_values(cur);
  next_values := old_values || p_values;
  select array_agg(key order by n) into changed
    from unnest(keys) with ordinality as u(key, n) where (old_values ->> key) is distinct from (next_values ->> key);
  if changed is null then
    return jsonb_build_object('revision', cur.revision, 'changed', '[]'::jsonb);
  end if;
  update private.seller_settings set
    business_name = next_values ->> 'business_name', representative = next_values ->> 'representative',
    business_number = next_values ->> 'business_number', address = next_values ->> 'address',
    mail_order_number = next_values ->> 'mail_order_number', registration_authority = next_values ->> 'registration_authority',
    support_phone = next_values ->> 'support_phone', support_email = next_values ->> 'support_email',
    support_hours = next_values ->> 'support_hours', confirmation_timing = next_values ->> 'confirmation_timing',
    business_name_en = next_values ->> 'business_name_en', representative_en = next_values ->> 'representative_en',
    address_en = next_values ->> 'address_en', closed_days = next_values ->> 'closed_days',
    privacy_officer = next_values ->> 'privacy_officer', privacy_email = next_values ->> 'privacy_email',
    privacy_phone = next_values ->> 'privacy_phone',
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id
    returning revision into next_revision;
  insert into private.seller_history (revision, changed, before, after, saved_by) values (next_revision, changed,
    (select jsonb_object_agg(c, old_values -> c) from unnest(changed) c),
    (select jsonb_object_agg(c, next_values -> c) from unnest(changed) c), uid);
  insert into public.audit_events (actor, kind, detail)
    values (uid, 'seller_settings_updated', jsonb_build_object('fields', to_jsonb(changed), 'revision', next_revision));
  return jsonb_build_object('revision', next_revision, 'changed', to_jsonb(changed));
end $$;

-- Newest first. Saves made before this migration have no row (only their audit entry).
create or replace function public.studio_seller_history(p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('revision', h.revision, 'changed', to_jsonb(h.changed), 'before', h.before,
      'after', h.after, 'saved_at', h.saved_at) order by h.revision desc)
    from (select * from private.seller_history order by revision desc limit least(greatest(coalesce(p_limit, 20), 1), 100)) h), '[]'::jsonb);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.seller_info(), public.studio_seller_history(integer) from public, anon, authenticated, service_role;
grant execute on function public.seller_info() to anon, authenticated;
grant execute on function public.studio_seller_history(integer) to authenticated;
