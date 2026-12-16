-- Read-only state check for migration 17 (20261227000000_storefront_locales.sql, Studio → 설정 → 언어 관리).
-- Before applying, expected (one row):
--   locales_table false, locale_functions 0, anon_reads_publication false, anon_sets_locale false,
--   authenticated_sets_locale false, service_role_sets_locale false, api_privileges_on_locales false, korean_published null
-- After applying, expected:
--   locales_table true, locale_functions 3, anon_reads_publication true, anon_sets_locale false,
--   authenticated_sets_locale true, service_role_sets_locale false, api_privileges_on_locales false, korean_published true
-- Any other combination is a partial state: see docs/SUPABASE_SETUP.md §1.14. Then run storefront_locales_rows.sql.
-- Independent of migration 16 (refund settlement): the result is the same whether 16 is applied or not.
select
  to_regclass('private.storefront_locales') is not null as locales_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('storefront_locale_publication', 'studio_storefront_locales', 'studio_storefront_locale_set')) as locale_functions,
  coalesce((select has_function_privilege('anon', 'public.storefront_locale_publication()', 'execute')
    where to_regprocedure('public.storefront_locale_publication()') is not null), false) as anon_reads_publication,
  coalesce((select has_function_privilege('anon', 'public.studio_storefront_locale_set(text, boolean, integer)', 'execute')
    where to_regprocedure('public.studio_storefront_locale_set(text, boolean, integer)') is not null), false) as anon_sets_locale,
  coalesce((select has_function_privilege('authenticated', 'public.studio_storefront_locale_set(text, boolean, integer)', 'execute')
    where to_regprocedure('public.studio_storefront_locale_set(text, boolean, integer)') is not null), false) as authenticated_sets_locale,
  coalesce((select has_function_privilege('service_role', 'public.studio_storefront_locale_set(text, boolean, integer)', 'execute')
    where to_regprocedure('public.studio_storefront_locale_set(text, boolean, integer)') is not null), false) as service_role_sets_locale,
  (select count(*) > 0 from information_schema.role_table_grants where table_schema = 'private' and table_name = 'storefront_locales'
    and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')) as api_privileges_on_locales,
  -- Evaluated only when the table exists (query_to_xml parses its text at run time, so the check also runs before 17).
  case when to_regclass('private.storefront_locales') is not null then (xpath('/row/published/text()',
    query_to_xml('select published from private.storefront_locales where locale = ''ko''', false, true, '')))[1]::text::boolean
  end as korean_published;
