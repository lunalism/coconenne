-- Read-only state check for migration 16 (20261226000000_refund_settlement.sql). Run before and after applying it.
-- Before applying: false, 0, false, false, false, false, false, N, 0, false
-- After applying:  true,  3, true,  true,  false, false, true,  N, N, true
-- where N is the number of orders in refund_requested (the same before and after: the migration changes no order;
-- it creates one migrated request row for each of them).
-- (refunded_status: orders.status accepts 'refunded';
--  refund_tables_rls: refund_requests, refund_settlements and refund_notes exist with row level security on;
--  functions: the nine refund functions exist (request_refund with its optional note);
--  authenticated_calls: authenticated may execute them (customers' ownership and operators' MFA are checked inside);
--  anon_calls: anon may execute any of them;
--  api_writes: anon or authenticated may insert, update or delete any of the three tables directly;
--  operator_columns_hidden: customers cannot read the operator columns of refund_requests (approved_by …);
--  refund_requested_orders: orders currently in refund_requested;
--  refund_requests_rows: rows in refund_requests (right after applying: one migrated row per such order);
--  repurchase_after_refund: the one-open-order-per-product index excludes refunded orders.)
-- Writes nothing.
select
  coalesce((select pg_get_constraintdef(c.oid) like '%refunded%' from pg_constraint c
    where c.conrelid = 'public.orders'::regclass and c.conname = 'orders_status_check'), false) as refunded_status,
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('refund_requests', 'refund_settlements', 'refund_notes') and c.relrowsecurity) as refund_tables_rls,
  to_regprocedure('public.request_refund(uuid, text, text)') is not null
    and to_regprocedure('public.studio_refund_begin_review(uuid, text)') is not null
    and to_regprocedure('public.studio_refund_approve(uuid, text)') is not null
    and to_regprocedure('public.studio_refund_reject(uuid, text, text)') is not null
    and to_regprocedure('public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text)') is not null
    and to_regprocedure('public.studio_refund_note(uuid, text)') is not null
    and to_regprocedure('public.studio_refunds(text, date, date, text, integer, integer)') is not null
    and to_regprocedure('public.studio_refund_detail(uuid)') is not null
    and to_regprocedure('public.studio_refund_metrics(date, date, text)') is not null as functions,
  coalesce((select bool_and(has_function_privilege('authenticated', f, 'execute')) from unnest(array[
      'public.request_refund(uuid, text, text)', 'public.studio_refund_begin_review(uuid, text)', 'public.studio_refund_approve(uuid, text)',
      'public.studio_refund_reject(uuid, text, text)', 'public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text)',
      'public.studio_refund_note(uuid, text)', 'public.studio_refunds(text, date, date, text, integer, integer)',
      'public.studio_refund_detail(uuid)', 'public.studio_refund_metrics(date, date, text)']) f
    where to_regprocedure('public.studio_refund_metrics(date, date, text)') is not null), false) as authenticated_calls,
  coalesce((select bool_or(has_function_privilege('anon', f, 'execute')) from unnest(array[
      'public.request_refund(uuid, text, text)', 'public.studio_refund_begin_review(uuid, text)', 'public.studio_refund_approve(uuid, text)',
      'public.studio_refund_reject(uuid, text, text)', 'public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text)',
      'public.studio_refund_note(uuid, text)', 'public.studio_refunds(text, date, date, text, integer, integer)',
      'public.studio_refund_detail(uuid)', 'public.studio_refund_metrics(date, date, text)']) f
    where to_regprocedure('public.studio_refund_metrics(date, date, text)') is not null), false) as anon_calls,
  coalesce((select bool_or(has_table_privilege(r, t, p)) from unnest(array['anon', 'authenticated']) r,
      unnest(array['public.refund_requests', 'public.refund_settlements', 'public.refund_notes']) t, unnest(array['insert', 'update', 'delete']) p
    where to_regclass('public.refund_notes') is not null), false) as api_writes,
  coalesce((select not has_column_privilege('authenticated', 'public.refund_requests', 'approved_by', 'select')
      and not has_column_privilege('authenticated', 'public.refund_requests', 'rejected_by', 'select')
      and has_column_privilege('authenticated', 'public.refund_requests', 'state', 'select')
    where to_regclass('public.refund_requests') is not null), false) as operator_columns_hidden,
  (select count(*) from public.orders where status = 'refund_requested') as refund_requested_orders,
  case when to_regclass('public.refund_requests') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.refund_requests', false, false, '')))[1]::text::integer end as refund_requests_rows,
  coalesce((select pg_get_indexdef(i.indexrelid) like '%refunded%' from pg_index i
    where i.indexrelid = to_regclass('public.orders_one_open_per_product')), false) as repurchase_after_refund;
