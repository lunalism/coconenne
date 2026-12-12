-- Read-only check that the automatic cancellation is scheduled correctly and runs
-- (after supabase/schedule/order_expiry_cron.sql). Expected about two minutes after scheduling:
--   pg_cron_installed true, expiry_jobs 1, job_active true, job_role_can_run true,
--   minutes_since_last_run 0 or 1, overdue_unreported 0.
-- expiry_jobs counts every job whose command runs expire_unpaid_orders, whatever its name (more than 1 = duplicate).
-- job_role_can_run: the role each such job runs as can use schema private and execute the function.
-- Before scheduling: true/false, 0, false, false, null, and overdue_unreported counts unpaid orders without a
-- notice more than two minutes past their deadline (the first run cancels them).
-- Uses to_regclass/query_to_xml so it also runs when pg_cron is not installed (the cron columns are then 0/false).
select
  exists (select 1 from pg_extension where extname = 'pg_cron') as pg_cron_installed,
  coalesce((select (xpath('/row/c/text()', query_to_xml(
    'select count(*) as c from cron.job where command ilike ''%expire_unpaid_orders%''', false, true, '')))[1]::text::int
    where to_regclass('cron.job') is not null), 0) as expiry_jobs,
  coalesce((select (xpath('/row/a/text()', query_to_xml(
    'select bool_and(active) as a from cron.job where command ilike ''%expire_unpaid_orders%''', false, true, '')))[1]::text::boolean
    where to_regclass('cron.job') is not null), false) as job_active,
  coalesce((select (xpath('/row/r/text()', query_to_xml(
    'select bool_and(exists (select 1 from pg_roles where rolname = j.username)
       and has_schema_privilege(j.username, ''private'', ''usage'')
       and has_function_privilege(j.username, ''private.expire_unpaid_orders(integer)'', ''execute'')) as r
     from cron.job j where j.command ilike ''%expire_unpaid_orders%''', false, true, '')))[1]::text::boolean
    where to_regclass('cron.job') is not null and to_regprocedure('private.expire_unpaid_orders(integer)') is not null), false) as job_role_can_run,
  (select floor(extract(epoch from now() - last_run_at) / 60)::int from private.order_expiry_runs) as minutes_since_last_run,
  (select count(*) from public.orders where status = 'awaiting_payment' and transfer_reported_at is null
    and payment_due_at <= now() - interval '2 minutes') as overdue_unreported;
