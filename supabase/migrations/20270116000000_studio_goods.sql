-- Migration 37: goods registered in Studio alone (categories, series, products and the language editions of their PDFs).
--
-- Needs migrations 1–36. Publishes nothing and changes no page: the new kinds start empty.
--
-- * The versioned texts of migration 25 carry four more kinds. Drafts, planned publication, earlier versions, pictures and the
--   audit log work for them as for every other text:
--     category    a shelf section                               key: conversation
--     collection  a series: languages, sets, order              key: korean-conversation-en
--     item        one product that is sold on an outside store  key: korean-conversation-en-01  (its address is /products/<key>)
--     pdf         one language edition of a product's file      key: <item>--<language>, or <diary edition>--<language>
--   A Japanese edition of the diaries is 11 rows of kind pdf beside the diaries that exist; no product row is copied.
-- * None of them holds a file. `pages`, chosen page pictures, prices and the address of the outside store are all that is kept.
--   The own shop's conditions (price in KRW, an uploaded and checked PDF, a payment account) stay on public.products as they were.
-- * What must be right before visitors see it is checked here, on every way a version becomes public (goods_ready).
-- * source_name, source_sha256 and memo are for Studio: content_public never sends them.
-- Undo: supabase/rollback/20270116000000_studio_goods.sql.

create or replace function private.content_kinds()
returns text[] language sql immutable set search_path = '' as $$ select array['home', 'site', 'project', 'product', 'series', 'edition', 'colour', 'category', 'collection', 'item', 'pdf'] $$;

-- <item>--<language>. Null when the key has another shape.
create or replace function private.goods_parent(p_key text)
returns text language sql immutable set search_path = '' as $$ select substring(p_key from '^([a-z0-9]+(?:-[a-z0-9]+)*)--[a-z]{2}$') $$;
-- The diary editions whose products are rows of public.products.
create or replace function private.diary_edition(p_key text)
returns boolean language sql immutable set search_path = '' as $$ select p_key ~ '^(6month-undated|[1-5]year-(undated|dated-20[2-9][0-9](-20[2-9][0-9])?))$' $$;

create or replace function private.content_shown(p_kind text, p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i where i.kind = p_kind and i.key = p_key and i.shown = 'shown') and (private.content_current(p_kind, p_key)).id is not null
$$;

-- Whether visitors may know of it. An edition needs its product, a product needs an edition and, when it names one, its series.
create or replace function private.goods_open(p_kind text, p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'pdf' then private.diary_edition(private.goods_parent(p_key)) or private.goods_open('item', private.goods_parent(p_key))
    when 'item' then private.content_shown('item', p_key)
      and exists (select 1 from private.content_items e where e.kind = 'pdf' and private.goods_parent(e.key) = p_key and private.content_shown('pdf', e.key))
      and (coalesce((private.content_current('item', p_key)).content #>> '{shared,collection}', '') = '' or private.content_shown('collection', (private.content_current('item', p_key)).content #>> '{shared,collection}'))
    else true end
$$;

create or replace function public.content_public(p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when i.shown = 'shown' then jsonb_build_object('key', i.key, 'shown', true, 'version', v.version, 'published_at', v.publish_at,
      'content', jsonb_set(v.content - 'checked', '{shared}', (v.content -> 'shared') - array['source_name', 'source_sha256', 'memo']), 'sort', i.sort, 'on_home', i.on_home, 'on_list', i.on_list)
      else jsonb_build_object('key', i.key, 'shown', false) end order by i.sort nulls last, i.key), '[]'::jsonb)
  from private.content_items i left join lateral private.content_current(i.kind, i.key) v on true
  where i.kind = p_kind and case when i.shown = 'shown' then i.builtin or v.id is not null else i.builtin end
    and (p_kind not in ('item', 'pdf') or private.goods_open(i.kind, i.key))
$$;

-- A picture is public only while something a visitor may know of uses it.
create or replace function private.media_used(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.shown = 'shown' and v.id is not null and v.content::text like '%' || p_id::text || '%' and private.goods_open(i.kind, i.key))
$$;

-- What is still missing, as short codes; empty when it may be shown. lib/goods/check.ts says the same in the operator's words.
create or replace function private.goods_missing(p_kind text, p_key text, c jsonb)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  s jsonb := c -> 'shared';
  missing text[] := '{}';
  series jsonb;
  speaks text;
  pictures integer;
  parent text;
  n integer;
begin
  if p_kind = 'category' then
    if coalesce(c #>> '{ko,title}', '') = '' then missing := missing || 'title'::text; end if;
    if coalesce(s ->> 'shelf', '') not in ('books', 'diaries') then missing := missing || 'shelf'::text; end if;
  elsif p_kind = 'collection' then
    speaks := coalesce(s ->> 'explanation', '');
    if coalesce(c #>> array[case when speaks in ('ko', 'en', 'ja') then speaks else 'ko' end, 'title'], '') = '' then missing := missing || 'title'::text; end if;
    if coalesce(s ->> 'category', '') = '' then missing := missing || 'category'::text; end if;
    for n in 1..2 loop
      if coalesce(s ->> ('bundle' || n || '_url'), '') <> '' and (not private.offer_url_valid('gumroad', s ->> ('bundle' || n || '_url')) or coalesce((s ->> ('bundle' || n || '_count'))::integer, 0) < 2
         or coalesce((s ->> ('bundle' || n || '_price'))::integer, 0) < 1) then missing := missing || ('bundle' || n)::text; end if;
    end loop;
  elsif p_kind = 'item' then
    if p_key ~ '--' or p_key ~ '^(diary|bimoji|korean-handwriting|free)-' or private.diary_edition(p_key) or exists (select 1 from public.products p where p.slug = p_key) then missing := missing || 'key'::text; end if;
    if coalesce(s ->> 'collection', '') <> '' then
      select v.content -> 'shared' into series from private.content_current('collection', s ->> 'collection') v;
      if series is null then missing := missing || 'collection'::text; end if;
    elsif coalesce(s ->> 'category', '') = '' then missing := missing || 'category'::text; end if;
    speaks := coalesce(nullif(s ->> 'explanation', ''), series ->> 'explanation', '');
    -- A learning book is described in the language that explains it; anything else in every language it is shown in.
    if exists (select 1 from unnest(case when speaks in ('ko', 'en', 'ja') then array[speaks] else array['ko', 'en', 'ja'] end) l(code)
        where coalesce(c #>> array[l.code, 'title'], '') = '' or coalesce(c #>> array[l.code, 'summary'], '') = '') then missing := missing || 'text'::text; end if;
    if coalesce(s ->> 'cover_media', '') = '' then missing := missing || 'cover'::text; end if;
  elsif p_kind = 'pdf' then
    parent := private.goods_parent(p_key);
    if parent is null then missing := missing || 'key'::text;
    elsif not private.diary_edition(parent) and (private.content_current('item', parent)).id is null then missing := missing || 'item'::text; end if;
    pictures := jsonb_array_length(case when jsonb_typeof(s -> 'page_media') = 'array' then s -> 'page_media' else '[]'::jsonb end);
    if coalesce((s ->> 'pages')::integer, 0) < 1 then missing := missing || 'pages'::text; end if;
    if pictures < 1 then missing := missing || 'preview'::text;
    elsif jsonb_typeof(s -> 'page_numbers') is distinct from 'array' or jsonb_array_length(s -> 'page_numbers') <> pictures
      or exists (select 1 from jsonb_array_elements_text(s -> 'page_numbers') x(page) where x.page !~ '^[1-9][0-9]{0,3}$') then missing := missing || 'page_numbers'::text;
    elsif exists (select 1 from jsonb_array_elements_text(s -> 'page_numbers') x(page) where x.page::integer > coalesce((s ->> 'pages')::integer, 0)) then missing := missing || 'page_numbers'::text; end if;
    if (s -> 'original_ok') is distinct from 'true'::jsonb then missing := missing || 'original'::text; end if;
    if (s -> 'licence_ok') is distinct from 'true'::jsonb then missing := missing || 'licence'::text; end if;
    if coalesce(s ->> 'sale_state', '') = 'on_sale' then
      if not private.offer_url_valid('gumroad', coalesce(s ->> 'sale_url', '')) then missing := missing || 'sale_url'::text; end if;
      if jsonb_typeof(s -> 'price_minor') is distinct from 'number' then missing := missing || 'price'::text; end if;
      if (s -> 'sale_ok') is distinct from 'true'::jsonb then missing := missing || 'sale_ok'::text; end if;
    elsif coalesce(s ->> 'sale_state', '') not in ('stopped', 'ended') then missing := missing || 'sale_state'::text; end if;
  end if;
  return missing;
exception when invalid_text_representation or numeric_value_out_of_range then
  return array['number'];
end $$;

create or replace function private.goods_ready()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  missing text[];
begin
  if new.kind in ('category', 'collection', 'item', 'pdf') and new.state in ('scheduled', 'published') and (tg_op = 'INSERT' or old.state = 'draft') then
    missing := private.goods_missing(new.kind, new.key, new.content);
    if cardinality(missing) > 0 then
      raise exception using errcode = 'P0001', message = 'CN_GOODS_INCOMPLETE', detail = new.kind || '/' || new.key || ': ' || array_to_string(missing, ',');
    end if;
  end if;
  return new;
end $$;
create trigger content_versions_goods before insert or update on private.content_versions for each row execute function private.goods_ready();

-- Taking a product, an edition or a whole series back is one step, as for projects and products.
create or replace function public.studio_content_show(p_kind text, p_key text, p_builtin boolean, p_revision integer, p_shown text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  i private.content_items := private.content_item(p_kind, p_key, p_builtin, uid);
  was text := i.shown;
begin
  if p_shown is null or p_shown not in ('shown', 'hidden', 'archived') or p_kind not in ('project', 'product', 'category', 'collection', 'item', 'pdf') then
    perform private.fail('CN_CONTENT_INVALID');
  elsif p_revision is distinct from i.revision then
    perform private.fail('CN_CONTENT_STALE');
  end if;
  update private.content_items set shown = p_shown, revision = revision + 1, updated_at = now(), updated_by = uid where kind = p_kind and key = p_key returning * into i;
  insert into public.audit_events (actor, kind, detail) values (uid, 'content_shown', jsonb_build_object('kind', p_kind, 'key', p_key, 'from', was, 'to', p_shown));
  return to_jsonb(i) - 'updated_by';
end $$;

-- A new entry from the import screen. Refuses a key that exists in any state, so nothing registered before is ever replaced.
create or replace function public.studio_goods_new(p_kind text, p_key text, p_content jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_kind is null or p_kind not in ('category', 'collection', 'item', 'pdf') then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  perform pg_advisory_xact_lock(hashtext('goods:' || p_kind || ':' || coalesce(p_key, '')));
  if exists (select 1 from private.content_items where kind = p_kind and key = p_key) or p_kind = 'item' and exists (select 1 from public.products where slug = p_key) then
    perform private.fail('CN_GOODS_TAKEN');
  end if;
  return public.studio_content_start(p_kind, p_key, false, p_content, null);
end $$;

-- A product and its edition from one file, both or neither. rows: [{kind, key, content}].
create or replace function public.studio_goods_add(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
begin
  perform private.require_admin();
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 10 then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  for r in select x from jsonb_array_elements(p_rows) x loop
    perform public.studio_goods_new(r ->> 'kind', r ->> 'key', r -> 'content');
  end loop;
  return jsonb_array_length(p_rows);
end $$;

-- Drafts of several goods published together, all or none. rows: [{id, revision}].
create or replace function public.studio_goods_publish(p_rows jsonb, p_expected integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  r record;
  n integer := 0;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 or jsonb_array_length(p_rows) is distinct from p_expected
     or (select count(distinct x ->> 'id') from jsonb_array_elements(p_rows) x) <> jsonb_array_length(p_rows) then
    perform private.fail('CN_CONTENT_INVALID');
  end if;
  -- A series before its products, a product before its editions.
  for r in select (x ->> 'id')::uuid as id, (x ->> 'revision')::integer as revision, v.kind from jsonb_array_elements(p_rows) x left join private.content_versions v on v.id = (x ->> 'id')::uuid
      order by array_position(array['category', 'collection', 'item', 'pdf'], v.kind), v.key loop
    if r.kind is null or r.kind not in ('category', 'collection', 'item', 'pdf') then
      perform private.fail('CN_CONTENT_NOT_FOUND');
    end if;
    perform private.content_publish(private.content_open(r.id, r.revision, array['draft']), null, uid);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_goods_new(text, text, jsonb), public.studio_goods_add(jsonb), public.studio_goods_publish(jsonb, integer) from public, anon, authenticated, service_role;
grant execute on function public.studio_goods_new(text, text, jsonb), public.studio_goods_add(jsonb), public.studio_goods_publish(jsonb, integer) to authenticated;
