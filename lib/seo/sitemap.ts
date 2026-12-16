// Sitemap XML (SEO Phase 2, DEC-087). Pure module: relative imports only.
//
// /sitemap.xml is a sitemap index of /sitemap/<locale>.xml, one per public storefront language that has at least one
// indexable page. Each language file lists only that language's primary pages (lib/seo/policy.ts), with xhtml:link
// hreflang alternates for pages that have published translations. No <lastmod>: catalog_sale carries no reliable
// modification time and a build time is not a content change (Google uses lastmod only when it is accurate).
// No <priority> or <changefreq>: Google ignores both.
import type { Locale } from '../i18n/config.ts';
import { canonicalOrigin, type SitemapUrl } from './policy.ts';

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const sitemapPath = (locale: Locale) => `/sitemap/${locale}.xml`;

export function urlsetXml(urls: readonly SitemapUrl[]): string {
  const hasAlternates = urls.some((url) => url.alternates);
  const body = urls.map((url) => {
    const links = url.alternates ? Object.entries(url.alternates)
      .map(([lang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${escapeXml(lang)}" href="${escapeXml(href)}"/>`).join('') : '';
    return `  <url>\n    <loc>${escapeXml(url.loc)}</loc>${links}\n  </url>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${hasAlternates ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>\n${body}\n</urlset>\n`;
}

export function sitemapIndexXml(localesWithUrls: readonly Locale[]): string {
  const body = localesWithUrls.map((locale) => `  <sitemap>\n    <loc>${escapeXml(`${canonicalOrigin}${sitemapPath(locale)}`)}</loc>\n  </sitemap>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}
