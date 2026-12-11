-- COCONENNE migration 5: Studio dashboard aggregates (DEC-047).
--
-- Adds one read-only function, public.studio_metrics(from, to, product). It
-- aggregates the whole table, not the newest N rows, and uses Asia/Seoul
-- calendar days: the range is [from 00:00 KST, to + 1 day 00:00 KST).
--
-- Security:
--  * SECURITY INVOKER: it reads with the caller's own privileges, so every
--    row-level-security policy still applies. It adds no new access to any row.
--  * It refuses anyone for whom public.is_admin() is false (grant + registered
--    aal2 session, DEC-043), so a customer cannot even aggregate their own rows.
--  * Executable by authenticated only; never anon.
-- It writes nothing and changes no existing table, function or policy.
--
-- Metric definitions (also in docs/ANALYTICS.md, "Studio metrics v1"):
--  * payments: payment_confirmations rows by confirmed_at. One row per order
--    (primary key), so a payment is never counted twice. "입금 확인액" is
--    the sum of amount_krw; it is not revenue: there is no refund ledger, so
--    refunds are not subtracted (refund_requested orders are reported apart).
--  * orders: orders by created_at, grouped by their current status.
--    paid_rate = created in range and now paid / created in range (null when 0).
--  * confirm_wait: confirmed_at - order created_at for confirmations in range.
--  * queue: open work now, independent of the range: awaiting_payment orders
--    (oldest by created_at), refund_requested orders (oldest by
--    refund_requested_at), and download_unresolved: paid orders with at least one
--    attempt that ended without a verified receipt, none verified and none still
--    in progress (download_oldest = the earliest of their latest attempts).
--  * downloads: download_attempts by created_at (a 2-minute issue window).
--    Outcome from the recorded state; expiry is derived from expires_at:
--      verified            state receipt_verified (size and SHA-256 matched)
--      failed              state failed (the browser reported failure or interruption)
--      ambiguous           state ambiguous (finished without a verified match)
--      expired_unstarted   state issued, expires_at passed
--      expired_transfer    state transferring, expires_at passed
--      pending             issued/transferring, not yet expired
--    success_rate = verified / (all - pending), null when the denominator is 0.
--    The free PDF link is not tracked at all and never appears here.

create or replace function public.studio_metrics(p_from date, p_to date, p_product text default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  range_start timestamptz;
  range_end timestamptz;
  v_product uuid;
  result jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'CN_ADMIN_REQUIRED';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = '22023', message = 'CN_RANGE_INVALID';
  end if;
  if p_product is not null then
    select p.id into v_product from public.products p where p.slug = p_product;
    if v_product is null then
      raise exception using errcode = 'P0001', message = 'CN_PRODUCT_NOT_FOUND';
    end if;
  end if;
  range_start := p_from::timestamp at time zone 'Asia/Seoul';
  range_end := (p_to + 1)::timestamp at time zone 'Asia/Seoul';

  with
  days as (
    select d::date as day from generate_series(p_from, p_to, interval '1 day') d
  ),
  scoped_orders as (
    select o.* from public.orders o where v_product is null or o.product_id = v_product
  ),
  confirmations as (
    select c.order_id, c.amount_krw, c.confirmed_at, o.created_at, o.status, o.product_id,
      (c.confirmed_at at time zone 'Asia/Seoul')::date as day
    from public.payment_confirmations c join scoped_orders o on o.id = c.order_id
    where c.confirmed_at >= range_start and c.confirmed_at < range_end
  ),
  created as (
    select o.* from scoped_orders o where o.created_at >= range_start and o.created_at < range_end
  ),
  attempts as (
    select a.id, a.order_id, a.created_at, o.product_id,
      (a.created_at at time zone 'Asia/Seoul')::date as day,
      case
        when a.state = 'receipt_verified' then 'verified'
        when a.state = 'failed' then 'failed'
        when a.state = 'ambiguous' then 'ambiguous'
        when a.expires_at <= now() and a.state = 'issued' then 'expired_unstarted'
        when a.expires_at <= now() then 'expired_transfer'
        else 'pending'
      end as outcome
    from public.download_attempts a join scoped_orders o on o.id = a.order_id
    where a.created_at >= range_start and a.created_at < range_end
  ),
  -- Current state, not the range: paid orders whose download attempts all ended without a verified
  -- receipt (failed, ambiguous or expired) and none verified, so the buyer may not have the file.
  unresolved as (
    select a.order_id, max(a.created_at) as last_ended
    from public.download_attempts a join scoped_orders o on o.id = a.order_id and o.status = 'paid'
    group by a.order_id
    having count(*) filter (where a.state = 'receipt_verified') = 0
      and count(*) filter (where a.state in ('failed', 'ambiguous') or a.expires_at <= now()) > 0
      and count(*) filter (where a.state in ('issued', 'transferring') and a.expires_at > now()) = 0
  ),
  outcome_counts as (
    select
      count(*) filter (where outcome = 'verified') as verified,
      count(*) filter (where outcome = 'failed') as failed,
      count(*) filter (where outcome = 'ambiguous') as ambiguous,
      count(*) filter (where outcome = 'expired_unstarted') as expired_unstarted,
      count(*) filter (where outcome = 'expired_transfer') as expired_transfer,
      count(*) filter (where outcome = 'pending') as pending,
      count(*) as total,
      count(distinct order_id) filter (where outcome = 'verified') as verified_orders
    from attempts
  ),
  latest_check as (
    select distinct on (v.asset_version_id) v.asset_version_id, v.ok, v.checked_at
    from public.asset_verifications v
    order by v.asset_version_id, v.id desc
  )
  select jsonb_build_object(
    'version', 1,
    'timezone', 'Asia/Seoul',
    'generated_at', now(),
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'start', range_start, 'end', range_end, 'product', p_product),
    'queue', (select jsonb_build_object(
      'awaiting_payment', count(*) filter (where o.status = 'awaiting_payment'),
      'awaiting_oldest', min(o.created_at) filter (where o.status = 'awaiting_payment'),
      'refund_requested', count(*) filter (where o.status = 'refund_requested'),
      'refund_oldest', min(o.refund_requested_at) filter (where o.status = 'refund_requested'),
      'download_unresolved', (select count(*) from unresolved),
      'download_oldest', (select min(last_ended) from unresolved))
      from scoped_orders o),
    'payments', jsonb_build_object(
      'count', (select count(*) from confirmations),
      'amount_krw', (select coalesce(sum(amount_krw), 0) from confirmations),
      'now_refund_requested', (select count(*) from confirmations where status = 'refund_requested'),
      'wait_median_seconds', (select percentile_cont(0.5) within group (order by extract(epoch from confirmed_at - created_at)) from confirmations),
      'wait_max_seconds', (select max(extract(epoch from confirmed_at - created_at)) from confirmations),
      'daily', (select jsonb_agg(jsonb_build_object('day', d.day,
          'count', (select count(*) from confirmations c where c.day = d.day),
          'amount_krw', (select coalesce(sum(c.amount_krw), 0) from confirmations c where c.day = d.day)) order by d.day)
        from days d)),
    'orders', (select jsonb_build_object(
      'created', count(*),
      'awaiting_payment', count(*) filter (where status = 'awaiting_payment'),
      'paid', count(*) filter (where status = 'paid'),
      'cancelled', count(*) filter (where status = 'cancelled'),
      'refund_requested', count(*) filter (where status = 'refund_requested'),
      'paid_rate', case when count(*) = 0 then null
        else round((count(*) filter (where paid_at is not null))::numeric / count(*), 4) end)
      from created),
    'downloads', (select jsonb_build_object(
      'total', oc.total, 'verified', oc.verified, 'verified_orders', oc.verified_orders,
      'failed', oc.failed, 'ambiguous', oc.ambiguous,
      'expired_unstarted', oc.expired_unstarted, 'expired_transfer', oc.expired_transfer, 'pending', oc.pending,
      'success_rate', case when oc.total - oc.pending = 0 then null
        else round(oc.verified::numeric / (oc.total - oc.pending), 4) end,
      'daily', (select jsonb_agg(jsonb_build_object('day', d.day,
          'verified', (select count(*) from attempts a where a.day = d.day and a.outcome = 'verified'),
          'unverified', (select count(*) from attempts a where a.day = d.day and a.outcome not in ('verified', 'pending')),
          'pending', (select count(*) from attempts a where a.day = d.day and a.outcome = 'pending')) order by d.day)
        from days d))
      from outcome_counts oc),
    'notices', (select jsonb_build_object(
      'purchase', (select jsonb_build_object('id', c.id, 'activated_at', c.activated_at) from public.consent_documents c
        where c.kind = 'purchase' and c.status = 'active'),
      'download', (select jsonb_build_object('id', c.id, 'activated_at', c.activated_at) from public.consent_documents c
        where c.kind = 'download' and c.status = 'active'))),
    -- Every product, independent of the product filter: readiness and range performance.
    'products', (select coalesce(jsonb_agg(jsonb_build_object(
      'slug', p.slug, 'title', p.title, 'status', p.status, 'price_krw', p.price_krw,
      'has_asset', p.current_asset_version_id is not null, 'asset_version_id', p.current_asset_version_id,
      'asset_check', (select jsonb_build_object('ok', l.ok, 'checked_at', l.checked_at) from latest_check l
        where l.asset_version_id = p.current_asset_version_id),
      'orders_created', (select count(*) from public.orders o
        where o.product_id = p.id and o.created_at >= range_start and o.created_at < range_end),
      'confirmed_count', (select count(*) from public.payment_confirmations c join public.orders o on o.id = c.order_id
        where o.product_id = p.id and c.confirmed_at >= range_start and c.confirmed_at < range_end),
      'confirmed_krw', (select coalesce(sum(c.amount_krw), 0) from public.payment_confirmations c join public.orders o on o.id = c.order_id
        where o.product_id = p.id and c.confirmed_at >= range_start and c.confirmed_at < range_end),
      'verified_downloads', (select count(*) from public.download_attempts a join public.orders o on o.id = a.order_id
        where o.product_id = p.id and a.state = 'receipt_verified' and a.created_at >= range_start and a.created_at < range_end))
      order by p.slug), '[]'::jsonb) from public.products p),
    'recent_orders', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'order_number', r.order_number, 'title', r.title_snapshot, 'status', r.status,
      'price_krw', r.price_krw, 'created_at', r.created_at, 'paid_at', r.paid_at) order by r.created_at desc), '[]'::jsonb)
      from (select * from scoped_orders order by created_at desc limit 8) r)
  ) into result;
  return result;
end $$;

revoke execute on function public.studio_metrics(date, date, text) from public, anon;
grant execute on function public.studio_metrics(date, date, text) to authenticated;
