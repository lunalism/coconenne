import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import type { LanguageState } from '@/lib/admin/languages';
import { studioLinks } from '@/lib/admin/links-server';
import type { ListingRow } from '@/lib/admin/listings';
import type { OffersData } from '@/lib/admin/offers';
import type { OpenFacts } from '@/lib/admin/open-status';
import { aiSupportFrom, type AiRow } from '@/lib/commerce/ai-support';
import { controlledView, saleControlsFrom, type ControlRow } from '@/lib/commerce/controls';
import { freeOffer, listingIds, builtInListings, publicListings } from '@/lib/commerce/listings';
import { saleEverywhere } from '@/lib/commerce/sale';
import { itemView, standsIn } from '@/lib/goods/goods';
import { goodsNow } from '@/lib/goods/server';
import { locales, type Locale } from '@/lib/i18n/config';
import { mcpSite } from '@/lib/mcp/site';
import { mcpAnswers, mcpKeyState, mcpSettingsFrom, type McpData } from '@/lib/mcp/studio';
import { indexingLock, indexingMode, indexingOn } from '@/lib/seo/indexing';
import { searchSettingsFrom, type SearchRow } from '@/lib/seo/settings';
import { sitemapPages } from '@/lib/seo/sitemap-data';
import { siteEnvironment } from '@/lib/site/environment';
import { switchedOn } from '@/lib/site/switches';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
type Known = Pick<OpenFacts, 'seller' | 'policies' | 'legal'> & { languages: Record<Locale, LanguageState> };

/** What the summary of 판매 준비 is made from: the same readings as the pages and the other screens. Nothing is written and nobody outside is asked. */
export async function openFacts(supabase: Client, known: Known): Promise<OpenFacts> {
  const [controls, offers, listings, search, ai, mcp, views, pages] = await Promise.all([supabase.rpc('studio_sale_controls'), supabase.rpc('studio_external_offers'), supabase.rpc('studio_external_listings'), supabase.rpc('studio_search'), supabase.rpc('studio_ai_support'), supabase.rpc('studio_mcp'), saleEverywhere(), sitemapPages()]);
  const links = await studioLinks(supabase, offers.error ? null : offers.data as OffersData, listings.error ? null : listings.data as ListingRow[] | null);
  const now = controls.error ? null : saleControlsFrom((controls.data as ControlRow[] | null)?.[0]?.data), { service, stage } = siteEnvironment(), linksOn = switchedOn('external_links');
  const goods = await Promise.all(locales.map(goodsNow)), paid = (locale: Locale, at: number) => goods[at].items.filter((item) => { const view = now && standsIn(item, locale) ? controlledView(itemView(item), now, locale) : null; return view?.state === 'on_sale' && view.offers.some((offer) => !offer.free); }).length;
  const open = listings.error ? null : publicListings({ listings: (listings.data as ListingRow[] | null) ?? [], held: [] }).listings, kept = search.error ? null : searchSettingsFrom((search.data as { settings?: SearchRow[] } | null)?.settings?.[0]?.data), desk = mcp.error ? null : mcp.data as McpData, today = new Date();
  return { ...known, service, place: service ? '운영 사이트' : stage === 'local' ? '내 컴퓨터 (시험용)' : '비공개 시험 사이트', linksOn, downloadsOn: switchedOn('free_downloads'), controls: now,
    selling: views && now ? Object.fromEntries(locales.map((locale, at) => [locale, [...views[locale].values()].filter((view) => view.state === 'on_sale').length + paid(locale, at)])) as Record<Locale, number> : null,
    freeFiles: mcpSite().freeHere.map((id) => builtInListings[id].title), freeOutside: open ? listingIds.filter((id) => !['diary', 'workbook'].includes(builtInListings[id].kind) && freeOffer(open, id)).length + goods[0].items.filter((item) => item.pdfs.some((pdf) => pdf.offer?.free && pdf.offer.state === 'on_sale')).length : null,
    links: links.rows, unread: links.failed, freeMismatch: goods[0].items.filter((item) => item.pdfs.some((pdf) => pdf.offer?.state === 'on_sale' && item.free !== (pdf.offer.priceMinor === 0))).map((item) => item.title),
    search: kept ? { lock: indexingLock(), on: indexingOn(indexingMode(kept)), pages: pages.status === 'ok' ? [...pages.byLocale.values()].flat().length : null } : null,
    assistant: desk && !ai.error ? { number: aiSupportFrom((ai.data as AiRow[] | null)?.[0]?.data)?.visible ?? false, lookups: mcpAnswers(mcpSettingsFrom(desk.settings[0]?.data), desk.keys.filter((key) => mcpKeyState(key, today) === 'active').length).length > 0 } : null };
}
