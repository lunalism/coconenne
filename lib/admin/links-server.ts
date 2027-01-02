import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import { studioCatalog } from '@/lib/admin/catalog-server';
import { linkRows, linkTotals, type LinkRow, type PriceCheck } from '@/lib/admin/links';
import { listingViews, type ListingRow } from '@/lib/admin/listings';
import type { OffersData } from '@/lib/admin/offers';
import { studioPath, studioRegisterOpen } from '@/lib/admin/paths';
import { saleControls } from '@/lib/commerce/controls-server';
import { saleEverywhere } from '@/lib/commerce/sale';
import { diaryPreviewGroup } from '@/lib/diary-previews';
import { latestOf } from '@/lib/goods/studio';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
export type Links = { rows: LinkRow[]; totals: ReturnType<typeof linkTotals>; failed: string[]; /** When all pages were last compared with the store; null if never. */ comparedAt: string | null };

/** Every product with its store pages. Read only. `offers` and `listings`: null where they could not be read; the list then says so. */
export async function studioLinks(supabase: Client, offers: OffersData | null, listings: readonly ListingRow[] | null): Promise<Links> {
  const [{ rows, failed, pdfs, about }, views, controls, { data }] = await Promise.all([studioCatalog(supabase), saleEverywhere(), saleControls(), supabase.rpc('studio_mcp')]);
  const check = (data as { check?: PriceCheck } | null)?.check, compared = check && Array.isArray(check.rows) ? check : null, pages = listingViews(listings ?? []);
  const made = linkRows({ rows, about, products: offers?.products ?? [], offers: offers?.offers ?? [], listings: pages, compared, controls, views, pdfs: new Map(pdfs.map((row) => [row.key, row.current && row.content ? row.content : latestOf(row)])), path: studioPath('links'), editGoods: studioRegisterOpen,
    diaryOf: (one) => (one.series === 'coconenne-diary' ? diaryPreviewGroup({ durationMonths: one.duration_months, dated: one.dated, yearFrom: one.year_from, yearTo: one.year_to } as Parameters<typeof diaryPreviewGroup>[0])?.key ?? null : null) });
  return { rows: made, totals: linkTotals(made, pages), failed: [...new Set([...failed, ...(offers ? [] : ['따로 저장한 판매 링크']), ...(listings ? [] : ['공통 판매 페이지']), ...(views ? [] : ['판매 상태'])])], comparedAt: compared?.at ?? null };
}
