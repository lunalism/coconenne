-- DRAFT — not a migration. Run manually in the Supabase SQL Editor only when
-- the owner decides to register the catalog. See supabase/drafts/README.md.
--
-- Registers the 12 monthly issues of 365일 일본어 바른 글씨 습관 (printed
-- cover title 365日の美文字習慣) as draft products.
-- price_krw stays NULL: prices are undecided (DEC-037). Draft rows are not
-- readable by customers (products_read policy), place_order refuses them,
-- and set_product_status refuses to publish without a price and a verified
-- current asset. Idempotent: existing slugs are left untouched.
-- The free workbook is not a product and is not registered here.

insert into public.products (slug, title)
values
  ('bimoji-monthly-01', '365일 일본어 바른 글씨 습관 — 1월호'),
  ('bimoji-monthly-02', '365일 일본어 바른 글씨 습관 — 2월호'),
  ('bimoji-monthly-03', '365일 일본어 바른 글씨 습관 — 3월호'),
  ('bimoji-monthly-04', '365일 일본어 바른 글씨 습관 — 4월호'),
  ('bimoji-monthly-05', '365일 일본어 바른 글씨 습관 — 5월호'),
  ('bimoji-monthly-06', '365일 일본어 바른 글씨 습관 — 6월호'),
  ('bimoji-monthly-07', '365일 일본어 바른 글씨 습관 — 7월호'),
  ('bimoji-monthly-08', '365일 일본어 바른 글씨 습관 — 8월호'),
  ('bimoji-monthly-09', '365일 일본어 바른 글씨 습관 — 9월호'),
  ('bimoji-monthly-10', '365일 일본어 바른 글씨 습관 — 10월호'),
  ('bimoji-monthly-11', '365일 일본어 바른 글씨 습관 — 11월호'),
  ('bimoji-monthly-12', '365일 일본어 바른 글씨 습관 — 12월호')
on conflict (slug) do nothing;

-- Check: expect 12 rows, all draft, all without price.
select slug, title, status, price_krw
from public.products
where slug like 'bimoji-monthly-%'
order by slug;
