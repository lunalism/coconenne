-- Product pictures sent to visitors straight from the storage (P4.12-FINAL, docs/IMAGES.md, DEC-161), and a third set for a series.
--
-- * Bucket shop-pictures: public, pictures only. p/…: the built-in products' pictures, sent by scripts/shop-pictures.mjs. media/<id>/…:
--   copies of pictures from the private bucket content-media, made by Studio when the product that shows them is public, and taken away
--   when it no longer is (lib/goods/share.ts). There is no policy on storage.objects for it: visitors can open a picture whose address
--   they know, but cannot list, send, change or delete anything.
-- * private.media_files.shared_at: whether that copy is there. Pages use the copy only then, and this site's own address otherwise.
-- * private.goods_missing knows three sets, and refuses the same address or the same volumes twice.
-- Only adds. The code before it works on a database after it. Undo: supabase/rollback/20270117000000_shop_pictures.sql.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('shop-pictures', 'shop-pictures', true, 4194304, array['image/avif', 'image/webp', 'image/jpeg', 'image/png']) on conflict (id) do nothing;

alter table private.media_files add column shared_at timestamptz;

-- Pictures of goods that are public now. Those of projects and texts keep their own address.
create or replace function private.goods_picture(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.kind in ('category', 'collection', 'item', 'pdf') and i.shown = 'shown' and v.id is not null and v.content::text like '%' || p_id::text || '%' and private.goods_open(i.kind, i.key))
$$;

-- What the public bucket should get and lose. For the server's own key only.
create or replace function public.media_share_plan(p_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with now as (select m.id, m.mime, m.paths, m.shared_at is not null as there, private.goods_picture(m.id) as open from private.media_files m where m.kind = 'image'),
    due as (select id, mime, paths, open from now where open is distinct from there order by open, id)
  select jsonb_build_object('left', (select count(*) from due), 'rows', coalesce((select jsonb_agg(to_jsonb(d)) from (select * from due limit least(greatest(coalesce(p_limit, 1), 1), 200)) d), '[]'::jsonb))
$$;
create or replace function public.media_shared(p_ids uuid[], p_shared boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if p_shared is null or coalesce(cardinality(p_ids), 0) not between 1 and 200 then
    perform private.fail('CN_MEDIA_INVALID');
  end if;
  update private.media_files set shared_at = case when p_shared then now() end where id = any (p_ids) and kind = 'image' and (shared_at is not null) is distinct from p_shared;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.audit_events (actor, kind, detail) values (null, 'media_shared', jsonb_build_object('count', n, 'shared', p_shared));
  end if;
  return n;
end $$;

create or replace function public.media_public(p_ids text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'alt', m.alt, 'shared', m.shared_at is not null,
    'sizes', (select coalesce(jsonb_agg(k::integer order by k::integer), '[]'::jsonb) from jsonb_object_keys(m.paths) k where k <> 'original'))), '[]'::jsonb)
  from private.media_files m where m.id::text = any (string_to_array(left(p_ids, 4000), ',')) and private.media_used(m.id)
$$;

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
  first integer;
  size integer;
  urls text[] := '{}';
  ranges text[] := '{}';
begin
  if p_kind = 'category' then
    if coalesce(c #>> '{ko,title}', '') = '' then missing := missing || 'title'::text; end if;
    if coalesce(s ->> 'shelf', '') not in ('books', 'diaries') then missing := missing || 'shelf'::text; end if;
  elsif p_kind = 'collection' then
    speaks := coalesce(s ->> 'explanation', '');
    if coalesce(c #>> array[case when speaks in ('ko', 'en', 'ja') then speaks else 'ko' end, 'title'], '') = '' then missing := missing || 'title'::text; end if;
    if coalesce(s ->> 'category', '') = '' then missing := missing || 'category'::text; end if;
    for n in 1..3 loop
      if coalesce(s ->> ('bundle' || n || '_url'), '') = '' then continue; end if;
      first := coalesce(nullif((s ->> ('bundle' || n || '_from'))::integer, 0), 1);
      size := coalesce((s ->> ('bundle' || n || '_count'))::integer, 0);
      -- One address or one range twice would sell the same thing under two prices.
      if not private.offer_url_valid('gumroad', s ->> ('bundle' || n || '_url')) or size < 2 or coalesce((s ->> ('bundle' || n || '_price'))::integer, 0) < 1
         or (s ->> ('bundle' || n || '_url')) = any (urls) or (first || '+' || size) = any (ranges) then missing := missing || ('bundle' || n)::text; end if;
      urls := urls || (s ->> ('bundle' || n || '_url')); ranges := ranges || (first || '+' || size);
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

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.media_share_plan(integer), public.media_shared(uuid[], boolean) from public, anon, authenticated, service_role;
grant execute on function public.media_share_plan(integer), public.media_shared(uuid[], boolean) to service_role;
