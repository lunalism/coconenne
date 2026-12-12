-- Read-only state check for migration 11 (20261221000000_payment_deadline.sql).
-- Run before applying (expected: false, 0, false, false, false) and after
-- (expected: true, 5, true, false, false). Any other combination is a partial state:
-- see docs/SUPABASE_SETUP.md §1.9. Also run supabase/checks/order_expiry_rows.sql before and after.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders'
    and column_name = 'payment_due_at') as deadline_column,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('studio_cancel_unpaid', 'studio_late_deposit', 'studio_late_deposit_refunded', 'studio_order_expiry_status'))
       or (n.nspname = 'private' and p.proname = 'expire_unpaid_orders')) as expiry_functions,
  coalesce((select has_function_privilege('authenticated', 'public.studio_late_deposit(uuid, integer, text, text)', 'execute')
    where to_regprocedure('public.studio_late_deposit(uuid, integer, text, text)') is not null), false) as authenticated_records_late_deposits,
  coalesce((select has_function_privilege('anon', 'public.studio_cancel_unpaid(uuid, text)', 'execute')
    where to_regprocedure('public.studio_cancel_unpaid(uuid, text)') is not null), false) as anon_cancels_unpaid,
  coalesce((select has_function_privilege('service_role', 'private.expire_unpaid_orders(integer)', 'execute')
    where to_regprocedure('private.expire_unpaid_orders(integer)') is not null), false) as service_role_runs_expiry;
