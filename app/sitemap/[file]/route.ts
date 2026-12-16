import { isLocale } from '@/lib/i18n/config';
import { urlsetXml } from '@/lib/seo/sitemap';
import { sitemapNotFound, sitemapState, sitemapUnavailable, xmlResponse } from '@/lib/seo/sitemap-data';

export const dynamic = 'force-dynamic';

/** /sitemap/<locale>.xml: one public storefront language's indexable pages (SEO Phase 2, DEC-087). */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const locale = /^([a-z]{2,3})\.xml$/.exec(file)?.[1];
  if (!isLocale(locale)) return sitemapNotFound();
  const state = await sitemapState();
  if (state.status === 'unavailable') return sitemapUnavailable();
  const urls = state.status === 'ok' ? state.byLocale.get(locale) : undefined;
  return urls ? xmlResponse(urlsetXml(urls)) : sitemapNotFound();
}
