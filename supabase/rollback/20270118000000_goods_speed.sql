-- Undoes migration 39 (supabase/migrations/20270118000000_goods_speed.sql). Not a migration: run by hand, once.
-- Five functions get the text they had in migrations 25, 37 and 38, the two helpers go. No row, file or permission changes.
begin;

create or replace function public.content_public(p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when i.shown = 'shown' then jsonb_build_object('key', i.key, 'shown', true, 'version', v.version, 'published_at', v.publish_at,
      'content', jsonb_set(v.content - 'checked', '{shared}', (v.content -> 'shared') - array['source_name', 'source_sha256', 'memo']), 'sort', i.sort, 'on_home', i.on_home, 'on_list', i.on_list)
      else jsonb_build_object('key', i.key, 'shown', false) end order by i.sort nulls last, i.key), '[]'::jsonb)
  from private.content_items i left join lateral private.content_current(i.kind, i.key) v on true
  where i.kind = p_kind and case when i.shown = 'shown' then i.builtin or v.id is not null else i.builtin end
    and (p_kind not in ('item', 'pdf') or private.goods_open(i.kind, i.key))
$$;

create or replace function private.media_used(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.shown = 'shown' and v.id is not null and v.content::text like '%' || p_id::text || '%' and private.goods_open(i.kind, i.key))
$$;

create or replace function public.media_public(p_ids text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'alt', m.alt, 'shared', m.shared_at is not null,
    'sizes', (select coalesce(jsonb_agg(k::integer order by k::integer), '[]'::jsonb) from jsonb_object_keys(m.paths) k where k <> 'original'))), '[]'::jsonb)
  from private.media_files m where m.id::text = any (string_to_array(left(p_ids, 4000), ',')) and private.media_used(m.id)
$$;

create or replace function public.media_share_plan(p_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with now as (select m.id, m.mime, m.paths, m.shared_at is not null as there, private.goods_picture(m.id) as open from private.media_files m where m.kind = 'image'),
    due as (select id, mime, paths, open from now where open is distinct from there order by open, id)
  select jsonb_build_object('left', (select count(*) from due), 'rows', coalesce((select jsonb_agg(to_jsonb(d)) from (select * from due limit least(greatest(coalesce(p_limit, 1), 1), 200)) d), '[]'::jsonb))
$$;

create or replace function public.studio_media()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(private.media_row(m) || jsonb_build_object('used', (select coalesce(jsonb_agg(distinct jsonb_build_object('kind', v.kind, 'key', v.key, 'state', case when v.state = 'draft' then 'draft' when v.publish_at > now() then 'scheduled' else 'public' end)), '[]'::jsonb)
      from private.content_versions v where v.content::text like '%' || m.id::text || '%' and (v.state in ('draft', 'scheduled') or v.id = (private.content_current(v.kind, v.key)).id))) order by m.created_at desc)
    from private.media_files m), '[]'::jsonb);
end $$;

drop function if exists private.pictures_named(boolean);
drop function if exists private.goods_open_items();

commit;
