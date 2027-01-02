// Storefront locales (i18n Phase 1). Pure module: no Next.js or React imports, so the proxy, server code,
// client components and node --test can all use it.
//
// Storefront locale = the language of the interface and of the shop's own copy. It is independent of a
// product's learning language, explanation language, PDF language and currency (lib/i18n/editions.ts).
//
// Adding a locale: add it to `locales` and `localeSettings`, add a dictionary in lib/i18n/messages/ and
// homepage content; nothing else in routing changes. A new locale starts unpublished (lib/i18n/availability.ts).

export const locales = ['ko', 'en', 'ja'] as const;
export type Locale = (typeof locales)[number];

/** Korean keeps the existing unprefixed URLs; every other locale lives under /<code>. */
export const defaultLocale: Locale = 'ko';

export const localeSettings: Record<Locale, { nativeName: string; htmlLang: string }> = {
  ko: { nativeName: '한국어', htmlLang: 'ko' },
  en: { nativeName: 'English', htmlLang: 'en' },
  ja: { nativeName: '日本語', htmlLang: 'ja' },
};

export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (locales as readonly string[]).includes(value);

// Which locales are public or previewed is decided in one place: lib/i18n/availability.ts.

/**
 * Pages translated for every non-default locale (locale-independent paths). `*` stands for exactly one segment (a
 * product slug). Grows phase by phase; Studio, the demo and anything else unlisted are not served in another
 * language (404).
 */
export const translatedRoutes: readonly string[] = [
  '/', '/login', '/fonts/fumiune',
  // The creator portfolio (DEC-090).
  '/apps/mellow', '/apps/*/support', '/apps/*/privacy', '/apps/*/terms', '/projects', '/projects/*', '/about',
  // i18n Phase 2: the catalog.
  '/books', '/books/*', '/free-workbook', '/free-workbook/korean-handwriting', '/free-workbook/korean-handwriting-ja', '/diaries', '/products/*',
  // Policies (lib/policies). Drafts are never served as a policy in force.
  '/terms', '/privacy', '/refund', '/license',
  // Questions and answers, while Studio has them switched on.
  '/faq',
  // 特定商取引法に基づく表記: a Japanese draft that only the operator can open (app/[locale]/legal).
  '/legal',
];

/** Whether a locale-independent path (no trailing slash) is a translated page. */
export function isTranslatedPath(path: string): boolean {
  const parts = path.split('/');
  return translatedRoutes.some((route) => {
    const pattern = route.split('/');
    return pattern.length === parts.length && pattern.every((segment, index) => segment === parts[index] || (segment === '*' && parts[index] !== ''));
  });
}

/**
 * Customer sections that exist only in Korean for now (checkout, library, orders: Phase 3). In another language they
 * show a notice linking to the same Korean address instead of the page, so no purchase, consent, download or order
 * screen runs in an untranslated or half-translated form.
 */
export const koreanOnlySections: readonly string[] = ['account', 'checkout', 'library', 'orders'];

/** Internal route segments the proxy rewrites to (never public addresses; see lib/i18n/routing.ts). */
export const koreanOnlySegment = 'korean-only';
export const unavailableSegment = 'unavailable';
/** Where stored pages are made (lib/cache/routes.ts). */
export const cacheSegment = 'site-cache';

/**
 * Top-level page sections of the Korean storefront (app/[locale]/<segment>). Any other first segment is unknown and
 * is routed to the static `unavailable` segment, which renders the 404 inside the site layout. A dynamic catch-all
 * beside these sections is avoided on purpose: Next.js lists a dynamic segment's static siblings in the page
 * payload, which would print section names such as the Studio's on every 404 (AUTH-01). Add new sections here.
 */
export const koreanSections: readonly string[] = [
  'about', 'account', 'apps', 'books', 'checkout', 'demo', 'diaries', 'faq', 'fonts', 'free-workbook', 'legal', 'library', 'license', 'login', 'orders', 'privacy', 'products', 'projects', 'refund', 'studio', 'terms', 'visit-settings',
];

/** Explicit language choice (set only by the language switcher). Not security relevant. */
export const localeCookie = 'cn_locale';
export const localeCookieMaxAge = 60 * 60 * 24 * 365;

/** The non-default locale a pathname starts with (`/en`, `/en/…`), or null for an unprefixed path. */
export function pathLocale(pathname: string): Locale | null {
  const first = pathname.split('/')[1] ?? '';
  return isLocale(first) && first !== defaultLocale ? first : null;
}

/**
 * The locale-independent form of a pathname: `/en/books` → `/books`, `/ja` → `/`, `/books` → `/books`.
 * Also strips the internal `/ko` prefix that the proxy adds on rewrite (server renders may see it).
 */
export function stripLocale(pathname: string): string {
  const first = pathname.split('/')[1] ?? '';
  if (!isLocale(first)) return pathname || '/';
  const rest = pathname.slice(first.length + 1);
  return rest === '' ? '/' : rest.startsWith('/') ? rest : `/${rest}`;
}

/**
 * The locale-independent address a visitor has for a page, from what `usePathname()` says while the page is made. A host may
 * make a stored page under its inner address (Vercel: `/site-cache/en/books`; Netlify and `next start` pass the visitor's).
 * Without this the inner address ends up in links that are then stored for everybody. A diary view is the list without its
 * query, and the one stored 404 has no address of its own. Only for what is shown: routing keeps `stripLocale`, so the inner
 * address stays closed.
 */
export function visitorPath(pathname: string): string {
  const [, segment, edition, ...rest] = pathname.split('/');
  if (segment !== cacheSegment || !isLocale(edition)) return stripLocale(pathname);
  return rest[0] === 'missing' ? '/' : rest[0] === 'diaries' ? '/diaries' : `/${rest.join('/')}`;
}

/**
 * Href of an internal path in a locale. Accepts a path with an optional query and fragment
 * (`/#books`, `/diaries?duration=12`). Korean stays unprefixed; `/` in English is `/en`.
 */
export function localePath(locale: Locale, href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) throw new Error(`Not an internal path: ${href}`);
  if (locale === defaultLocale) return href;
  const split = href.search(/[?#]/);
  const path = split === -1 ? href : href.slice(0, split);
  const tail = split === -1 ? '' : href.slice(split);
  return `/${locale}${path === '/' ? '' : path}${tail}`;
}

/**
 * The same page in another locale, keeping query and fragment: the product slug, the filters
 * (`duration`, `format`, `year`, `colour`) and the section anchor carry over unchanged.
 */
export function switchLocaleHref(target: Locale, pathname: string, search = '', hash = ''): string {
  const query = search && !search.startsWith('?') ? `?${search}` : search;
  const fragment = hash && !hash.startsWith('#') ? `#${hash}` : hash;
  return localePath(target, `${stripLocale(pathname)}${query === '?' ? '' : query}${fragment === '#' ? '' : fragment}`);
}

/** The locale an internal path belongs to (for redirects from locale-less endpoints such as the OAuth callback). */
export const localeOfPath = (path: string): Locale => pathLocale(path) ?? defaultLocale;

/** Every storefront locale except the default (Korean). */
export type OtherLocale = Exclude<Locale, 'ko'>;
/** Narrowing form of `locale === defaultLocale`. */
export const isDefaultLocale = (locale: Locale): locale is 'ko' => locale === defaultLocale;
