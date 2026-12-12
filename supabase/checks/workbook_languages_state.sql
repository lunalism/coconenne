-- Read-only state check for migration 14 (20261224000000_workbook_languages.sql). Run after migration 13.
-- Before applying: false, 0, false, false, 0, 0. After applying (before any Studio entry): true, 6, true, false, 0, N
-- where N is the number of workbook-kind products (all 미설정). After the owner enters the confirmed values for the 12
-- monthly workbooks in Studio (SUPABASE_SETUP §1.12), products_with_language counts them (the free workbook is not a product row).
-- (language_columns: both product columns exist; languages: rows in the vocabulary; authenticated_sets_language;
-- anon_sets_language; products_with_language: products with either value set; workbooks_without_language.)
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'target_language')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'explanation_language') as language_columns,
  case when to_regclass('public.product_languages') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.product_languages', false, false, '')))[1]::text::integer end as languages,
  coalesce((select has_function_privilege('authenticated', 'public.studio_set_product_language(text[], text, text)', 'execute')
    where to_regprocedure('public.studio_set_product_language(text[], text, text)') is not null), false) as authenticated_sets_language,
  coalesce((select has_function_privilege('anon', 'public.studio_set_product_language(text[], text, text)', 'execute')
    where to_regprocedure('public.studio_set_product_language(text[], text, text)') is not null), false) as anon_sets_language,
  case when to_regclass('public.product_languages') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.products where target_language is not null or explanation_language is not null', false, false, '')))[1]::text::integer end as products_with_language,
  case when to_regclass('public.product_languages') is null then 0
    else (xpath('//n/text()', query_to_xml('select count(*) as n from public.products p join public.product_categories c on c.id = p.category_id where c.kind = ''workbook'' and p.target_language is null and p.explanation_language is null', false, false, '')))[1]::text::integer end as workbooks_without_language;
