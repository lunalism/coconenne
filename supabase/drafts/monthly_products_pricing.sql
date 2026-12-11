-- DRAFT — not a migration. Run manually in the Supabase SQL Editor only after migration 7
-- (20261217000000_bank_transfer_checkout.sql) and only when the owner decides to. See README.md.
--
-- Approved by the owner (session 23): all 12 monthly issues at KRW 1,500 each, individual orders only.
-- Sets the Korean display title, the price, and the storefront fields the site already shows for these
-- issues: the reviewed series description (lib/catalog.ts issueSummary), the existing site cover
-- (/covers/bimoji-monthly-NN.jpg), the month as display order and as issue month (no issue year: the
-- issues do not state one; migration 7 sets the same month on issues registered before it). It does NOT change status: every issue stays a draft
-- until its paid file is uploaded and verified, the purchase and download notices are approved and
-- active, and at least one payment account is active (Studio → 상품 shows what is missing). A price
-- alone never opens sales.
-- Existing orders keep their own title_snapshot and price_krw. Idempotent.
-- After this, change prices in Studio → 상품 (audited), not with SQL.

update public.products p
set title = v.title, price_krw = 1500,
  description = '하루 3쪽씩 단어 5개, 일상 표현 3개, 응용 문장 1개를 회색 견본을 따라 쓴 뒤 직접 써 보는 월간 일본어 손글씨 교재입니다. 한자 위 후리가나와 로마자, 한국어 뜻을 함께 싣습니다.',
  cover_path = '/covers/' || v.slug || '.jpg', sort_order = substr(v.slug, 16)::integer, issue_month = substr(v.slug, 16)::integer
from (values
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
) as v(slug, title)
where p.slug = v.slug
  and (p.title is distinct from v.title or p.price_krw is distinct from 1500 or p.description is null or p.cover_path is null
    or p.issue_month is distinct from substr(v.slug, 16)::integer);

insert into public.audit_events (kind, detail)
select 'product_price_bulk', jsonb_build_object('source', 'supabase/drafts/monthly_products_pricing.sql', 'price_krw', 1500)
where not exists (select 1 from public.audit_events where kind = 'product_price_bulk'
  and detail ->> 'source' = 'supabase/drafts/monthly_products_pricing.sql');

-- Check: expect 12 rows, price 1500, status draft, and orderable false until every requirement is met.
select p.slug, p.title, p.status, p.price_krw, private.product_blockers(p.id) as blockers
from public.products p
where p.slug like 'bimoji-monthly-%'
order by p.slug;
