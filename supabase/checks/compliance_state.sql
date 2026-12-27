-- Read-only state check for migrations 18 to 21 (seller profile, account closure, refund deadlines, retention).
-- Run before and after applying them.
-- Before: false, false, false, false, false, false, false, null, null, null
-- After:  true,  true,  true,  true,  true,  false, false, false, false, 0
-- (m18 … m21: each migration's tables and functions exist;
--  authenticated_calls: signed-in users may execute the new functions (ownership and operator checks are inside);
--  anon_calls: anon may execute any of them;
--  api_tables: an API role has any privilege on the new private tables;
--  closure_on, destruction_on: the two switches in private.feature_switches, both off until the owner changes them;
--  scheduled_retention: Supabase Cron jobs that mention the retention run; none is registered by a migration.)
-- Writes nothing.
with calls as (
  select f from unnest(array['public.studio_seller_history(integer)', 'public.account_closure_overview()', 'public.close_account(text[], text)',
    'public.account_closure_state()', 'public.studio_closures()', 'public.studio_closure_user(uuid)',
    'public.studio_refund_open_closed(uuid, text, timestamp with time zone, text)', 'public.studio_refund_hold(uuid, text)', 'public.studio_holidays()',
    'public.studio_holiday_add(date, text, text)', 'public.studio_holiday_remove(date)', 'public.studio_holiday_year_confirm(integer, text)',
    'public.studio_retention_check()', 'public.studio_retention()', 'public.studio_retention_hold(text, text)', 'public.studio_retention_release(uuid)',
    'public.studio_readiness()', 'public.studio_readiness_set(text, text, text)']) f
), tables as (
  select t from unnest(array['private.seller_history', 'private.feature_switches', 'private.account_closures', 'private.closed_account_identity',
    'private.holiday_years', 'private.holidays', 'private.retention_policies', 'private.retention_holds', 'private.retention_runs', 'private.readiness_items']) t
), switches as (
  select case when to_regclass('private.feature_switches') is null then null
    else query_to_xml('select name, enabled from private.feature_switches where enabled', true, false, '')::text end as body
)
select
  to_regclass('private.seller_history') is not null and to_regprocedure('public.studio_seller_history(integer)') is not null as m18,
  to_regclass('private.account_closures') is not null and to_regprocedure('public.close_account(text[], text)') is not null as m19,
  to_regclass('private.holidays') is not null and to_regprocedure('public.studio_refund_hold(uuid, text)') is not null as m20,
  to_regclass('private.retention_runs') is not null and to_regprocedure('public.studio_readiness()') is not null as m21,
  (select coalesce(bool_and(to_regprocedure(f) is not null and has_function_privilege('authenticated', to_regprocedure(f)::oid, 'execute')), false) from calls) as authenticated_calls,
  (select coalesce(bool_or(has_function_privilege('anon', to_regprocedure(f)::oid, 'execute')), false) from calls where to_regprocedure(f) is not null) as anon_calls,
  (select coalesce(bool_or(has_table_privilege(r, to_regclass(t)::oid, 'select, insert, update, delete')), false)
    from tables cross join unnest(array['anon', 'authenticated', 'service_role']) r where to_regclass(t) is not null) as api_tables,
  (select body like '%account_closure%' from switches) as closure_on,
  (select body like '%retention_destruction%' from switches) as destruction_on,
  case when to_regclass('private.retention_runs') is null then null
    when to_regclass('cron.job') is null then 0
    else (xpath('//n/text()', query_to_xml($q$select count(*) as n from cron.job where command ilike '%retention%'$q$, false, false, '')))[1]::text::integer end as scheduled_retention;
