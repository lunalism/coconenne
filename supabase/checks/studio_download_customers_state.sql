-- Read-only state check for migration 15 (20261225000000_studio_download_customers.sql). Run after migration 14.
-- Before applying: false, false, false, false, false, false, 0.
-- After applying:  true,  true,  true,  false, false, false, 0   (save_events stays 0 until tracking is deployed and used).
-- (functions: the five functions exist (two private helpers, three Studio readers, record_download_save);
--  save_table_rls: table download_save_events exists with row level security on;
--  authenticated_calls: authenticated may execute the three Studio readers (each refuses non-operators inside) and
--  record_download_save (which checks the attempt's own customer and session);
--  anon_calls: anon may execute any of them; authenticated_calls_helpers: authenticated may execute a private helper;
--  api_reads_table: anon or authenticated may select from the table directly; save_events: rows in the table.)
-- Writes nothing.
select
  to_regprocedure('public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer)') is not null
    and to_regprocedure('public.studio_download_customers(date, date, text, text, text, uuid, integer, integer)') is not null
    and to_regprocedure('public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer)') is not null
    and to_regprocedure('public.record_download_save(uuid, uuid)') is not null
    and to_regprocedure('private.studio_download_scope(date, date, text, text, text, uuid)') is not null as functions,
  coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.download_save_events')), false) as save_table_rls,
  coalesce((select has_function_privilege('authenticated', 'public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer)', 'execute')
      and has_function_privilege('authenticated', 'public.studio_download_customers(date, date, text, text, text, uuid, integer, integer)', 'execute')
      and has_function_privilege('authenticated', 'public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer)', 'execute')
      and has_function_privilege('authenticated', 'public.record_download_save(uuid, uuid)', 'execute')
    where to_regprocedure('public.record_download_save(uuid, uuid)') is not null), false) as authenticated_calls,
  coalesce((select has_function_privilege('anon', 'public.studio_download_attempts(date, date, text, text, text, uuid, boolean, integer, integer)', 'execute')
      or has_function_privilege('anon', 'public.studio_download_customers(date, date, text, text, text, uuid, integer, integer)', 'execute')
      or has_function_privilege('anon', 'public.studio_download_activity(date, date, text, text, text, uuid, boolean, integer, integer)', 'execute')
      or has_function_privilege('anon', 'public.record_download_save(uuid, uuid)', 'execute')
    where to_regprocedure('public.record_download_save(uuid, uuid)') is not null), false) as anon_calls,
  coalesce((select has_function_privilege('authenticated', 'private.studio_download_scope(date, date, text, text, text, uuid)', 'execute')
    where to_regprocedure('private.studio_download_scope(date, date, text, text, text, uuid)') is not null), false) as authenticated_calls_helpers,
  coalesce((select has_table_privilege('authenticated', 'public.download_save_events', 'select')
      or has_table_privilege('anon', 'public.download_save_events', 'select')
      or has_table_privilege('authenticated', 'public.download_save_events', 'insert')
    where to_regclass('public.download_save_events') is not null), false) as api_reads_table,
  case when to_regclass('public.download_save_events') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.download_save_events', false, false, '')))[1]::text::integer end as save_events;
