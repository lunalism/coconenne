-- Migration 39: what visitors may know of is found once for all goods, instead of again for every product and every picture (F04).
--
-- Three functions asked private.goods_open row by row, and that reads all editions each time. Their time grew with products times products
-- (public.content_public) or pictures times products times products (public.media_share_plan, public.media_public). public.studio_media read
-- every text again for every file. Measured on PostgreSQL 17 with 100 invented books of 7 pictures: 4 seconds for the pictures of one page.
-- * Every answer, argument and permission stays as it was (tests/goods-speed-db.test.ts compares them with the functions of migrations 25, 37 and 38).
-- * Functions only: no table, row, policy, bucket or file. Code from before it works on a database after it, and the other way round.
-- Needs migrations 37 and 38. Undo: supabase/rollback/20270118000000_goods_speed.sql.

-- private.goods_open('item', key) for all products together.
create or replace function private.goods_open_items()
returns table (key text) language sql stable security definer set search_path = '' as $$
  with live as materialized (
      select i.kind, i.key, v.content #>> '{shared,collection}' as collection from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
      where i.kind in ('collection', 'item', 'pdf') and i.shown = 'shown' and v.id is not null)
  select l.key from live l where l.kind = 'item' and l.key in (select private.goods_parent(p.key) from live p where p.kind = 'pdf')
    and (coalesce(l.collection, '') = '' or l.collection in (select c.key from live c where c.kind = 'collection'))
$$;

-- The pictures named in what visitors may know of now: of goods alone, or of every text.
create or replace function private.pictures_named(p_goods boolean)
returns table (id uuid) language sql stable security definer set search_path = '' as $$
  with items as materialized (select o.key from private.goods_open_items() o)
  select distinct m[1]::uuid from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    cross join lateral regexp_matches(v.content::text, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') m
  where i.shown = 'shown' and v.id is not null and (not p_goods or i.kind in ('category', 'collection', 'item', 'pdf'))
    and case i.kind when 'item' then i.key in (select key from items)
      when 'pdf' then private.diary_edition(private.goods_parent(i.key)) or private.goods_parent(i.key) in (select key from items) else true end
$$;

create or replace function public.content_public(p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when i.shown = 'shown' then jsonb_build_object('key', i.key, 'shown', true, 'version', v.version, 'published_at', v.publish_at,
      'content', jsonb_set(v.content - 'checked', '{shared}', (v.content -> 'shared') - array['source_name', 'source_sha256', 'memo']), 'sort', i.sort, 'on_home', i.on_home, 'on_list', i.on_list)
      else jsonb_build_object('key', i.key, 'shown', false) end order by i.sort nulls last, i.key), '[]'::jsonb)
  from private.content_items i left join lateral private.content_current(i.kind, i.key) v on true
  where i.kind = p_kind and case when i.shown = 'shown' then i.builtin or v.id is not null else i.builtin end
    and case p_kind when 'item' then i.key in (select o.key from private.goods_open_items() o)
      when 'pdf' then private.diary_edition(private.goods_parent(i.key)) or private.goods_parent(i.key) in (select o.key from private.goods_open_items() o) else true end
$$;

-- One picture: its name is looked for first, and only what names it is asked whether visitors may know of it.
create or replace function private.media_used(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.shown = 'shown' and v.id is not null and case when v.content::text like '%' || p_id::text || '%' then private.goods_open(i.kind, i.key) else false end)
$$;

create or replace function public.media_public(p_ids text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'alt', m.alt, 'shared', m.shared_at is not null,
    'sizes', (select coalesce(jsonb_agg(k::integer order by k::integer), '[]'::jsonb) from jsonb_object_keys(m.paths) k where k <> 'original'))), '[]'::jsonb)
  from private.media_files m where m.id::text = any (string_to_array(left(p_ids, 4000), ',')) and m.id in (select n.id from private.pictures_named(false) n)
$$;

create or replace function public.media_share_plan(p_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with shown as materialized (select n.id from private.pictures_named(true) n),
    now as (select m.id, m.mime, m.paths, m.shared_at is not null as there, s.id is not null as open from private.media_files m left join shown s on s.id = m.id where m.kind = 'image'),
    due as (select id, mime, paths, open from now where open is distinct from there order by open, id)
  select jsonb_build_object('left', (select count(*) from due), 'rows', coalesce((select jsonb_agg(to_jsonb(d)) from (select * from due limit least(greatest(coalesce(p_limit, 1), 1), 200)) d), '[]'::jsonb))
$$;

-- Studio's list of files with where each is used: every text is read once and its pictures are taken out of it.
create or replace function public.studio_media()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    with texts as materialized (
        select v.kind, v.key, v.content::text as body, case when v.state = 'draft' then 'draft' when v.publish_at > now() then 'scheduled' else 'public' end as state
        from private.content_versions v where v.state in ('draft', 'scheduled') or v.id = (private.content_current(v.kind, v.key)).id),
      named as (
        select n.id, jsonb_agg(distinct jsonb_build_object('kind', n.kind, 'key', n.key, 'state', n.state)) as used
        from (select m[1]::uuid as id, t.kind, t.key, t.state from texts t cross join lateral regexp_matches(t.body, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') m) n group by n.id)
    select jsonb_agg(private.media_row(m) || jsonb_build_object('used', coalesce(n.used, '[]'::jsonb)) order by m.created_at desc)
    from private.media_files m left join named n on n.id = m.id), '[]'::jsonb);
end $$;

revoke execute on function private.goods_open_items(), private.pictures_named(boolean) from public, anon, authenticated, service_role;
