-- Read-only state check for migration 8 (20261218000000_operator_notifications.sql).
-- Run before applying (expected: false, 0, 0, false, false, false) and after
-- (expected: true, 6, 3, true, false, true). Any other combination is a partial state:
-- see docs/SUPABASE_SETUP.md §1.6.
select
  (select pg_get_constraintdef(c.oid) like '%transfer_reported%' from pg_constraint c
    where c.conname = 'notification_outbox_kind_check' and c.conrelid = 'public.notification_outbox'::regclass) as outbox_kind,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'notification_outbox'
    and column_name in ('attempts', 'lease_until', 'last_attempt_at', 'accepted_at', 'last_error', 'updated_at')) as outbox_columns,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('operator_notification_claim', 'operator_notification_finish', 'studio_notification_requeue')) as notification_functions,
  coalesce((select has_function_privilege('service_role', 'public.operator_notification_claim(uuid)', 'execute')
    where to_regprocedure('public.operator_notification_claim(uuid)') is not null), false) as service_role_claims,
  coalesce((select has_function_privilege('authenticated', 'public.operator_notification_claim(uuid)', 'execute')
    where to_regprocedure('public.operator_notification_claim(uuid)') is not null), false) as authenticated_claims,
  coalesce((select prosrc like '%transfer_reported%notification_outbox%' or prosrc like '%notification_outbox%transfer_reported%'
    from pg_proc where oid = to_regprocedure('public.report_transfer(uuid)')), false) as report_transfer_queues;
