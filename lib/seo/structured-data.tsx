import 'server-only';
import { trackingConfig } from '@/lib/analytics/server';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { localePath, localeSettings, type Locale } from '@/lib/i18n/config';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { graph, organization, serializeJsonLd, website, type Node } from '@/lib/seo/jsonld';
import { decide, pagePath, type SeoPage } from '@/lib/seo/policy';

export type StructuredContext = {
  /** This page's own absolute URL (lib/seo/policy.ts). A diary colour's page names itself here, and its product by the page that stands for it. */
  canonical: string;
  locale: Locale;
  /** BCP 47 tag of the page language. */
  language: string;
  /** Storefront languages public right now (Studio), as BCP 47 tags. */
  publicLanguages: readonly string[];
};

/**
 * While visits are counted: this page is there for everybody, under this address (components/visitor-tracker.tsx). Nothing
 * otherwise, and nothing on an operator's preview of a language. StructuredData brings it; a page without one sets it itself.
 */
export async function VisitMark({ page }: { page: SeoPage }) {
  if (!trackingConfig()) return null;
  const [locale, availability] = await Promise.all([currentLocale(), currentAvailability()]);
  return availability.public.includes(locale) ? <span hidden data-countable={localePath(locale, pagePath(page))} /> : null;
}

/**
 * The page's JSON-LD (SEO Phase 3, DEC-088), from the same policy decision as its metadata: none on an operator
 * preview of an unpublished language (audience private). Every page carries the one Organization; home pages add the
 * WebSite. Reads only what the page and footer already read (publication, seller details; both cached per request).
 * Pages are rendered per request, so a published or withdrawn product or language changes this without a redeploy.
 */
export async function StructuredData({ page, nodes, home = false }: { page: SeoPage; nodes: (context: StructuredContext) => Node[]; home?: boolean }) {
  const [locale, availability, seller] = await Promise.all([currentLocale(), currentAvailability(), sellerInfo()]);
  const decision = decide(page, locale, { mode: 'disabled', publicLocales: availability.public });
  if (decision.audience === 'private') return null;
  const publicLanguages = availability.public.map((code) => localeSettings[code].htmlLang);
  const context: StructuredContext = { canonical: decision.self, locale, language: localeSettings[locale].htmlLang, publicLanguages };
  const legalName = seller.known ? seller.values.business_name : null;
  const body = graph([organization({ legalName }), ...(home ? [website({ languages: publicLanguages })] : []), ...nodes(context)]);
  const data = <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(body) }} />;
  return <>{data}<VisitMark page={page} /></>;
}
