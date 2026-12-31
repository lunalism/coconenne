-- Undoes migration 37 (supabase/migrations/20270116000000_studio_goods.sql). Not a migration: run by hand, once, in one transaction,
-- together with a deployment of the site from before that migration.
--
-- Nothing is deleted. Every category, series, product and edition registered in Studio is put away first, so none of it can be
-- read through the restored functions; its versions and pictures stay in the tables, and applying migration 37 again brings
-- them back (each is then shown again by hand in Studio).
begin;

update private.content_items set shown = 'archived', revision = revision + 1, updated_at = now() where kind in ('category', 'collection', 'item', 'pdf') and shown <> 'archived';
insert into public.audit_events (actor, kind, detail) values (null, 'content_shown', jsonb_build_object('rollback', '20270116000000_studio_goods'));

drop function public.studio_goods_publish(jsonb, integer);
drop function public.studio_goods_add(jsonb);
drop function public.studio_goods_new(text, text, jsonb);
drop trigger content_versions_goods on private.content_versions;
drop function private.goods_ready();
drop function private.goods_missing(text, text, jsonb);

create or replace function public.content_public(p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when i.shown = 'shown' then jsonb_build_object('key', i.key, 'shown', true, 'version', v.version, 'published_at', v.publish_at,
      'content', v.content - 'checked', 'sort', i.sort, 'on_home', i.on_home, 'on_list', i.on_list) else jsonb_build_object('key', i.key, 'shown', false) end order by i.sort nulls last, i.key), '[]'::jsonb)
  from private.content_items i left join lateral private.content_current(i.kind, i.key) v on true
  where i.kind = p_kind and case when i.shown = 'shown' then i.builtin or v.id is not null else i.builtin end
$$;

create or replace function private.media_used(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.content_items i cross join lateral private.content_current(i.kind, i.key) v
    where i.shown = 'shown' and v.id is not null and v.content::text like '%' || p_id::text || '%')
$$;

create or replace function public.studio_content_show(p_kind text, p_key text, p_builtin boolean, p_revision integer, p_shown text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  i private.content_items := private.content_item(p_kind, p_key, p_builtin, uid);
  was text := i.shown;
begin
  if p_shown is null or p_shown not in ('shown', 'hidden', 'archived') or p_kind not in ('project', 'product') then
    perform private.fail('CN_CONTENT_INVALID');
  elsif p_revision is distinct from i.revision then
    perform private.fail('CN_CONTENT_STALE');
  end if;
  update private.content_items set shown = p_shown, revision = revision + 1, updated_at = now(), updated_by = uid where kind = p_kind and key = p_key returning * into i;
  insert into public.audit_events (actor, kind, detail) values (uid, 'content_shown', jsonb_build_object('kind', p_kind, 'key', p_key, 'from', was, 'to', p_shown));
  return to_jsonb(i) - 'updated_by';
end $$;

create or replace function private.content_kinds()
returns text[] language sql immutable set search_path = '' as $$ select array['home', 'site', 'project', 'product', 'series', 'edition', 'colour'] $$;

drop function private.goods_open(text, text);
drop function private.content_shown(text, text);
drop function private.goods_parent(text);
drop function private.diary_edition(text);

commit;
