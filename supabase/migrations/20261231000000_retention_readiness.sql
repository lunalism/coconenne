-- Migration 21: retention periods, a destruction check that only counts, and the sales-readiness facts.
--
-- Nothing is destroyed by this migration, and nothing it adds destroys anything by itself:
--   * private.retention_run('dry_run') counts what is due and records the counts. Studio can start it.
--   * private.retention_run('destroy', 'DESTROY') refuses with CN_RETENTION_DISABLED unless the owner turned the
--     'retention_destruction' switch on in the SQL editor. No API role can call it or change the switch, no public
--     function starts it, and no schedule is registered here.
-- Destruction means removing what identifies a person; amounts, dates and states stay under an opaque id. Each record
-- is handled in its own subtransaction: one failure is counted and the rest go on. A repeat finds only what is left.
-- The run log holds counts and error codes, never a copy of a record.
-- After a database backup is restored, the same check finds the restored records again, because "due" is computed from
-- the records' own dates. Closed accounts restored that way need the closure list (docs/OPERATIONS.md).

create table private.retention_policies (
  code text primary key,
  position integer not null,
  title text not null,
  items text not null,
  purpose text not null,
  basis text not null,
  -- statutory: a law sets the period. proposed: the owner has not decided yet. external: kept by a provider.
  basis_kind text not null check (basis_kind in ('statutory', 'proposed', 'external')),
  location text not null,
  period text not null,
  starts text not null,
  destroy_when text not null,
  separate text not null,
  processor text not null,
  access text not null,
  automatic boolean not null
);

insert into private.retention_policies values
  ('closed_identity', 1, '탈퇴한 구매자의 연락처', '이메일, 표시 이름', '거래 기록의 주체 확인, 진행 중인 환불 안내', '전자상거래법 제6조, 시행령 제6조', 'statutory',
   'DB private.closed_account_identity', '5년', '마지막 거래(결제·공급·환불·취소)일', '모든 주문이 끝나고 5년이 지남', '탈퇴할 때 다른 표와 분리', 'Supabase', '환불 화면에서 운영자만', true),
  ('order_person', 2, '결제한 주문의 입금자 이름', '입금자 이름', '결제 확인과 환불', '전자상거래법 시행령 제6조 (결제·공급 기록 5년)', 'statutory',
   'DB order_payments', '5년', '결제·환불 완료일 중 늦은 날', '5년이 지남', '주문 기록 안', 'Supabase', '본인과 운영자', true),
  ('unpaid_person', 3, '결제하지 않고 취소된 주문의 입금자 이름', '입금자 이름', '취소 후 들어온 입금 확인', '법정 기간 없음 (계약이 이행되지 않음)', 'proposed',
   'DB order_payments', '1년 (제안)', '취소일', '1년이 지나고 입금 기록이 없음', '주문 기록 안', 'Supabase', '본인과 운영자', true),
  ('refund_note', 4, '환불을 요청하며 적은 설명', '고객 설명, 처리 지연 사유', '불만과 분쟁 처리', '전자상거래법 시행령 제6조 (불만·분쟁 처리 기록 3년)', 'statutory',
   'DB refund_requests', '3년', '환불 완료·거절일', '3년이 지남', '환불 기록 안', 'Supabase', '본인과 운영자', true),
  ('orders', 5, '주문·결제·환불·공급 기록', '주문번호, 상품, 금액, 상태, 시각, 회원 번호', '거래 기록 보존, 내 서재 제공', '전자상거래법 시행령 제6조 (5년)', 'statutory',
   'DB orders, payment_confirmations, download_attempts, refund_settlements', '회원인 동안, 탈퇴하면 5년', '마지막 거래일', '이름과 연락처를 지우면 누구의 기록인지 알 수 없는 상태로 남음', '연락처와 분리', 'Supabase', '본인과 운영자', false),
  ('consent', 6, '구매·다운로드 안내 동의 기록', '안내 버전, 동의 시각, 회원 번호', '계약 내용 증명', '전자상거래법 시행령 제6조 (계약 기록 5년)', 'statutory',
   'DB consent_records', '주문 기록과 같음', '동의일', '주문 기록과 같음', '주문 기록 안', 'Supabase', '본인과 운영자', false),
  ('account', 7, '회원 계정', '이메일, 이름, Google 계정 번호', '로그인과 본인 확인', '이용계약 이행', 'proposed',
   'Supabase Auth, DB profiles', '탈퇴할 때까지', '가입일', '탈퇴 즉시 삭제하거나 알아볼 수 없게 바꿈', '해당 없음', 'Supabase, Google', '본인과 운영자', false),
  ('sessions', 8, '로그인 세션', '세션 번호, 접속 주소, 브라우저 정보', '로그인 유지', '이용계약 이행', 'proposed',
   'Supabase Auth', '로그아웃·탈퇴할 때까지', '로그인', '로그아웃하거나 탈퇴하면 삭제', '해당 없음', 'Supabase', '운영자 (콘솔)', false),
  ('audit', 9, '운영 감사 기록', '처리한 사람 번호, 작업 종류, 시각', '운영자의 개인정보 처리 확인', '개인정보의 안전성 확보조치 기준 (접속기록 1년 이상)', 'proposed',
   'DB audit_events', '기간 결정 필요', '기록일', '소유자 결정 후 구현', '추가만 가능한 표', 'Supabase', '운영자', false),
  ('inquiry', 10, '문의 메일', '보낸 사람 주소, 내용', '문의와 분쟁 처리', '전자상거래법 시행령 제6조 (불만·분쟁 처리 기록 3년)', 'statutory',
   '고객지원 메일함', '3년', '처리 완료일', '메일함에서 직접 삭제', '메일함 안', 'Microsoft', '운영자', false),
  ('auth_log', 11, '인증 서버 기록', '이메일, 접속 주소, 로그인·삭제 기록', '보안', '제공업체 설정', 'external',
   'Supabase Auth 감사 기록과 로그', '확인 필요', '기록일', 'Supabase 설정 확인 필요', '해당 없음', 'Supabase', '운영자 (콘솔)', false),
  ('backup', 12, '데이터베이스 백업', '위 DB 항목 전체', '장애 복구', '제공업체 설정', 'external',
   'Supabase 백업', '확인 필요', '백업일', '보관 기간이 지나면 덮어씀', '운영 DB와 분리', 'Supabase', '운영자 (콘솔)', false);

-- A dispute, a lawsuit or an authority's request: the order's records stay until the hold is released.
create table private.retention_holds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  reason text not null check (private.refund_text_valid(reason, 300)),
  created_at timestamptz not null default now(),
  created_by uuid not null,
  released_at timestamptz
);
create unique index retention_holds_one_open on private.retention_holds (order_id) where released_at is null;

create table private.retention_runs (
  id bigint generated always as identity primary key,
  mode text not null check (mode in ('dry_run', 'destroy')),
  ran_at timestamptz not null default now(),
  due integer not null, held integer not null, destroyed integer not null, failed integer not null,
  detail jsonb not null
);
create trigger retention_runs_immutable before update or delete on private.retention_runs
  for each row execute function private.forbid_change();

create table private.readiness_items (
  key text primary key check (key in ('card_sandbox', 'card_live', 'card_domain', 'card_payments', 'card_refund_rule', 'policy_dates', 'privacy_officer', 'overseas', 'sns_scope', 'hosting_plan')),
  state text not null default 'check' check (state in ('done', 'todo', 'check', 'review', 'preparing', 'setup', 'off', 'running')),
  note text check (note is null or private.refund_text_valid(note, 300)),
  updated_at timestamptz,
  updated_by uuid
);
insert into private.readiness_items (key) values ('card_sandbox'), ('card_live'), ('card_domain'), ('card_payments'), ('card_refund_rule'),
  ('policy_dates'), ('privacy_officer'), ('overseas'), ('sns_scope'), ('hosting_plan');

revoke all on private.retention_policies, private.retention_holds, private.retention_runs, private.readiness_items
  from public, anon, authenticated, service_role;

-- order_payments stays immutable, except that destruction may replace the depositor's name (and only that).
create or replace function private.order_payments_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.depositor_name = '(파기)' and to_jsonb(new) - 'depositor_name' = to_jsonb(old) - 'depositor_name'
    and private.feature_on('retention_destruction') then
    return new;
  end if;
  raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
end $$;
drop trigger order_payments_immutable on public.order_payments;
create trigger order_payments_immutable before update or delete on public.order_payments
  for each row execute function private.order_payments_guard();

-- The last thing that happened to an order's money or file; null while something is still open.
create or replace function private.order_settled_at(o public.orders)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when o.status in ('awaiting_payment', 'refund_requested') then null
    else greatest(o.created_at, o.paid_at, o.cancelled_at, o.refunded_at,
      (select max(a.received_at) from public.download_attempts a where a.order_id = o.id),
      (select max(r.recorded_at) from public.payment_reviews r where r.order_id = o.id)) end
$$;

-- Every record with an end date: which policy, which record, when it is due, and whether a hold keeps it.
create or replace function private.retention_records()
returns table (policy text, ref uuid, due_at timestamptz, held boolean)
language sql stable security definer set search_path = '' as $$
  with o as (
    select x.id, x.user_id, x.cancelled_at, x.paid_at, private.order_settled_at(x) as settled_at,
      exists (select 1 from private.retention_holds h where h.order_id = x.id and h.released_at is null) as held,
      x.status = 'cancelled' and not exists (select 1 from public.payment_reviews r where r.order_id = x.id and r.amount_krw is not null) as unpaid
    from public.orders x
  )
  select 'closed_identity', i.user_id, case when bool_or(o.settled_at is null) then null else max(o.settled_at) + interval '5 years' end, coalesce(bool_or(o.held), false)
    from private.closed_account_identity i join o on o.user_id = i.user_id group by i.user_id
  union all
  select case when o.unpaid then 'unpaid_person' else 'order_person' end, o.id,
      o.settled_at + case when o.unpaid then interval '1 year' else interval '5 years' end, o.held
    from o join public.order_payments p on p.order_id = o.id where p.depositor_name <> '(파기)'
  union all
  select 'refund_note', r.id, coalesce(r.completed_at, r.rejected_at) + interval '3 years', o.held
    from public.refund_requests r join o on o.id = r.order_id where r.customer_note is not null or r.hold_reason is not null
$$;

create or replace function private.retention_run(p_mode text, p_confirm text default null, p_limit integer default 200)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item record;
  tally jsonb := '{}'::jsonb;
  codes jsonb := '[]'::jsonb;
  n_due integer := 0;
  n_held integer := 0;
  n_done integer := 0;
  n_failed integer := 0;
begin
  if p_mode is null or p_mode not in ('dry_run', 'destroy') then
    perform private.fail('CN_INVALID_STATUS');
  end if;
  if p_mode = 'destroy' and (not private.feature_on('retention_destruction') or p_confirm is distinct from 'DESTROY') then
    perform private.fail('CN_RETENTION_DISABLED');
  end if;
  if not pg_try_advisory_xact_lock(hashtextextended('retention_run', 0)) then
    perform private.fail('CN_RETENTION_BUSY');
  end if;
  for item in select * from private.retention_records() r where r.due_at <= now() order by r.due_at, r.ref loop
    n_due := n_due + 1;
    tally := jsonb_set(tally, array[item.policy], to_jsonb(coalesce((tally ->> item.policy)::integer, 0) + 1));
    if item.held then
      n_held := n_held + 1;
    elsif p_mode = 'destroy' and n_done + n_failed < least(greatest(coalesce(p_limit, 200), 1), 1000) then
      begin
        if item.policy = 'closed_identity' then
          delete from private.closed_account_identity where user_id = item.ref;
        elsif item.policy in ('order_person', 'unpaid_person') then
          update public.order_payments set depositor_name = '(파기)' where order_id = item.ref;
        else
          update public.refund_requests set customer_note = null, hold_reason = null where id = item.ref;
        end if;
        n_done := n_done + 1;
      exception when others then
        n_failed := n_failed + 1;
        codes := codes || jsonb_build_object('policy', item.policy, 'code', sqlstate);
      end;
    end if;
  end loop;
  insert into private.retention_runs (mode, due, held, destroyed, failed, detail)
    values (p_mode, n_due, n_held, n_done, n_failed, jsonb_build_object('due', tally, 'errors', codes));
  return jsonb_build_object('mode', p_mode, 'due', n_due, 'held', n_held, 'destroyed', n_done, 'failed', n_failed, 'by_policy', tally);
end $$;

create or replace function public.studio_retention_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  result jsonb := private.retention_run('dry_run');
begin
  insert into public.audit_events (actor, kind, detail) values (uid, 'retention_checked', jsonb_build_object('due', result -> 'due', 'held', result -> 'held'));
  return result;
end $$;

create or replace function public.studio_retention()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (with r as (select * from private.retention_records()),
    last as (select * from private.retention_runs order by id desc limit 1)
    select jsonb_build_object(
      'destruction_enabled', private.feature_on('retention_destruction'),
      'scheduled', false,
      'separate', (select count(*) from private.closed_account_identity),
      'last', (select jsonb_build_object('ran_at', l.ran_at, 'mode', l.mode, 'due', l.due, 'held', l.held, 'destroyed', l.destroyed, 'failed', l.failed) from last l),
      'next_check_at', (select l.ran_at + interval '1 day' from last l),
      'policies', (select jsonb_agg(to_jsonb(p) || (select jsonb_build_object(
          'tracked', count(*), 'open', count(*) filter (where r.due_at is null),
          'upcoming', count(*) filter (where r.due_at > now() and r.due_at <= now() + interval '90 days'),
          'expired', count(*) filter (where r.due_at <= now() and not r.held),
          'held', count(*) filter (where r.held)) from r where r.policy = p.code) order by p.position) from private.retention_policies p),
      'holds', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'order_number', o.order_number, 'reason', h.reason, 'created_at', h.created_at) order by h.created_at)
        from private.retention_holds h join public.orders o on o.id = h.order_id where h.released_at is null), '[]'::jsonb)));
end $$;

create or replace function public.studio_retention_hold(p_order_number text, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  target uuid;
  created uuid;
begin
  if not private.refund_text_valid(btrim(coalesce(p_reason, '')), 300) then
    perform private.fail('CN_HOLD_INVALID');
  end if;
  select id into target from public.orders where order_number = upper(btrim(coalesce(p_order_number, '')));
  if target is null then
    perform private.fail('CN_ORDER_NOT_FOUND');
  end if;
  insert into private.retention_holds (order_id, reason, created_by) values (target, btrim(p_reason), uid) on conflict do nothing returning id into created;
  if created is null then
    perform private.fail('CN_HOLD_EXISTS');
  end if;
  insert into public.audit_events (order_id, actor, kind, detail) values (target, uid, 'retention_hold_added', jsonb_build_object('hold', created));
  return created;
end $$;

create or replace function public.studio_retention_release(p_hold uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  target uuid;
begin
  update private.retention_holds set released_at = now() where id = p_hold and released_at is null returning order_id into target;
  if target is null then
    perform private.fail('CN_HOLD_INVALID');
  end if;
  insert into public.audit_events (order_id, actor, kind, detail) values (target, uid, 'retention_hold_released', jsonb_build_object('hold', p_hold));
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Studio → 판매 준비: facts this database can check, and items the operator records by hand
-- ---------------------------------------------------------------------------

create or replace function public.studio_readiness()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'closure_enabled', private.feature_on('account_closure'),
    'closures_unfinished', (select count(*) from private.account_closures where state = 'access_ended'),
    'payment_accounts', (select count(*) from private.payment_accounts where status = 'active'),
    'purchase_notice', exists (select 1 from public.consent_documents where kind = 'purchase' and status = 'active'),
    'download_notice', exists (select 1 from public.consent_documents where kind = 'download' and status = 'active'),
    'retention_last', (select max(ran_at) from private.retention_runs),
    'items', (select jsonb_agg(jsonb_build_object('key', i.key, 'state', i.state, 'note', i.note, 'updated_at', i.updated_at) order by i.key) from private.readiness_items i));
end $$;

create or replace function public.studio_readiness_set(p_key text, p_state text, p_note text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_state is null or p_state not in ('done', 'todo', 'check', 'review', 'preparing', 'setup', 'off', 'running') or (v_note is not null and not private.refund_text_valid(v_note, 300)) then
    perform private.fail('CN_READINESS_INVALID');
  end if;
  update private.readiness_items set state = p_state, note = v_note, updated_at = now(), updated_by = uid where key = p_key;
  if not found then
    perform private.fail('CN_READINESS_INVALID');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'readiness_updated', jsonb_build_object('key', p_key, 'state', p_state));
  return true;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.studio_retention_check(), public.studio_retention(), public.studio_retention_hold(text, text),
  public.studio_retention_release(uuid), public.studio_readiness(), public.studio_readiness_set(text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.studio_retention_check(), public.studio_retention(), public.studio_retention_hold(text, text),
  public.studio_retention_release(uuid), public.studio_readiness(), public.studio_readiness_set(text, text, text) to authenticated;
