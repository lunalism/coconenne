-- Migration 15: who downloaded, how often, and the download activity timeline — Studio → 다운로드 (DEC-082).
--
-- Why a migration: a customer's email exists only in auth.users, which no API role can read; search, per-customer
-- totals and the timeline must cover every matching record, not one loaded page; and a "PDF 저장" click has no record
-- today. Contents:
--   private.studio_download_scope   one filter for everything below (no API role may execute it)
--   studio_download_attempts        one page of attempts with the order's customer (name, email) and the matching total
--   studio_download_customers       per-customer totals (distinct orders, attempts, verified full receipts, latest
--                                   verified receipt), one page of customers, and the overall totals
--   studio_download_activity        one page of download events in time order, with counts per event kind
--   download_save_events (table)    client-reported "PDF 저장" clicks; written only by record_download_save
--   record_download_save            the customer's browser reports one click on 'PDF 저장' for its own verified attempt
--
-- Filter: attempt created_at in the Asia/Seoul date range, optional product, result (verified | pending | unverified,
-- the dashboard's categories: pending = issued/transferring not yet expired; unverified = failed, ambiguous or
-- expired), free-text search over the customer's name, email and the order number (case-insensitive substring,
-- wildcards escaped), and an optional customer. The timeline shows every event of the attempts in that scope.
--
-- Events (no event is copied; request and receipt are read from download_attempts, the authoritative record):
--   request  파일 받기 요청   download_attempts.created_at — an authenticated, authorized request reached the server
--                             and issue_download created the single-use attempt (server record)
--   receipt  파일 수신 완료   download_attempts.received_at of a receipt_verified attempt — finish_download matched the
--                             full byte length and SHA-256 (server verified)
--   save     PDF 저장 클릭    download_save_events.reported_at — the browser reported that the customer pressed
--                             'PDF 저장' (client reported; it does not show that a file was stored on a disk)
-- Counting is unchanged: one attempt per request, one receipt per receipt_verified attempt. A save click creates no
-- attempt, touches no order or attempt, and plays no part in refund eligibility (which reads orders and attempts only).
-- Save clicks exist only from the release of tracking; there is no history before it and none is invented.
--
-- Save-click reporting (record_download_save): the caller must be the signed-in customer (private.require_user,
-- Google sign-in, session not signed out), the attempt must be theirs, from this same session (the received file only
-- exists in that browser tab), and receipt_verified. p_event is a random id per click: a retry of the same click
-- is recorded once (unique attempt + event); separate clicks are separate rows; at most 50 per attempt. Stored: ids
-- and the time only — no file bytes, URLs, tokens, IP address or device data.
--
-- Identity: the customer is the order's owner (orders.user_id). Name: profiles.display_name (set at sign-up from the
-- Google profile); email: auth.users.email. Either may be null and is returned as null — the screen says so; nothing is
-- invented. Security definer is needed to read auth.users; every Studio function refuses anyone who is not a fully
-- verified operator (public.is_admin(): grant + aal2 + registered Studio session) before reading anything, and only
-- `authenticated` may execute them. All functions fix search_path = ''.
--
-- Writes: only record_download_save, and only into download_save_events. No existing table, row, policy or function
-- changes. Apply after migration 14 (it uses tables of migration 1, private.require_user/session_id of migrations 1–2
-- and public.is_admin() of migration 3). Rollback: drop the six functions and the table (SUPABASE_SETUP §1.13); the
-- downloads screen then falls back to the list without customer identity, and save reports are ignored.

create or replace function private.studio_download_scope(
  p_from date, p_to date, p_product text, p_result text, p_search text, p_customer uuid)
returns table (attempt_id uuid, order_id uuid, order_number text, title text, state text,
  created_at timestamptz, expires_at timestamptz, received_at timestamptz,
  customer_id uuid, customer_name text, customer_email text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  range_start timestamptz;
  range_end timestamptz;
  v_product uuid;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'CN_ADMIN_REQUIRED';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  if p_result is not null and p_result not in ('verified', 'pending', 'unverified') then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if v_search is not null and length(v_search) > 100 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if p_product is not null then
    select p.id into v_product from public.products p where p.slug = p_product;
    if v_product is null then
      raise exception using errcode = 'P0001', message = 'CN_PRODUCT_NOT_FOUND';
    end if;
  end if;
  range_start := p_from::timestamp at time zone 'Asia/Seoul';
  range_end := (p_to + 1)::timestamp at time zone 'Asia/Seoul';
  if v_search is not null then
    v_pattern := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
    select a.id, o.id, o.order_number, o.title_snapshot, a.state, a.created_at, a.expires_at, a.received_at,
      o.user_id, nullif(btrim(pr.display_name), ''), nullif(btrim(u.email), '')
    from public.download_attempts a
    join public.orders o on o.id = a.order_id
    left join public.profiles pr on pr.id = o.user_id
    left join auth.users u on u.id = o.user_id
    where a.created_at >= range_start and a.created_at < range_end
      and (v_product is null or o.product_id = v_product)
      and (p_customer is null or o.user_id = p_customer)
      and (p_result is null
        or (p_result = 'verified' and a.state = 'receipt_verified')
        or (p_result = 'pending' and a.state in ('issued', 'transferring') and a.expires_at > now())
        or (p_result = 'unverified' and (a.state in ('failed', 'ambiguous')
          or (a.state in ('issued', 'transferring') and a.expires_at <= now()))))
      and (v_search is null
        or o.order_number ilike v_pattern escape '\'
        or pr.display_name ilike v_pattern escape '\'
        or u.email ilike v_pattern escape '\');
end $$;

-- One page of attempts (newest first unless p_ascending), each with its order's customer, and the matching total.
create or replace function public.studio_download_attempts(
  p_from date, p_to date, p_product text default null, p_result text default null, p_search text default null,
  p_customer uuid default null, p_ascending boolean default false, p_offset integer default 0, p_limit integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'CN_ADMIN_REQUIRED';
  end if;
  if p_offset is null or p_limit is null or p_offset < 0 or p_offset > 250000 or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'CN_PAGE_INVALID';
  end if;
  with scope as (
    select * from private.studio_download_scope(p_from, p_to, p_product, p_result, p_search, p_customer)
  ),
  page as (
    select * from scope s
    order by (case when p_ascending then s.created_at end) asc, s.created_at desc,
      (case when p_ascending then s.attempt_id end) asc, s.attempt_id desc
    offset p_offset limit p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from scope),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.attempt_id, 'order_number', g.order_number, 'title', g.title, 'state', g.state,
        'created_at', g.created_at, 'expires_at', g.expires_at, 'received_at', g.received_at,
        'customer', jsonb_build_object('id', g.customer_id, 'name', g.customer_name, 'email', g.customer_email))
      order by (case when p_ascending then g.created_at end) asc, g.created_at desc,
        (case when p_ascending then g.attempt_id end) asc, g.attempt_id desc) from page g), '[]'::jsonb))
  into result;
  return result;
end $$;

-- Per-customer totals over the same filters: distinct orders, attempts, verified full receipts, latest verified
-- receipt and latest attempt; customers ordered by their latest attempt. `totals` covers every matching attempt.
create or replace function public.studio_download_customers(
  p_from date, p_to date, p_product text default null, p_result text default null, p_search text default null,
  p_customer uuid default null, p_offset integer default 0, p_limit integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'CN_ADMIN_REQUIRED';
  end if;
  if p_offset is null or p_limit is null or p_offset < 0 or p_offset > 250000 or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'CN_PAGE_INVALID';
  end if;
  with scope as (
    select * from private.studio_download_scope(p_from, p_to, p_product, p_result, p_search, p_customer)
  ),
  customers as (
    select s.customer_id, max(s.customer_name) as name, max(s.customer_email) as email,
      count(distinct s.order_id) as orders, count(*) as attempts,
      count(*) filter (where s.state = 'receipt_verified') as verified,
      max(s.received_at) as last_received_at, max(s.created_at) as last_attempt_at
    from scope s group by s.customer_id
  ),
  page as (
    select * from customers c order by c.last_attempt_at desc, c.customer_id offset p_offset limit p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from customers),
    'totals', (select jsonb_build_object('customers', (select count(*) from customers), 'orders', count(distinct s.order_id),
      'attempts', count(*), 'verified', count(*) filter (where s.state = 'receipt_verified')) from scope s),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.customer_id, 'name', g.name, 'email', g.email, 'orders', g.orders, 'attempts', g.attempts,
        'verified', g.verified, 'last_received_at', g.last_received_at, 'last_attempt_at', g.last_attempt_at)
      order by g.last_attempt_at desc, g.customer_id) from page g), '[]'::jsonb))
  into result;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- PDF 저장 clicks (client reported). Append-only; no API role may read or write the table directly.
-- ---------------------------------------------------------------------------
create table public.download_save_events (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.download_attempts(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  client_event uuid not null,
  reported_at timestamptz not null default now(),
  constraint download_save_events_once unique (attempt_id, client_event)
);
create index download_save_events_attempt on public.download_save_events (attempt_id, reported_at);
alter table public.download_save_events enable row level security;
revoke all on public.download_save_events from public, anon, authenticated, service_role;

create or replace function private.download_save_events_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'CN_APPEND_ONLY';
end $$;
create trigger download_save_events_append_only before update or delete on public.download_save_events
  for each row execute function private.download_save_events_append_only();

-- Returns true when the click is recorded (or was already recorded under the same p_event), false past the cap.
create or replace function public.record_download_save(p_attempt uuid, p_event uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  sid uuid := private.session_id();
  a public.download_attempts;
begin
  if p_attempt is null or p_event is null then
    perform private.fail('CN_ATTEMPT_NOT_FOUND');
  end if;
  select * into a from public.download_attempts d where d.id = p_attempt and d.user_id = uid for share;
  if not found then
    perform private.fail('CN_ATTEMPT_NOT_FOUND');
  end if;
  if a.session_id <> sid then
    perform private.fail('CN_ATTEMPT_OTHER_SESSION', '42501');
  end if;
  if a.state <> 'receipt_verified' then
    perform private.fail('CN_RECEIPT_REQUIRED');
  end if;
  if exists (select 1 from public.download_save_events e where e.attempt_id = a.id and e.client_event = p_event) then
    return true; -- a retry of the same click
  end if;
  if (select count(*) from public.download_save_events e where e.attempt_id = a.id) >= 50 then
    return false;
  end if;
  insert into public.download_save_events (attempt_id, order_id, user_id, client_event)
    values (a.id, a.order_id, uid, p_event)
    on conflict (attempt_id, client_event) do nothing;
  return true;
end $$;

-- One page of download events of the attempts in scope, in time order (oldest first unless p_ascending is false),
-- with the number of events of each kind over the whole scope.
create or replace function public.studio_download_activity(
  p_from date, p_to date, p_product text default null, p_result text default null, p_search text default null,
  p_customer uuid default null, p_ascending boolean default true, p_offset integer default 0, p_limit integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'CN_ADMIN_REQUIRED';
  end if;
  if p_offset is null or p_limit is null or p_offset < 0 or p_offset > 250000 or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'CN_PAGE_INVALID';
  end if;
  with scope as (
    select * from private.studio_download_scope(p_from, p_to, p_product, p_result, p_search, p_customer)
  ),
  events as (
    select 'request'::text as kind, 1 as rank, s.attempt_id as event_id, s.created_at as at, s.* from scope s
    union all
    select 'receipt', 2, s.attempt_id, s.received_at, s.* from scope s where s.state = 'receipt_verified' and s.received_at is not null
    union all
    select 'save', 3, e.id, e.reported_at, s.* from scope s join public.download_save_events e on e.attempt_id = s.attempt_id
  ),
  page as (
    select * from events v
    order by (case when p_ascending then v.at end) asc, v.at desc, (case when p_ascending then v.rank end) asc, v.rank desc,
      (case when p_ascending then v.event_id end) asc, v.event_id desc
    offset p_offset limit p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from events),
    'counts', (select jsonb_build_object('events', count(*), 'requests', count(*) filter (where v.kind = 'request'),
      'receipts', count(*) filter (where v.kind = 'receipt'), 'saves', count(*) filter (where v.kind = 'save')) from events v),
    'saves_since', (select min(e.reported_at) from public.download_save_events e),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'kind', g.kind, 'id', g.event_id, 'at', g.at, 'attempt_id', g.attempt_id, 'order_number', g.order_number, 'title', g.title,
        'state', g.state, 'expires_at', g.expires_at,
        'customer', jsonb_build_object('id', g.customer_id, 'name', g.customer_name, 'email', g.customer_email))
      order by (case when p_ascending then g.at end) asc, g.at desc, (case when p_ascending then g.rank end) asc, g.rank desc,
        (case when p_ascending then g.event_id end) asc, g.event_id desc) from page g), '[]'::jsonb))
  into result;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges: helpers are private; the Studio readers and record_download_save are for signed-in callers only, and
-- check the caller inside (operators, or the attempt's own customer and session).
-- ---------------------------------------------------------------------------
revoke execute on function private.studio_download_scope(date, date, text, text, text, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.download_save_events_append_only() from public, anon, authenticated, service_role;
revoke execute on function public.record_download_save(uuid, uuid),
  public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.record_download_save(uuid, uuid),
  public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer)
  to authenticated;
revoke execute on function public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer),
  public.studio_download_customers(date, date, text, text, text, uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer),
  public.studio_download_customers(date, date, text, text, text, uuid, integer, integer)
  to authenticated;
