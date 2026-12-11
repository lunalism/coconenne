-- Read-only state check for migration 5 (studio_metrics). Safe before and after; use it instead of
-- verify.sql between migrations 5 and 6 (verify.sql names migration 6's functions and fails until then).
-- Expected after migration 5: applied true, authenticated_reads_metrics true, anon_reads_metrics false,
-- metrics_security_invoker true. Before migration 5: applied false and the other three null.
select
  to_regprocedure('public.studio_metrics(date, date, text)') is not null as applied,
  case when to_regprocedure('public.studio_metrics(date, date, text)') is not null
    then has_function_privilege('authenticated', 'public.studio_metrics(date, date, text)', 'execute') end as authenticated_reads_metrics,
  case when to_regprocedure('public.studio_metrics(date, date, text)') is not null
    then has_function_privilege('anon', 'public.studio_metrics(date, date, text)', 'execute') end as anon_reads_metrics,
  (select not p.prosecdef from pg_proc p where p.oid = to_regprocedure('public.studio_metrics(date, date, text)')) as metrics_security_invoker;
