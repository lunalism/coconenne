-- Read-only row counts around migration 12 (20261222000000_diary_series.sql). Run before and after applying:
-- all five numbers must be identical (the migration writes no product, price, order or notice row).
select
  (select count(*) from public.products) as products,
  (select count(*) from public.products where status = 'published') as published,
  (select count(*) from public.products where price_krw is not null) as priced,
  (select count(*) from public.orders) as orders,
  (select count(*) from public.consent_documents where status = 'active') as active_notices;
