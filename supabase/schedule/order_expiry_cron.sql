-- COCONENNE: run the automatic cancellation of unpaid orders every minute (DEC-061).
-- Requires migration 11 (20261221000000_payment_deadline.sql). Run once in the Supabase SQL Editor (role
-- postgres), after supabase/checks/order_expiry_state.sql shows migration 11 applied. Safe to run again:
-- every statement is idempotent and the result is always exactly one job.
-- Reviewed against the Supabase Cron docs (Install, Quickstart; read 2026-12-12). Not executed by the agent:
-- the local PostgreSQL used for tests has no pg_cron.

-- 0. Stop here, changing nothing, if migration 11 is missing.
do $$
begin
  if to_regprocedure('private.expire_unpaid_orders(integer)') is null then
    raise exception 'Apply migration 11 (20261221000000_payment_deadline.sql) before scheduling.';
  end if;
end $$;

-- 1. pg_cron (Supabase Cron). Either enable it in Dashboard → Integrations → Cron, or let these statements do it;
--    they are the SQL the Supabase docs give and do nothing if it is already enabled.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- 2. Exactly one job. A job created earlier under another name (for example in the Dashboard) that runs the same
--    function is removed first; scheduling under the fixed name then creates the job or replaces it in place
--    (Supabase docs: "modify a job by using the cron.schedule() function by inputting the same job name").
select cron.unschedule(jobid) from cron.job
  where command ilike '%expire_unpaid_orders%' and jobname is distinct from 'coconenne-expire-unpaid-orders';

-- The job runs as the role that schedules it (postgres in the SQL Editor), inside this database, with no
-- secret, HTTP call or page visit. private.expire_unpaid_orders() is owned by the role that applied the
-- migration and is executable by no API role; supabase/checks/order_expiry_scheduler.sql confirms the job's
-- role can run it. '* * * * *' is every minute (cron schedules are evaluated in GMT; an every-minute schedule
-- does not depend on the time zone), so an order is cancelled at most about a minute after its deadline.
-- The deadline itself is also enforced inline whenever the order is touched.
select cron.schedule('coconenne-expire-unpaid-orders', '* * * * *', $$select private.expire_unpaid_orders()$$);

-- Expected result: the last statement returns one row with the job id (a number); the unschedule statement
-- returns no rows unless it removed a duplicate. Then, a minute or two later, run
-- supabase/checks/order_expiry_scheduler.sql (expected: true, 1, true, true, 0 or 1, 0).
-- To stop it: select cron.unschedule('coconenne-expire-unpaid-orders');
