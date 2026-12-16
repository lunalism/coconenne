-- COCONENNE migration 17: storefront language publication, edited in Studio → 설정 → 언어 관리 (DEC-086).
--
-- Applies on top of migrations 1–15 and edits none of them. It uses only objects from those migrations
-- (private.fail, private.require_admin, public.is_admin, public.audit_events, auth.users, public.profiles) and
-- nothing from migration 16 (refund settlement, feature/refund-management): the two touch no common table,
-- function, trigger or audit kind, so they can be applied in either order. The file is named after 16 so the
-- repository's file order stays 16 → 17 once both branches are merged (docs/SUPABASE_SETUP.md §1.14).
--
-- What it stores: one row per storefront language with a publication switch. Nothing else. A language being
-- public decides only whether its storefront pages (/en, /ja …) are open to everyone. It never changes a product,
-- price, currency, order, consent record, download or library entry; product publication stays separate.
--
-- 1. private.storefront_locales: no Data API privilege at all.
--    * Korean ('ko') is the default language: its row exists and is always published (check constraint and
--      guard trigger: it can be neither unpublished nor deleted).
--    * English ('en') and Japanese ('ja') start unpublished. A language the application adds later needs no
--      migration: until it has a row it is unpublished; the first Studio change inserts its row.
--    * revision counts changes; updated_at / updated_by record the last one (operator user id).
-- 2. public.storefront_locale_publication(): (locale, published) for everyone, read by the storefront.
--    Stable SQL, so PostgREST also answers it with GET.
-- 3. public.studio_storefront_locales() and public.studio_storefront_locale_set(text, boolean, integer):
--    full Studio authorization (private.require_admin: grant + registered aal2 MFA session, re-checked in SQL).
--    The set function locks the row, refuses a stale revision (someone changed it since the page was loaded),
--    writes nothing when the value is unchanged, and appends one audit_events row per change
--    ('locale_published' / 'locale_unpublished', with before, after and revision).
-- No real data appears in this file.

-- ---------------------------------------------------------------------------
-- 1. Table and guards
-- ---------------------------------------------------------------------------

-- Language codes as the application spells them: 'en', 'ja', 'zh-Hans', 'pt-BR' (BCP 47 language + optional subtag).
create or replace function private.storefront_locale_valid(p_locale text)
returns boolean language sql immutable set search_path = '' as $$
  select p_locale is not null and p_locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'
$$;

create table private.storefront_locales (
  locale text primary key check (private.storefront_locale_valid(locale)),
  published boolean not null default false,
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint storefront_locales_default_published check (locale <> 'ko' or published)
);

insert into private.storefront_locales (locale, published) values ('ko', true), ('en', false), ('ja', false);

revoke all on private.storefront_locales from public, anon, authenticated, service_role;

-- The default language's row cannot be removed (the check constraint already keeps it published).
create or replace function private.storefront_locales_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and old.locale = 'ko' then
    perform private.fail('CN_LOCALE_DEFAULT');
  end if;
  if tg_op = 'TRUNCATE' then
    perform private.fail('CN_LOCALE_DEFAULT');
  end if;
  return coalesce(old, new);
end $$;

create trigger storefront_locales_guard before delete on private.storefront_locales
  for each row execute function private.storefront_locales_guard();
create trigger storefront_locales_no_truncate before truncate on private.storefront_locales
  for each statement execute function private.storefront_locales_guard();

-- ---------------------------------------------------------------------------
-- 2. Public read
-- ---------------------------------------------------------------------------

create or replace function public.storefront_locale_publication()
returns table (locale text, published boolean)
language sql stable security definer set search_path = '' as $$
  select l.locale, l.published from private.storefront_locales l order by l.locale
$$;

-- ---------------------------------------------------------------------------
-- 3. Studio read and change (full Studio authorization)
-- ---------------------------------------------------------------------------

-- Every row with its last change: when, and by whom (profile name and account email, each null when unknown;
-- never filled from the other). Operators only.
create or replace function public.studio_storefront_locales()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'locale', l.locale, 'published', l.published, 'revision', l.revision, 'updated_at', l.updated_at,
      'updated_by', case when l.updated_by is null then null else jsonb_build_object(
        'id', l.updated_by, 'name', p.display_name, 'email', u.email) end)
      order by l.locale)
    from private.storefront_locales l
    left join public.profiles p on p.id = l.updated_by
    left join auth.users u on u.id = l.updated_by), '[]'::jsonb);
end $$;

-- Publishes or unpublishes one language. p_revision is the revision the Studio page showed (0 for a language
-- without a row). Returns {locale, published, revision, changed}. Errors: CN_LOCALE_INVALID (bad code or value),
-- CN_LOCALE_DEFAULT (Korean), CN_LOCALE_STALE (changed since loaded), CN_ADMIN_REQUIRED (not an MFA operator).
create or replace function public.studio_storefront_locale_set(p_locale text, p_published boolean, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  cur private.storefront_locales;
  next_revision integer;
begin
  if not private.storefront_locale_valid(p_locale) or p_published is null or p_revision is null or p_revision < 0 then
    perform private.fail('CN_LOCALE_INVALID');
  end if;
  if p_locale = 'ko' then
    perform private.fail('CN_LOCALE_DEFAULT');
  end if;
  insert into private.storefront_locales (locale) values (p_locale) on conflict (locale) do nothing;
  select * into cur from private.storefront_locales where locale = p_locale for update;
  if p_revision <> cur.revision then
    perform private.fail('CN_LOCALE_STALE');
  end if;
  if cur.published = p_published then
    return jsonb_build_object('locale', cur.locale, 'published', cur.published, 'revision', cur.revision, 'changed', false);
  end if;
  update private.storefront_locales
    set published = p_published, revision = revision + 1, updated_at = now(), updated_by = uid
    where locale = p_locale
    returning revision into next_revision;
  insert into public.audit_events (actor, kind, detail) values (uid,
    case when p_published then 'locale_published' else 'locale_unpublished' end,
    jsonb_build_object('locale', p_locale, 'before', cur.published, 'after', p_published, 'revision', next_revision));
  return jsonb_build_object('locale', p_locale, 'published', p_published, 'revision', next_revision, 'changed', true);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on function private.storefront_locale_valid(text), private.storefront_locales_guard()
  from public, anon, authenticated, service_role;
revoke execute on function public.storefront_locale_publication(), public.studio_storefront_locales(),
  public.studio_storefront_locale_set(text, boolean, integer)
  from public, anon, authenticated, service_role;
-- Storefront: which languages are public, for everyone.
grant execute on function public.storefront_locale_publication() to anon, authenticated;
-- Operators (each re-checks full Studio authorization in SQL).
grant execute on function public.studio_storefront_locales(), public.studio_storefront_locale_set(text, boolean, integer)
  to authenticated;
