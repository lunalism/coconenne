-- Read-only state check for migration 12 (20261222000000_diary_series.sql).
-- Run before applying (expected: false, 0, false, false, false, true, 0) and after
-- (expected: true, 2, true, true, false, true, 0). Any other combination is a partial state:
-- see docs/SUPABASE_SETUP.md §1.10. Also run supabase/checks/diary_series_rows.sql before and after.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products'
    and column_name = 'series') as series_column,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('studio_set_series', 'studio_series_prices')) as series_functions,
  coalesce(pg_get_function_result(to_regprocedure('public.catalog_sale()')) like '%series text%', false) as catalog_sale_has_series,
  coalesce((select has_function_privilege('authenticated', 'public.studio_series_prices(text, jsonb, jsonb)', 'execute')
    where to_regprocedure('public.studio_series_prices(text, jsonb, jsonb)') is not null), false) as authenticated_prices_series,
  coalesce((select has_function_privilege('anon', 'public.studio_series_prices(text, jsonb, jsonb)', 'execute')
    where to_regprocedure('public.studio_series_prices(text, jsonb, jsonb)') is not null), false) as anon_prices_series,
  has_function_privilege('anon', 'public.catalog_sale()', 'execute') as anon_reads_catalog_sale,
  (select count(*) from public.products p where to_jsonb(p) ->> 'series' is not null) as series_members;
