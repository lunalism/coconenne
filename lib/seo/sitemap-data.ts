import 'server-only';
import { countableAddress } from '@/lib/analytics/policy';
import { publishedApps } from '@/lib/apps/server';
import { beforeMigration, publicFetch } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import { allOpen } from '@/lib/commerce/controls';
import { publicListings } from '@/lib/commerce/listings';
import { publicOffers } from '@/lib/commerce/offers';
import { outsideViews, workbookSlugs } from '@/lib/commerce/outside';
import type { SaleItem } from '@/lib/commerce/readiness';
import { koreanFreeAccess } from '@/lib/delivery/korean-free-workbook';
import { loadLocaleAvailability } from '@/lib/i18n/availability';
import type { Locale } from '@/lib/i18n/config';
import { publicationSource } from '@/lib/i18n/publication';
import { publishedCatalog } from '@/lib/seo/catalog';
import { publishedContent } from '@/lib/seo/content';
import { indexingMode, indexingOn } from '@/lib/seo/indexing';
import { representatives, workbookListed, workbookReaders } from '@/lib/seo/listed';
import { candidatePages, decide, pagePath, sitemapUrls, type SitemapUrl, type WorkbookEntry } from '@/lib/seo/policy';
import { searchSettingsKept } from '@/lib/seo/settings-server';
import type { SearchSettings } from '@/lib/seo/settings';
import { salesMode, switchedOn } from '@/lib/site/switches';

export type SitemapState = { status: 'off' } | { status: 'unavailable' } | { status: 'ok'; byLocale: Map<Locale, SitemapUrl[]>; /** Pages for 방문 분석, by language. */ counted: Map<Locale, number>; /** For every diary colour, the one whose page stands for it. */ stands: ReadonlyMap<string, string>; /** What is left out on purpose, for Studio. */ left: { colours: number; workbooks: string[] } };

/** The monthly workbooks and whether each is on sale, by the same rule as the button on its page. */
async function workbooks(items: ReadonlyMap<string, SaleItem>, hidden: ReadonlySet<string>): Promise<WorkbookEntry[]> {
  if (salesMode() !== 'external') return workbookSlugs.map((slug) => ({ slug, explained: workbookReaders(slug)!, listed: items.has(slug) }));
  if (!switchedOn('external_links')) return [];
  const read = (name: string) => publicFetch(name, {}, { next: { revalidate: ages.list, tags: [tags.all, tags.offers] } });
  const [offers, pages] = await Promise.all([read('external_sale'), read('external_listings')]);
  const failed = [offers, pages].find((answer) => answer?.error && !beforeMigration(answer.error));
  if (failed) throw new Error('outside offers could not be read');
  const stored = publicOffers(offers?.data), shown = publicListings(pages?.data);
  const views = Object.fromEntries((['ko', 'en', 'ja'] as const).map((locale) => [locale, outsideViews({ items, stored, pages: shown, hidden, controls: allOpen, locale })]));
  return workbookSlugs.map((slug) => { const explained = workbookReaders(slug)!; return { slug, explained, listed: workbookListed(views[explained].get(slug)) }; });
}

/**
 * Sitemap URLs per public storefront language, from the same policy and publication data as page metadata, all of it kept
 * answers with tags (lib/cache). Languages with no primary page are left out. 'unavailable' when any of it cannot be read: a
 * sitemap without its products would tell crawlers that those pages are gone.
 */
export async function sitemapPages(): Promise<Exclude<SitemapState, { status: 'off' }>> {
  try {
    const [availability, catalog, content, apps, settings] = await Promise.all([loadLocaleAvailability(publicationSource('cached')), publishedCatalog(), publishedContent(), publishedApps(), searchSettingsKept()]);
    if (availability.source === 'fallback') throw new Error('language publication could not be read');
    const stands = representatives([...catalog.values()].filter((item) => !content.hidden.has(item.slug)));
    const books = await workbooks(catalog, content.hidden);
    const pages = candidatePages([...catalog.values()].map((item) => ({ slug: item.slug, category: item.category, representative: stands.get(item.slug) })),
      { workbooks: books, faq: settings.faq, koreanFreePublic: koreanFreeAccess().state === 'public', apps, ...content });
    // What would be listed. Whether anything is listed at all is asked in sitemapState.
    const context = { mode: 'enabled' as const, publicLocales: availability.public };
    const byLocale = new Map<Locale, SitemapUrl[]>();
    for (const locale of availability.public) {
      const urls = sitemapUrls(locale, pages, context);
      if (urls.length) byLocale.set(locale, urls);
    }
    // Every page that is written for the readers of a language and may be counted there, each colour of a diary by itself.
    const counted = new Map(availability.public.map((locale) => [locale, pages.filter((page) => decide(page, locale, context).audience === 'primary' && countableAddress(pagePath(page))).length]));
    return { status: 'ok', byLocale, counted, stands, left: { colours: [...stands].filter(([slug, one]) => slug !== one).length, workbooks: books.filter((book) => !book.listed).map((book) => book.slug) } };
  } catch (error) {
    console.error('sitemap: read failed', error instanceof Error ? error.message : error);
    return { status: 'unavailable' };
  }
}

/** The sitemaps as crawlers get them. 'off' while indexing is disabled: nothing is advertised. */
export async function sitemapState(): Promise<SitemapState> {
  let settings: SearchSettings;
  try { settings = await searchSettingsKept(); } catch (error) {
    console.error('sitemap: search settings could not be read', error instanceof Error ? error.message : error);
    return { status: 'unavailable' };
  }
  return indexingOn(indexingMode(settings)) ? sitemapPages() : { status: 'off' };
}

const headers = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' };
export const xmlResponse = (body: string) => new Response(body, { headers });
/** Not advertised (indexing off, unknown or unpublished language, or nothing to list): a plain 404, never an empty sitemap. */
export const sitemapNotFound = () => new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
/** Catalog unreadable: ask crawlers to come back rather than tell them the product pages are gone. */
export const sitemapUnavailable = () => new Response('Temporarily unavailable\n', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '3600', 'Cache-Control': 'no-store' } });
