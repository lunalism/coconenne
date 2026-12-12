-- Read-only state check for migration 13 (20261223000000_import_batches.sql). Run after migration 12.
-- Before applying: false, 0, false, false, 0. After: true, 6, true, false, 0.
-- (batch_tables: both tables exist; batch_functions: the six functions, including studio_set_products_status; authenticated_publishes_selected;
-- anon_publishes_selected; batches: rows in import_batches.) Also run supabase/checks/diary_series_rows.sql
-- before and after: its five counts must not change.
select
  to_regclass('public.import_batches') is not null and to_regclass('public.import_batch_items') is not null as batch_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('studio_import_open', 'studio_import_note', 'studio_import_close', 'studio_import_state', 'studio_publish_products', 'studio_set_products_status')) as batch_functions,
  coalesce((select has_function_privilege('authenticated', 'public.studio_publish_products(text[])', 'execute')
    where to_regprocedure('public.studio_publish_products(text[])') is not null), false) as authenticated_publishes_selected,
  coalesce((select has_function_privilege('anon', 'public.studio_publish_products(text[])', 'execute')
    where to_regprocedure('public.studio_publish_products(text[])') is not null), false) as anon_publishes_selected,
  case when to_regclass('public.import_batches') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.import_batches', false, false, '')))[1]::text::integer end as batches;
