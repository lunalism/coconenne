// Search policy of every public page family (SEO Phase 2, DEC-087). Pure module: relative imports only.
//
// Four separate questions, answered in separate places:
//   1. Is the language public?          lib/i18n/availability.ts (Studio, migration 17); previews are never public.
//   2. Is the product offered?         lib/seo/listed.ts for the workbooks, catalog_sale for the rest; the caller passes it.
//   3. Is the page meant for searchers of that storefront language?   `audience` below (the equivalence registry).
//   4. Is indexing on at all?           lib/seo/indexing.ts (fail-closed; off in production today).
// A page may be indexed only when all four say yes. Pages that never call this module keep the layout's
// `noindex, nofollow` (fail-closed default).
//
// Equivalence (hreflang) is explicit, never inferred from matching paths. The Korean storefront teaches Japanese
// handwriting, the English one Korean handwriting: /books and /en/books are different subjects and are NOT linked,
// nor are /free-workbook and /en/free-workbook/korean-handwriting. Only pages in the same `group` are translations
// of each other: the home pages (same shop), the diary catalog and each diary product (same products,
// sold in a Korean and an English edition, stated on every page), and FUMIUNE.
import { defaultLocale, localePath, localeSettings, locales, type Locale } from '../i18n/config.ts';
import { indexingOn, type IndexingMode } from './indexing.ts';

/** The one canonical origin (apex, https). Preview deployments and local servers still point here. */
export const canonicalOrigin = 'https://coconenne.net';
export const absoluteUrl = (path: string) => `${canonicalOrigin}${path === '/' ? '/' : path}`;

/**
 * primary    written for searchers of this storefront language: index, follow (when indexing is on), sitemap, hreflang.
 * secondary  real page, but for another audience or not yet available (another edition, a 準備中 page, sign-in):
 *            noindex, follow. Self-canonical; never canonicalised across languages (Google: canonical stays in-language).
 * private    noindex, nofollow (operator previews; nothing here is private customer data, that is behind sign-in).
 */
export type Audience = 'primary' | 'secondary' | 'private';

export type SeoPage =
  | { kind: 'home' }
  | { kind: 'books' }
  /** 365일 일본어 바른 글씨 습관 issue, explained in Korean. `listed`: sold now or only paused (lib/seo/listed.ts). */
  | { kind: 'bimoji-issue'; slug: string; listed: boolean }
  /** A Korean handwriting issue, for readers of the language that explains it. */
  | { kind: 'korean-issue'; slug: string; explained: Locale; listed: boolean }
  | { kind: 'free' }
  /** Beautiful Korean Handwriting free workbook: primary in English only while its download is public. */
  | { kind: 'korean-free'; downloadPublic: boolean }
  /** ハングル美文字練習帳 はじめての30日間: written for Japanese readers. */
  | { kind: 'korean-ja-free' }
  | { kind: 'diaries' }
  /**
   * Product page (/products/<slug>): a published catalog_sale row. Diaries are shared across languages. Every colour of one
   * diary has a page and an address of its own, but one purchase brings all of them: `representative` is the colour whose
   * page stands for the diary in search (lib/seo/listed.ts). Omitted: the page stands for itself.
   */
  | { kind: 'product'; slug: string; shared: boolean; representative?: string }
  /** A product registered in Studio alone, in the languages whose shelf it stands on and that have a text for it (lib/goods). */
  | { kind: 'goods'; slug: string; locales: readonly Locale[] }
  | { kind: 'fumiune' }
  /** Questions and answers: the same subject in every language. Exists only while Studio has it switched on. */
  | { kind: 'faq' }
  /** Creator portfolio (DEC-090): the Mellow app, all projects, About Chris. */
  | { kind: 'mellow' }
  | { kind: 'projects' }
  | { kind: 'about' }
  /** A project's own page, written in Studio, in the languages it has a text for. */
  | { kind: 'project'; slug: string; locales: readonly Locale[] }
  /** Terms, privacy, refund policy and licence: the same text in Korean and English. */
  | { kind: 'policy'; slug: 'terms' | 'privacy' | 'refund' | 'license' }
  /** Support page, privacy policy or terms of an app (Studio → 앱), in the languages they are published in. */
  | { kind: 'app-document'; app: string; document: 'support' | 'privacy' | 'terms'; locales: readonly Locale[] }
  | { kind: 'login' };

const all = (audience: Audience): Record<Locale, Audience> => Object.fromEntries(locales.map((code) => [code, audience])) as Record<Locale, Audience>;
const only = (primary: readonly Locale[], other: Audience = 'secondary'): Record<Locale, Audience> =>
  Object.fromEntries(locales.map((code) => [code, primary.includes(code) ? 'primary' : other])) as Record<Locale, Audience>;

/** Locale-independent path of a page. */
export function pagePath(page: SeoPage): string {
  switch (page.kind) {
    case 'home': return '/';
    case 'books': return '/books';
    case 'bimoji-issue': case 'korean-issue': return `/books/${page.slug}`;
    case 'free': return '/free-workbook';
    case 'korean-free': return '/free-workbook/korean-handwriting';
    case 'korean-ja-free': return '/free-workbook/korean-handwriting-ja';
    case 'diaries': return '/diaries';
    case 'product': case 'goods': return `/products/${page.slug}`;
    case 'fumiune': return '/fonts/fumiune';
    case 'faq': return '/faq';
    case 'mellow': return '/apps/mellow';
    case 'projects': return '/projects';
    case 'about': return '/about';
    case 'project': return `/projects/${page.slug}`;
    case 'policy': return `/${page.slug}`;
    case 'app-document': return `/apps/${page.app}/${page.document}`;
    case 'login': return '/login';
  }
}

/** The equivalence registry: who each page is for, per storefront language, and which pages translate each other. */
export function registry(page: SeoPage): { audience: Record<Locale, Audience>; group: string | null } {
  switch (page.kind) {
    case 'home': return { audience: all('primary'), group: 'home' };
    // Separate subjects per language: Japanese handwriting explained in Korean, Korean handwriting explained in English
    // or in Japanese. Each is a landing page of its own; none translates another.
    case 'books': return { audience: all('primary'), group: null };
    case 'bimoji-issue': return { audience: page.listed ? only(['ko']) : all('secondary'), group: null };
    case 'korean-issue': return { audience: page.listed ? only([page.explained]) : all('secondary'), group: null };
    case 'free': return { audience: only(['ko']), group: null };
    case 'korean-free': return { audience: page.downloadPublic ? only(['en']) : all('secondary'), group: null };
    case 'korean-ja-free': return { audience: only(['ja']), group: null };
    case 'diaries': return { audience: all('primary'), group: 'diaries' };
    case 'product': return page.shared ? { audience: all('primary'), group: `product:${page.slug}` } : { audience: only(['ko']), group: null };
    case 'goods': return { audience: only(page.locales), group: `goods:${page.slug}` };
    case 'fumiune': case 'faq': return { audience: all('primary'), group: page.kind };
    // Creator portfolio (DEC-090): the same page in every language.
    case 'mellow': case 'projects': case 'about': return { audience: all('primary'), group: page.kind };
    case 'project': return { audience: only(page.locales), group: `project:${page.slug}` };
    // Reference pages, not landing pages: readable by crawlers, left out of search and the sitemap.
    case 'policy': return { audience: all('secondary'), group: null };
    // The App Store links to these, and the same text exists in each language.
    case 'app-document': return { audience: only(page.locales), group: `app:${page.app}:${page.document}` };
    case 'login': return { audience: all('secondary'), group: null };
  }
}

export type SeoContext = {
  mode: IndexingMode;
  /** Publicly published storefront languages (Korean always). Preview languages are not in it. */
  publicLocales: readonly Locale[];
};

export type SeoDecision = {
  /** The absolute URL that stands for this page in search (no query, no fragment): its own, or the diary's representative colour. */
  canonical: string;
  /** This page's own absolute URL: what a shared link and the page's own description name. */
  self: string;
  robots: { index: boolean; follow: boolean };
  /** hreflang → absolute URL, including this page and x-default; null when the page has no published equivalents. */
  languages: Record<string, string> | null;
  /** Listed in this language's sitemap (indexing on, page primary, language public). */
  sitemap: boolean;
  audience: Audience;
};

const urlOf = (page: SeoPage, locale: Locale) => absoluteUrl(localePath(locale, pagePath(page)));

/** Everything search engines are told about one page in one storefront language. */
export function decide(page: SeoPage, locale: Locale, context: SeoContext): SeoDecision {
  const self = urlOf(page, locale), stands = page.kind !== 'product' || !page.representative || page.representative === page.slug;
  const canonical = stands ? self : urlOf({ ...page, slug: page.representative! }, locale);
  const isPublic = context.publicLocales.includes(locale);
  const { audience: byLocale, group } = registry(page);
  // An operator preview of an unpublished language is never indexable and never linked as an alternate.
  const audience: Audience = isPublic ? byLocale[locale] : 'private';
  const on = indexingOn(context.mode);
  const robots = !on ? { index: false, follow: false }
    : audience === 'primary' ? { index: true, follow: true }
    : audience === 'secondary' ? { index: false, follow: true }
    : { index: false, follow: false };
  let languages: Record<string, string> | null = null;
  // A page that names another as its canonical says no more: no hreflang, no sitemap entry, and no noindex, which would contradict it.
  if (audience === 'primary' && group && stands) {
    const members = locales.filter((code) => context.publicLocales.includes(code) && byLocale[code] === 'primary');
    if (members.length >= 2) {
      languages = Object.fromEntries(members.map((code) => [localeSettings[code].htmlLang, urlOf(page, code)]));
      // x-default: the Korean page, the shop's default language, only when it is itself one of the equivalents.
      if (members.includes(defaultLocale)) languages['x-default'] = urlOf(page, defaultLocale);
    }
  }
  return { canonical, self, robots, languages, sitemap: on && audience === 'primary' && stands, audience };
}

/** robots meta content string (for tests and the raw-HTML checks). */
export const robotsContent = ({ index, follow }: SeoDecision['robots']) => `${index ? 'index' : 'noindex'}, ${follow ? 'follow' : 'nofollow'}`;

/** Published catalog rows the sitemap needs (from catalog_sale). */
export type CatalogEntry = { slug: string; category: string | null; representative?: string };
export type WorkbookEntry = { slug: string; explained: Locale; listed: boolean };

/** Every page family that may ever be primary somewhere, for one language's sitemap. */
export function candidatePages(catalog: readonly CatalogEntry[], options: { workbooks: readonly WorkbookEntry[]; koreanFreePublic: boolean; faq?: boolean; projects?: readonly { slug: string; locales: readonly Locale[] }[]; goods?: readonly { slug: string; locales: readonly Locale[] }[]; apps?: readonly { app: string; document: 'support' | 'privacy' | 'terms'; locales: readonly Locale[] }[]; hidden?: ReadonlySet<string> }): SeoPage[] {
  catalog = catalog.filter((row) => !options.hidden?.has(row.slug));
  const issueSet = new Set(options.workbooks.map((entry) => entry.slug));
  return [
    { kind: 'home' }, { kind: 'mellow' }, { kind: 'projects' }, { kind: 'about' }, { kind: 'books' }, { kind: 'free' }, { kind: 'korean-free', downloadPublic: options.koreanFreePublic }, { kind: 'korean-ja-free' },
    { kind: 'diaries' }, { kind: 'fumiune' }, ...(options.faq ? [{ kind: 'faq' } as const] : []),
    ...(options.projects ?? []).map((project): SeoPage => ({ kind: 'project', ...project })),
    ...(options.apps ?? []).map((entry): SeoPage => ({ kind: 'app-document', ...entry })),
    ...(options.goods ?? []).map((entry): SeoPage => ({ kind: 'goods', ...entry })),
    ...options.workbooks.filter((entry) => !options.hidden?.has(entry.slug)).map(({ slug, explained, listed }): SeoPage => (explained === 'ko' ? { kind: 'bimoji-issue', slug, listed } : { kind: 'korean-issue', slug, explained, listed })),
    ...catalog.filter((row) => !issueSet.has(row.slug))
      .map((row): SeoPage => ({ kind: 'product', slug: row.slug, shared: row.category === 'diary', representative: row.representative })),
  ];
}

export type SitemapUrl = { loc: string; alternates: Record<string, string> | null };

/** Sitemap URLs of one language: its primary pages, each with its hreflang alternates. */
export function sitemapUrls(locale: Locale, pages: readonly SeoPage[], context: SeoContext): SitemapUrl[] {
  return pages.map((page) => decide(page, locale, context)).filter((decision) => decision.sitemap)
    .map((decision) => ({ loc: decision.canonical, alternates: decision.languages }));
}
