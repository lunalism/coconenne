import { sitemapIndexXml } from '@/lib/seo/sitemap';
import { sitemapNotFound, sitemapState, sitemapUnavailable, xmlResponse } from '@/lib/seo/sitemap-data';

// Read per request: language and product publication change from Studio without a redeploy (cached reads, tagged).
export const dynamic = 'force-dynamic';

/** Sitemap index of the per-language sitemaps (SEO Phase 2, DEC-087). 404 while indexing is off. */
export async function GET() {
  const state = await sitemapState();
  if (state.status === 'unavailable') return sitemapUnavailable();
  if (state.status === 'off' || state.byLocale.size === 0) return sitemapNotFound();
  return xmlResponse(sitemapIndexXml([...state.byLocale.keys()]));
}
