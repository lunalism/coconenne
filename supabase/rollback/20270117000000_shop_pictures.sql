-- Undoes migration 38 (supabase/migrations/20270117000000_shop_pictures.sql). Not a migration: run by hand, once, in one transaction.
-- Usually not needed: COCONENNE_PICTURES=static stops the use of the bucket without touching the database.
--
-- No picture is deleted. Copies in the bucket shop-pictures stay there; the bucket is closed to visitors first, and pages go back to this
-- site's own addresses. A series that has a third set keeps it in its versions, unseen.
begin;

update storage.buckets set public = false where id = 'shop-pictures';
insert into public.audit_events (actor, kind, detail) values (null, 'media_shared', jsonb_build_object('rollback', '20270117000000_shop_pictures'));

create or replace function public.media_public(p_ids text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'alt', m.alt,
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

drop function public.media_shared(uuid[], boolean);
drop function public.media_share_plan(integer);
drop function private.goods_picture(uuid);
alter table private.media_files drop column shared_at;
revoke execute on all functions in schema private from public, anon, authenticated;

commit;
