-- Migration 20: statutory refund deadlines, the Korean business-day calendar, and no refusal of a valid withdrawal.
--
-- Deadline (Act on the Consumer Protection in Electronic Commerce, art. 18(2)): the price is returned within three
-- business days. For digital content, and for anything not supplied, the period runs from the day of the withdrawal
-- (items 2 and 3), whether it is a change of mind (art. 17(1)) or content that differs from its description (17(3)).
-- The first day is not counted (Civil Act art. 157), and days are Asia/Seoul calendar days. What differs by request:
--   withdrawal     change of mind before a verified receipt: always owed, counted from the request
--   nonconformity  a reported defect: counted from the request too, but owed only if the report is accepted ("conditional")
--   closure        a deposit confirmed after the account was closed: counted from the closure
--   message        a request received by message from a closed account: counted from when the message arrived
--
-- Calendar: Saturdays, Sundays and the holidays in private.holidays are not business days. Source: the yearly almanac
-- (월력요항) published by the Korea AeroSpace Administration and KASI's calendar data (astro.kasi.re.kr), read
-- 2026-12-27. A year counts only when it is marked official. For a year that is preliminary or missing, only weekends
-- are skipped: the computed deadline can then be too early, never too late, and it is marked as not certain.
-- Temporary holidays are added by the operator in Studio. Forgetting one also makes a deadline early, never late.
--
-- Refusal: a change-of-mind request made before the first verified receipt cannot be rejected by any function or
-- update (private.refund_requests_guard). Eligibility was fixed when the request was made: receipts_at_request never
-- changes, and finish_download verifies nothing while a refund is open.

create table private.holiday_years (
  year integer primary key check (year between 2026 and 2100),
  status text not null check (status in ('official', 'preliminary')),
  source text not null check (length(source) between 1 and 200),
  checked_on date not null
);
create table private.holidays (
  day date primary key,
  name text not null check (name = btrim(name) and length(name) between 1 and 60),
  kind text not null check (kind in ('public', 'substitute', 'temporary')),
  added_at timestamptz not null default now(),
  added_by uuid
);
revoke all on private.holiday_years, private.holidays from public, anon, authenticated, service_role;

insert into private.holiday_years (year, status, source, checked_on) values
  (2026, 'official', '2026년 월력요항 · 노동절과 제헌절은 2026년 공휴일 법령 개정 반영', '2026-12-27'),
  (2027, 'official', '2027년 월력요항 (우주항공청 2026-06-29 발표) · 한국천문연구원 달력자료', '2026-12-27'),
  (2028, 'preliminary', '한국천문연구원 달력자료 (공식 월력요항 발표 전 자료)', '2026-12-27');

insert into private.holidays (day, name, kind) values
  ('2026-01-01', '1월 1일', 'public'), ('2026-02-16', '설날 연휴', 'public'), ('2026-02-17', '설날', 'public'), ('2026-02-18', '설날 연휴', 'public'),
  ('2026-03-01', '3·1절', 'public'), ('2026-03-02', '3·1절 대체공휴일', 'substitute'), ('2026-05-01', '노동절', 'public'), ('2026-05-05', '어린이날', 'public'),
  ('2026-05-24', '부처님오신날', 'public'), ('2026-05-25', '부처님오신날 대체공휴일', 'substitute'), ('2026-06-03', '전국동시지방선거', 'public'),
  ('2026-06-06', '현충일', 'public'), ('2026-07-17', '제헌절', 'public'), ('2026-08-15', '광복절', 'public'), ('2026-08-17', '광복절 대체공휴일', 'substitute'),
  ('2026-09-24', '추석 연휴', 'public'), ('2026-09-25', '추석', 'public'), ('2026-09-26', '추석 연휴', 'public'), ('2026-10-03', '개천절', 'public'),
  ('2026-10-05', '개천절 대체공휴일', 'substitute'), ('2026-10-09', '한글날', 'public'), ('2026-12-25', '기독탄신일', 'public'),
  ('2027-01-01', '1월 1일', 'public'), ('2027-02-06', '설날 연휴', 'public'), ('2027-02-07', '설날', 'public'), ('2027-02-08', '설날 연휴', 'public'),
  ('2027-02-09', '설날 대체공휴일', 'substitute'), ('2027-03-01', '3·1절', 'public'), ('2027-05-01', '노동절', 'public'),
  ('2027-05-03', '노동절 대체공휴일', 'substitute'), ('2027-05-05', '어린이날', 'public'), ('2027-05-13', '부처님오신날', 'public'),
  ('2027-06-06', '현충일', 'public'), ('2027-07-17', '제헌절', 'public'), ('2027-07-19', '제헌절 대체공휴일', 'substitute'),
  ('2027-08-15', '광복절', 'public'), ('2027-08-16', '광복절 대체공휴일', 'substitute'), ('2027-09-14', '추석 연휴', 'public'),
  ('2027-09-15', '추석', 'public'), ('2027-09-16', '추석 연휴', 'public'), ('2027-10-03', '개천절', 'public'), ('2027-10-04', '개천절 대체공휴일', 'substitute'),
  ('2027-10-09', '한글날', 'public'), ('2027-10-11', '한글날 대체공휴일', 'substitute'), ('2027-12-25', '기독탄신일', 'public'),
  ('2027-12-27', '기독탄신일 대체공휴일', 'substitute'),
  ('2028-01-01', '1월 1일', 'public'), ('2028-01-26', '설날 연휴', 'public'), ('2028-01-27', '설날', 'public'), ('2028-01-28', '설날 연휴', 'public'),
  ('2028-03-01', '3·1절', 'public'), ('2028-04-12', '국회의원선거일', 'public'), ('2028-05-01', '노동절', 'public'), ('2028-05-02', '부처님오신날', 'public'),
  ('2028-05-05', '어린이날', 'public'), ('2028-06-06', '현충일', 'public'), ('2028-07-17', '제헌절', 'public'), ('2028-08-15', '광복절', 'public'),
  ('2028-10-02', '추석 연휴', 'public'), ('2028-10-03', '추석 · 개천절', 'public'), ('2028-10-04', '추석 연휴', 'public'), ('2028-10-05', '추석 대체공휴일', 'substitute'),
  ('2028-10-09', '한글날', 'public'), ('2028-12-25', '기독탄신일', 'public');

create or replace function private.is_business_day(p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select extract(isodow from p_day) < 6 and not exists (
    select 1 from private.holidays h join private.holiday_years y on y.year = extract(year from h.day)::integer
    where h.day = p_day and y.status = 'official')
$$;

create or replace function private.add_business_days(p_day date, p_count integer)
returns date language plpgsql stable security definer set search_path = '' as $$
declare
  d date := p_day;
  n integer := 0;
begin
  while n < p_count loop
    d := d + 1;
    if private.is_business_day(d) then
      n := n + 1;
    end if;
  end loop;
  return d;
end $$;

-- Business days after p_from up to and including p_to.
create or replace function private.business_days_between(p_from date, p_to date)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from generate_series(p_from + 1, p_to, interval '1 day') d where private.is_business_day(d::date)
$$;

alter table public.refund_requests
  add column hold_reason text check (hold_reason is null or private.refund_text_valid(hold_reason, 500)),
  add column hold_at timestamptz;

-- p_now is a parameter for tests; every caller passes now().
create or replace function private.refund_deadline(r public.refund_requests, p_now timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  starts date := (coalesce(r.basis_at, r.requested_at) at time zone 'Asia/Seoul')::date;
  today date := (p_now at time zone 'Asia/Seoul')::date;
  due date := private.add_business_days(starts, 3);
  paid date := (r.completed_at at time zone 'Asia/Seoul')::date;
begin
  return jsonb_build_object(
    'basis', case when r.origin = 'closure' then 'closure' when r.origin = 'operator' then 'message' when r.reason = 'remedy' then 'nonconformity' else 'withdrawal' end,
    'starts_on', starts, 'due_on', due,
    'conditional', r.reason = 'remedy' and r.state in ('requested', 'reviewing'),
    'certain', not exists (select 1 from generate_series(extract(year from starts)::integer, extract(year from due)::integer) y
      where not exists (select 1 from private.holiday_years h where h.year = y and h.status = 'official')),
    'status', case when r.state = 'rejected' then 'none'
      when r.state = 'completed' then case when paid <= due then 'met' else 'late' end
      when today > due then 'overdue' when today = due then 'today' else 'open' end,
    'days_left', case when r.state in ('rejected', 'completed') then null
      when today > due then -private.business_days_between(due, today) else private.business_days_between(today, due) end);
end $$;

-- ---------------------------------------------------------------------------
-- Request rows: as migration 16, plus no refusal of a valid withdrawal
-- ---------------------------------------------------------------------------

create or replace function private.refund_requests_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  -- Erasing the customer's own words after their retention period (migration 21), and nothing else.
  if old.state in ('rejected', 'completed') and new.customer_note is null and new.hold_reason is null
    and to_jsonb(new) - '{customer_note,hold_reason}'::text[] = to_jsonb(old) - '{customer_note,hold_reason}'::text[]
    and private.feature_on('retention_destruction') then
    return new;
  end if;
  if old.state in ('rejected', 'completed')
    or new.id <> old.id or new.order_id <> old.order_id or new.user_id <> old.user_id or new.reason <> old.reason
    or new.customer_note is distinct from old.customer_note or new.amount_krw <> old.amount_krw
    or new.receipts_at_request <> old.receipts_at_request or new.requested_at <> old.requested_at or new.migrated <> old.migrated
    or new.origin <> old.origin or new.basis_at is distinct from old.basis_at
    or (old.review_started_at is not null and new.review_started_at is distinct from old.review_started_at)
    or (old.approved_at is not null and new.approved_at is distinct from old.approved_at) then
    raise exception using errcode = '42501', message = 'CN_REFUND_IMMUTABLE';
  end if;
  if new.state = 'rejected' and old.reason = 'change' and old.receipts_at_request = 0 then
    raise exception using errcode = 'P0001', message = 'CN_REFUND_REJECT_NOT_ALLOWED';
  end if;
  return new;
end $$;

-- As migration 16; the refusal rule is stated here as well, before anything is written.
create or replace function public.studio_refund_reject(p_refund uuid, p_reason text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_reason text := btrim(coalesce(p_reason, ''));
  r public.refund_requests;
begin
  if not private.refund_text_valid(v_reason, 500) then
    perform private.fail('CN_REJECTION_REASON_REQUIRED');
  end if;
  r := private.refund_for_update(p_refund);
  if r.state = 'rejected' then
    return 'rejected';
  end if;
  if r.state not in ('requested', 'reviewing') then
    perform private.fail('CN_REFUND_STATE');
  end if;
  if r.reason = 'change' and r.receipts_at_request = 0 then
    perform private.fail('CN_REFUND_REJECT_NOT_ALLOWED');
  end if;
  update public.refund_requests set state = 'rejected', rejected_at = now(), rejected_by = uid, rejection_reason = v_reason where id = r.id;
  update public.orders set status = 'paid' where id = r.order_id and status = 'refund_requested';
  perform private.refund_note(r, p_note, uid);
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_rejected', jsonb_build_object('refund', r.id));
  return 'rejected';
end $$;

-- Why an open request is not finished yet (internal; empty clears it). It never moves the deadline.
create or replace function public.studio_refund_hold(p_refund uuid, p_reason text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  r public.refund_requests := private.refund_for_update(p_refund);
begin
  if v_reason is not null and not private.refund_text_valid(v_reason, 500) then
    perform private.fail('CN_REFUND_NOTE_INVALID');
  end if;
  if r.state not in ('requested', 'reviewing', 'approved') then
    perform private.fail('CN_REFUND_STATE');
  end if;
  update public.refund_requests set hold_reason = v_reason, hold_at = case when v_reason is null then null else now() end where id = r.id;
  insert into public.audit_events (order_id, actor, kind, detail)
    values (r.order_id, uid, 'refund_hold_noted', jsonb_build_object('refund', r.id, 'set', v_reason is not null));
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Studio reads: as migration 16, plus deadlines and closed accounts
-- ---------------------------------------------------------------------------

-- The customer as an operator sees them. After a closure the login address is gone; the kept contact is shown.
create or replace function private.refund_customer(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.account_closed(p_user)
    then (select jsonb_build_object('id', p_user, 'name', i.display_name, 'email', i.email, 'closed', true)
      from (select 1) one left join private.closed_account_identity i on i.user_id = p_user)
    else jsonb_build_object('id', p_user, 'name', (select pr.display_name from public.profiles pr where pr.id = p_user),
      'email', (select u.email::text from auth.users u where u.id = p_user), 'closed', false) end
$$;

-- Needs a decision that a date alone does not settle: an undecided defect report, a closed account, an uncertain calendar.
create or replace function private.refund_needs_check(r public.refund_requests, p_deadline jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select r.state in ('requested', 'reviewing', 'approved') and ((p_deadline ->> 'conditional')::boolean
    or not (p_deadline ->> 'certain')::boolean or private.account_closed(r.user_id))
$$;

-- p_state also accepts due_today, due_next (one business day left), overdue and needs_check. Open lists: earliest deadline first.
create or replace function public.studio_refunds(p_state text, p_from date, p_to date, p_search text, p_offset integer, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_state text := coalesce(nullif(p_state, ''), 'open');
  v_open boolean;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  range_start timestamptz;
  range_end timestamptz;
  result jsonb;
begin
  perform private.require_admin();
  if v_state not in ('open', 'all', 'requested', 'reviewing', 'approved', 'rejected', 'completed', 'due_today', 'due_next', 'overdue', 'needs_check') then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if (p_from is null) <> (p_to is null) or (p_from is not null and (p_to < p_from or p_to - p_from > 366)) then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  if v_search is not null and length(v_search) > 100 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  if p_offset is null or p_offset < 0 or p_limit is null or p_limit not between 1 and 200 then
    raise exception using errcode = '22023', message = 'CN_FILTER_INVALID';
  end if;
  v_open := v_state not in ('all', 'rejected', 'completed');
  if p_from is not null then
    range_start := p_from::timestamp at time zone 'Asia/Seoul';
    range_end := (p_to + 1)::timestamp at time zone 'Asia/Seoul';
  end if;
  v_pattern := case when v_search is null then null
    else '%' || replace(replace(replace(lower(v_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with found as (
    select r as request, r.id, r.order_id, r.state, r.requested_at, o.order_number, o.title_snapshot, o.status as order_status, p.colour,
      private.refund_customer(o.user_id) as customer
    from public.refund_requests r
    join public.orders o on o.id = r.order_id
    join public.products p on p.id = o.product_id
    where range_start is null or (r.requested_at >= range_start and r.requested_at < range_end)
  ),
  scoped as (
    select f.*, d.deadline, private.refund_needs_check(f.request, d.deadline) as needs_check
    from found f cross join lateral (select private.refund_deadline(f.request, now()) as deadline) d
    where v_pattern is null or lower(f.order_number) like v_pattern escape '\'
      or lower(coalesce(f.customer ->> 'name', '')) like v_pattern escape '\' or lower(coalesce(f.customer ->> 'email', '')) like v_pattern escape '\'
  ),
  chosen as (
    select * from scoped where v_state = 'all' or (v_state = 'open' and state in ('requested', 'reviewing', 'approved')) or state = v_state
      or (v_state = 'due_today' and deadline ->> 'status' = 'today') or (v_state = 'overdue' and deadline ->> 'status' = 'overdue')
      or (v_state = 'due_next' and deadline ->> 'status' = 'open' and (deadline ->> 'days_left')::integer = 1)
      or (v_state = 'needs_check' and needs_check)
  ),
  page as (
    select *, row_number() over (order by case when v_open then (deadline ->> 'due_on')::date end asc,
      case when v_open then requested_at end asc, case when not v_open then requested_at end desc, id) as position
    from chosen order by position offset p_offset limit p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from chosen),
    'counts', (select jsonb_build_object(
      'requested', count(*) filter (where state = 'requested'), 'reviewing', count(*) filter (where state = 'reviewing'),
      'approved', count(*) filter (where state = 'approved'), 'rejected', count(*) filter (where state = 'rejected'),
      'completed', count(*) filter (where state = 'completed'), 'all', count(*),
      'due_today', count(*) filter (where deadline ->> 'status' = 'today'), 'overdue', count(*) filter (where deadline ->> 'status' = 'overdue'),
      'due_next', count(*) filter (where deadline ->> 'status' = 'open' and (deadline ->> 'days_left')::integer = 1),
      'needs_check', count(*) filter (where needs_check)) from scoped),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'order_id', g.order_id, 'order_number', g.order_number, 'title', g.title_snapshot, 'colour', g.colour,
      'order_status', g.order_status, 'customer', g.customer, 'amount_krw', (g.request).amount_krw,
      'paid_amount_krw', (select c.amount_krw from public.payment_confirmations c where c.order_id = g.order_id),
      'reason', (g.request).reason, 'customer_note', (g.request).customer_note, 'state', g.state, 'requested_at', g.requested_at,
      'review_started_at', (g.request).review_started_at, 'approved_at', (g.request).approved_at, 'rejected_at', (g.request).rejected_at,
      'rejection_reason', (g.request).rejection_reason, 'completed_at', (g.request).completed_at, 'migrated', (g.request).migrated,
      'origin', (g.request).origin, 'hold_reason', (g.request).hold_reason, 'deadline', g.deadline, 'needs_check', g.needs_check,
      'receipts_at_request', (g.request).receipts_at_request,
      'receipts', (select count(*) from public.download_attempts a where a.order_id = g.order_id and a.state = 'receipt_verified'),
      'first_receipt_at', (select min(a.received_at) from public.download_attempts a where a.order_id = g.order_id and a.state = 'receipt_verified'),
      'attempts', (select count(*) from public.download_attempts a where a.order_id = g.order_id),
      'earlier_requests', (select count(*) from public.refund_requests e where e.order_id = g.order_id and e.requested_at < g.requested_at))
      order by g.position) from page g), '[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Migration 16's body under another name, so the deadline, origin and closed-account facts are added around it.
alter function public.studio_refund_detail(uuid) rename to refund_detail_base;
alter function public.refund_detail_base(uuid) set schema private;
create function public.studio_refund_detail(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb := private.refund_detail_base(p_order); -- checks the operator first
  owner uuid;
begin
  select user_id into owner from public.orders where id = p_order;
  return base || jsonb_build_object(
    'customer', private.refund_customer(owner),
    'closed_at', (select c.requested_at from private.account_closures c where c.user_id = owner),
    'requests', coalesce((select jsonb_agg(q.item || jsonb_build_object('origin', r.origin, 'hold_reason', r.hold_reason, 'hold_at', r.hold_at,
        'deadline', private.refund_deadline(r, now())) order by r.requested_at)
      from jsonb_array_elements(base -> 'requests') q(item) join public.refund_requests r on r.id = (q.item ->> 'id')::uuid), '[]'::jsonb));
end $$;

alter function public.studio_refund_metrics(date, date, text) rename to refund_metrics_base;
alter function public.refund_metrics_base(date, date, text) set schema private;
create function public.studio_refund_metrics(p_from date, p_to date, p_product text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb := private.refund_metrics_base(p_from, p_to, p_product);
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  return base || (select jsonb_build_object(
      'due_today', count(*) filter (where d.deadline ->> 'status' = 'today'),
      'overdue', count(*) filter (where d.deadline ->> 'status' = 'overdue'),
      'due_next', count(*) filter (where d.deadline ->> 'status' = 'open' and (d.deadline ->> 'days_left')::integer = 1),
      'needs_check', count(*) filter (where private.refund_needs_check(r, d.deadline)))
    from public.refund_requests r join public.orders o on o.id = r.order_id join public.products p on p.id = o.product_id
      cross join lateral (select private.refund_deadline(r, now()) as deadline) d
    where r.state in ('requested', 'reviewing', 'approved') and (p_product is null or p.slug = p_product))
    -- From November on, next year's calendar must be official too.
    || jsonb_build_object('calendar_ready', not exists (
      select 1 from generate_series(extract(year from today)::integer, extract(year from today + 61)::integer) y
      where not exists (select 1 from private.holiday_years h where h.year = y and h.status = 'official')));
end $$;

-- ---------------------------------------------------------------------------
-- Studio → 설정 → 영업일
-- ---------------------------------------------------------------------------

create or replace function public.studio_holidays()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('year', y.year, 'status', y.status, 'source', y.source, 'checked_on', y.checked_on,
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', h.day, 'name', h.name, 'kind', h.kind) order by h.day)
        from private.holidays h where extract(year from h.day) = y.year), '[]'::jsonb)) order by y.year)
    from private.holiday_years y), '[]'::jsonb);
end $$;

create or replace function public.studio_holiday_add(p_day date, p_name text, p_kind text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_name text := btrim(coalesce(p_name, ''));
begin
  if p_day is null or p_day < '2026-01-01' or p_day > '2100-12-31' or length(v_name) not between 1 and 60
    or p_kind is null or p_kind not in ('public', 'substitute', 'temporary') then
    perform private.fail('CN_HOLIDAY_INVALID');
  end if;
  insert into private.holiday_years (year, status, source, checked_on)
    values (extract(year from p_day)::integer, 'preliminary', '운영자 입력 (확인 전)', (now() at time zone 'Asia/Seoul')::date) on conflict (year) do nothing;
  insert into private.holidays (day, name, kind, added_by) values (p_day, v_name, p_kind, uid) on conflict (day) do nothing;
  if not found then
    perform private.fail('CN_HOLIDAY_EXISTS');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'holiday_added', jsonb_build_object('day', p_day, 'kind', p_kind));
  return true;
end $$;

create or replace function public.studio_holiday_remove(p_day date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  delete from private.holidays where day = p_day;
  if not found then
    perform private.fail('CN_HOLIDAY_INVALID');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'holiday_removed', jsonb_build_object('day', p_day));
  return true;
end $$;

-- The operator compared a year with the published almanac. A year with too few holidays cannot be the whole list.
create or replace function public.studio_holiday_year_confirm(p_year integer, p_source text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_source text := btrim(coalesce(p_source, ''));
begin
  if length(v_source) not between 5 and 200 or (select count(*) from private.holidays where extract(year from day) = p_year) < 14 then
    perform private.fail('CN_HOLIDAY_YEAR_INVALID');
  end if;
  update private.holiday_years set status = 'official', source = v_source, checked_on = (now() at time zone 'Asia/Seoul')::date where year = p_year;
  if not found then
    perform private.fail('CN_HOLIDAY_YEAR_INVALID');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'holiday_year_confirmed', jsonb_build_object('year', p_year));
  return true;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_refund_hold(uuid, text), public.studio_refund_detail(uuid), public.studio_refund_metrics(date, date, text),
  public.studio_holidays(), public.studio_holiday_add(date, text, text), public.studio_holiday_remove(date), public.studio_holiday_year_confirm(integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_refund_hold(uuid, text), public.studio_refund_detail(uuid), public.studio_refund_metrics(date, date, text),
  public.studio_holidays(), public.studio_holiday_add(date, text, text), public.studio_holiday_remove(date), public.studio_holiday_year_confirm(integer, text)
  to authenticated;
