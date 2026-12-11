-- DRAFT — not a migration. Run manually in the Supabase SQL Editor only when
-- the owner decides to. See supabase/drafts/README.md.
--
-- Renames the 12 monthly draft products registered with the earlier Japanese
-- display titles to the Korean display titles (DEC-038). Changes only `title`,
-- and only on rows that still carry the old title: slug, status, price_krw and
-- assets are untouched. Idempotent: a second run updates 0 rows.

update public.products as p
set title = v.title
from (values
  ('bimoji-monthly-01', '365日の美文字習慣 — 1월호', '365일 일본어 바른 글씨 습관 — 1월호'),
  ('bimoji-monthly-02', '365日の美文字習慣 — 2월호', '365일 일본어 바른 글씨 습관 — 2월호'),
  ('bimoji-monthly-03', '365日の美文字習慣 — 3월호', '365일 일본어 바른 글씨 습관 — 3월호'),
  ('bimoji-monthly-04', '365日の美文字習慣 — 4월호', '365일 일본어 바른 글씨 습관 — 4월호'),
  ('bimoji-monthly-05', '365日の美文字習慣 — 5월호', '365일 일본어 바른 글씨 습관 — 5월호'),
  ('bimoji-monthly-06', '365日の美文字習慣 — 6월호', '365일 일본어 바른 글씨 습관 — 6월호'),
  ('bimoji-monthly-07', '365日の美文字習慣 — 7월호', '365일 일본어 바른 글씨 습관 — 7월호'),
  ('bimoji-monthly-08', '365日の美文字習慣 — 8월호', '365일 일본어 바른 글씨 습관 — 8월호'),
  ('bimoji-monthly-09', '365日の美文字習慣 — 9월호', '365일 일본어 바른 글씨 습관 — 9월호'),
  ('bimoji-monthly-10', '365日の美文字習慣 — 10월호', '365일 일본어 바른 글씨 습관 — 10월호'),
  ('bimoji-monthly-11', '365日の美文字習慣 — 11월호', '365일 일본어 바른 글씨 습관 — 11월호'),
  ('bimoji-monthly-12', '365日の美文字習慣 — 12월호', '365일 일본어 바른 글씨 습관 — 12월호')
) as v(slug, old_title, title)
where p.slug = v.slug and p.title = v.old_title;

-- Check: expect 12 rows with the Korean titles, status and price unchanged.
select slug, title, status, price_krw
from public.products
where slug like 'bimoji-monthly-%'
order by slug;
