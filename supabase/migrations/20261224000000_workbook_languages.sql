-- Migration 14: workbook language metadata (DEC-072).
--
-- A handwriting workbook may state two separate facts: the language it teaches (target_language) and the language
-- its explanations and instructions are written in (explanation_language). Both are optional codes from one small,
-- extensible vocabulary (public.product_languages; a new language is one inserted row, never a new category).
-- Only workbook-kind products carry them. They are set only by an operator, product by product or for a reviewed
-- selection (studio_set_product_language); nothing is inferred from titles.
--
-- Writes no product rows: every existing product keeps both values null (미설정) until an operator sets them. The
-- owner has confirmed that the 12 monthly workbooks teach Japanese with Korean explanations; those values are
-- entered in Studio after this migration (docs/SUPABASE_SETUP.md §1.12), where the exact products and values are
-- previewed and audited, not backfilled here. The free Japanese workbook is not a product row (a fixed page,
-- lib/catalog.ts), so these columns do not apply to it.
-- Requires migration 13 only for ordering.

create table public.product_languages (
  code text primary key check (code ~ '^[a-z]{2,3}$'),
  name text not null check (name = btrim(name) and length(name) between 1 and 40),
  sort_order integer not null default 1000 check (sort_order between 0 and 100000)
);
alter table public.product_languages enable row level security;
revoke all on public.product_languages from anon, authenticated;
-- Names are public catalog vocabulary (like category names); no API role writes them.
grant select on public.product_languages to anon, authenticated;
create policy product_languages_read on public.product_languages for select to anon, authenticated using (true);

insert into public.product_languages (code, name, sort_order) values
  ('ja', '일본어', 1), ('en', '영어', 2), ('fr', '프랑스어', 3), ('de', '독일어', 4), ('es', '스페인어', 5), ('ko', '한국어', 6)
on conflict (code) do nothing;

alter table public.products
  add column target_language text references public.product_languages (code) on delete restrict,
  add column explanation_language text references public.product_languages (code) on delete restrict;

-- Languages belong to workbooks only. A product that carries them cannot move to another kind of category until
-- they are cleared (nothing is dropped silently).
create or replace function private.product_languages_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.target_language is not null or new.explanation_language is not null)
     and (select kind from public.product_categories where id = new.category_id) <> 'workbook' then
    raise exception 'CN_LANGUAGE_NOT_WORKBOOK' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger products_languages_guard before insert or update of target_language, explanation_language, category_id on public.products
  for each row execute function private.product_languages_guard();

-- Sets one language field ('target' or 'explanation') of exactly the named products to one value (a vocabulary
-- code, or null to clear it). Full Studio authorization. Products are locked in a fixed order (by id); each is
-- handled on its own. Returns one row per slug, in the order given: 'changed' (with the previous value),
-- 'already', 'not_workbook' or 'not_found'. An unknown code or field refuses the whole call. Repeating is safe.
-- Never touches status, price, series, files or orders.
create or replace function public.studio_set_product_language(p_slugs text[], p_field text, p_code text)
returns table (slug text, outcome text, previous text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_admin();
  v_slug text;
  prod record;
  current text;
begin
  if p_field is null or p_field not in ('target', 'explanation') then
    perform private.fail('CN_LANGUAGE_INVALID');
  end if;
  if p_code is not null and not exists (select 1 from public.product_languages l where l.code = p_code) then
    perform private.fail('CN_LANGUAGE_INVALID');
  end if;
  if p_slugs is null or cardinality(p_slugs) not between 1 and 300 or array_position(p_slugs, null) is not null
     or (select count(distinct s) from unnest(p_slugs) s) <> cardinality(p_slugs) then
    perform private.fail('CN_BATCH_INVALID');
  end if;
  perform 1 from public.products p where p.slug = any(p_slugs) order by p.id for update;
  foreach v_slug in array p_slugs loop
    select p.id, p.target_language, p.explanation_language, c.kind into prod
      from public.products p join public.product_categories c on c.id = p.category_id where p.slug = v_slug;
    if not found then
      slug := v_slug; outcome := 'not_found'; previous := null; return next; continue;
    end if;
    current := case p_field when 'target' then prod.target_language else prod.explanation_language end;
    previous := current;
    if prod.kind <> 'workbook' then
      slug := v_slug; outcome := 'not_workbook'; return next; continue;
    end if;
    if current is not distinct from p_code then
      slug := v_slug; outcome := 'already'; return next; continue;
    end if;
    if p_field = 'target' then
      update public.products set target_language = p_code where id = prod.id;
    else
      update public.products set explanation_language = p_code where id = prod.id;
    end if;
    insert into public.audit_events (actor, kind, detail)
      values (uid, 'product_language', jsonb_build_object('slug', v_slug, 'field', p_field, 'from', current, 'to', p_code));
    slug := v_slug; outcome := 'changed'; return next;
  end loop;
end $$;

revoke execute on function public.studio_set_product_language(text[], text, text) from public, anon, authenticated, service_role;
revoke execute on function private.product_languages_guard() from public, anon, authenticated, service_role;
grant execute on function public.studio_set_product_language(text[], text, text) to authenticated;
