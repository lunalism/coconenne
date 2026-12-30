import 'server-only';
import { issues } from '@/lib/catalog';
import { publishedApps } from '@/lib/apps/server';
import { koreanFreeAccess } from '@/lib/delivery/korean-free-workbook';
import { loadLocaleAvailability } from '@/lib/i18n/availability';
import type { Locale } from '@/lib/i18n/config';
import { publicationSource } from '@/lib/i18n/publication';
import { publishedCatalog } from '@/lib/seo/catalog';
import { publishedContent } from '@/lib/seo/content';
import { indexingMode, indexingOn } from '@/lib/seo/indexing';
import { candidatePages, sitemapUrls, type SitemapUrl } from '@/lib/seo/policy';

export type SitemapState = { status: 'off' } | { status: 'unavailable' } | { status: 'ok'; byLocale: Map<Locale, SitemapUrl[]> };

/**
 * Sitemap URLs per public storefront language, from the same policy and publication data as page metadata:
 * the cached language publication read (tag storefront-locales; Korean only if it fails), the cached catalog read
 * (tag catalog-sale; 'unavailable' if it fails) and the English free workbook's delivery setting. Languages with no
 * primary page are left out. 'off' while indexing is disabled: nothing is advertised.
 */
export async function sitemapState(): Promise<SitemapState> {
  const mode = indexingMode();
  if (!indexingOn(mode)) return { status: 'off' };
  const availability = await loadLocaleAvailability(publicationSource('cached'));
  let catalog, content, apps;
  try {
    [catalog, content, apps] = await Promise.all([publishedCatalog(), publishedContent(), publishedApps()]);
  } catch (error) {
    console.error('sitemap: catalog read failed', error instanceof Error ? error.message : error);
    return { status: 'unavailable' };
  }
  const pages = candidatePages(catalog, { issueSlugs: issues.map((issue) => issue.slug), koreanFreePublic: koreanFreeAccess().state === 'public', apps, ...content });
  const context = { mode, publicLocales: availability.public };
  const byLocale = new Map<Locale, SitemapUrl[]>();
  for (const locale of availability.public) {
    const urls = sitemapUrls(locale, pages, context);
    if (urls.length) byLocale.set(locale, urls);
  }
  return { status: 'ok', byLocale };
}

const headers = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' };
export const xmlResponse = (body: string) => new Response(body, { headers });
/** Not advertised (indexing off, unknown or unpublished language, or nothing to list): a plain 404, never an empty sitemap. */
export const sitemapNotFound = () => new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
/** Catalog unreadable: ask crawlers to come back rather than tell them the product pages are gone. */
export const sitemapUnavailable = () => new Response('Temporarily unavailable\n', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '3600', 'Cache-Control': 'no-store' } });
