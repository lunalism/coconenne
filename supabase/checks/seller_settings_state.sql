-- Read-only state check for migration 9 (20261219000000_seller_settings.sql).
-- Run before applying (expected: false, 0, false, false, false, false) and after
-- (expected: true, 3, true, false, true, false). Any other combination is a partial state:
-- see docs/SUPABASE_SETUP.md §1.7. After migration 9 also run supabase/checks/seller_settings_rows.sql.
select
  to_regclass('private.seller_settings') is not null as settings_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('seller_info', 'studio_seller_settings', 'studio_seller_settings_save')) as seller_functions,
  coalesce((select has_function_privilege('anon', 'public.seller_info()', 'execute')
    where to_regprocedure('public.seller_info()') is not null), false) as anon_reads_seller_info,
  coalesce((select has_function_privilege('anon', 'public.studio_seller_settings_save(jsonb, integer)', 'execute')
    where to_regprocedure('public.studio_seller_settings_save(jsonb, integer)') is not null), false) as anon_saves_seller,
  coalesce((select has_function_privilege('authenticated', 'public.studio_seller_settings_save(jsonb, integer)', 'execute')
    where to_regprocedure('public.studio_seller_settings_save(jsonb, integer)') is not null), false) as authenticated_saves_seller,
  (select count(*) > 0 from information_schema.role_table_grants where table_schema = 'private' and table_name = 'seller_settings'
    and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')) as api_privileges_on_seller_settings;
