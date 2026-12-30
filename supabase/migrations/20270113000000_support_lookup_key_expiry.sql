-- Migration 34: a lookup key can have a last day (docs/MCP.md, DEC-145).
--
-- Needs migration 33. Changes nothing visitors see and no key that exists: without a date a key works until it is stopped.
--
-- * An expired key is refused exactly like a stopped or an unknown one, at the next request, and the caller cannot tell which it was.
-- * An expired key no longer counts as one of the two that may work at once.

alter table private.mcp_keys add column expires_at timestamptz check (expires_at is null or expires_at > created_at);

create or replace function private.mcp_key_works(k private.mcp_keys)
returns boolean language sql stable set search_path = '' as $$ select k.revoked_at is null and (k.expires_at is null or k.expires_at > now()) $$;

-- As in migration 33, with the last day of the key.
create or replace function public.mcp_open(p_key text, p_tool text, p_slug text default null, p_locale text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  known integer;
  so_far integer;
  answer jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return private.mcp_refused('denied'); end if;
  select k.id into known from private.mcp_keys k where k.hash = p_key and private.mcp_key_works(k);
  if known is null then return private.mcp_refused('denied'); end if;
  if p_tool is null or p_tool not in ('connect', 'search_products', 'get_product_details', 'get_product_price', 'get_sale_status', 'get_purchase_info', 'get_policy', 'get_support_info') then
    return private.mcp_refused('unknown');
  end if;
  insert into private.mcp_minutes as m (slot, minute, n) values (extract(minute from now())::smallint, date_trunc('minute', now()), 1)
    on conflict (slot) do update set n = case when m.minute = excluded.minute then m.n + 1 else 1 end, minute = excluded.minute returning n into so_far;
  if so_far > 120 then return private.mcp_refused('limited'); end if;
  update private.mcp_keys set last_used_at = now() where id = known;
  insert into private.mcp_days as d (day, tool, n) values ((now() at time zone 'Asia/Seoul')::date, p_tool, 1) on conflict (day, tool) do update set n = d.n + 1;
  if p_tool = 'connect' then return jsonb_build_object('state', 'ok'); end if;
  answer := private.mcp_answer(p_tool, p_slug, p_locale, private.mcp_now());
  if answer ->> 'state' <> 'ok' then return private.mcp_refused(answer ->> 'state'); end if;
  return answer;
end $$;

create or replace function public.studio_mcp()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'note', note, 'restored_from', restored_from, 'at', created_at) order by id desc), '[]'::jsonb) from (select * from private.mcp_settings order by id desc limit 20) c),
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'at', created_at, 'last_used_at', last_used_at, 'revoked_at', revoked_at, 'expires_at', expires_at) order by id desc), '[]'::jsonb) from (select * from private.mcp_keys order by id desc limit 20) k),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'tool', tool, 'n', n) order by day desc, tool), '[]'::jsonb) from private.mcp_days where day > (now() at time zone 'Asia/Seoul')::date - 31),
    'refusals', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'n', n, 'last_at', last_at) order by kind), '[]'::jsonb) from private.mcp_refusals),
    'policies', (select coalesce(jsonb_agg(jsonb_build_object('slug', i.slug, 'locale', i.locale, 'version', i.version, 'effective_on', i.effective_on, 'in_force', i.effective_on <= private.seoul_day(now())) order by i.slug, i.locale), '[]'::jsonb) from public.policy_index() i),
    'check', (select jsonb_build_object('at', checked_at, 'rows', data) from private.mcp_price_checks order by id desc limit 1));
end $$;

-- p_days null: no last day. One name and one signature, so that the address of the function stays unambiguous.
drop function public.studio_mcp_key_add(text, text);
create function public.studio_mcp_key_add(p_hash text, p_label text, p_days integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  saved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('mcp_keys', 0));
  if p_days is not null and p_days not between 1 and 400 then perform private.fail('CN_MCP_INVALID'); end if;
  if (select count(*) from private.mcp_keys k where private.mcp_key_works(k)) >= 2 then perform private.fail('CN_MCP_KEYS'); end if;
  begin
    insert into private.mcp_keys (hash, label, actor, expires_at) values (p_hash, btrim(p_label), uid, now() + make_interval(days => p_days)) returning id into saved;
  exception when check_violation or unique_violation or not_null_violation then perform private.fail('CN_MCP_INVALID');
  end;
  insert into public.audit_events (actor, kind, detail) values (uid, 'mcp_key_added', jsonb_build_object('id', saved, 'days', p_days));
  return saved;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_mcp_key_add(text, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.studio_mcp_key_add(text, text, integer) to authenticated;
