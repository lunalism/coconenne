-- Read-only. One row per kind of product: what is registered, priced, uploaded, verified and orderable. Writes nothing.
-- orderable and reason come from the same function the storefront reads (public.catalog_sale).
select c.kind as category_kind, c.code as category, coalesce(p.target_language, '-') as practises, p.status, s.orderable, coalesce(s.reason, '-') as reason,
  count(*) as products, count(p.price_krw) as priced, min(p.price_krw) as lowest, max(p.price_krw) as highest,
  count(p.current_asset_version_id) as with_pdf_version, count(o.id) as with_file_in_storage,
  count(*) filter (where v.ok) as latest_check_passed
from public.products p
left join public.product_categories c on c.id = p.category_id
left join public.catalog_sale() s on s.slug = p.slug
left join public.asset_versions a on a.id = p.current_asset_version_id
left join storage.objects o on o.bucket_id = a.storage_bucket and o.name = a.object_path
left join lateral (select x.ok from public.asset_verifications x where x.asset_version_id = a.id order by x.id desc limit 1) v on true
group by 1, 2, 3, 4, 5, 6
order by 1, 2, 3, 4, 5, 6;
