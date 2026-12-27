// Locale routing decision for proxy.ts (pure; unit-tested in tests/i18n.test.ts).
//
// URL scheme (architecture report §E):
// - Korean keeps every existing unprefixed URL. Internally the request is rewritten to /ko/… (the
//   app/[locale] tree); the browser URL never changes.
// - /ko and /ko/… are permanently redirected to the unprefixed URL (one canonical Korean URL).
// - /en/… and /ja/… are served only when that locale is served to this request (public, or a server-granted preview;
//   lib/i18n/availability.ts); otherwise they are treated like any unknown path, nested paths included (rewritten under /ko, so the Korean 404 page answers). Within an enabled locale
//   only translated pages render; Korean-only customer sections are rewritten to a notice page and anything else
//   (Studio, demo, unknown) to a 404, all without changing the address bar.
// - Route handlers and static files are never rewritten: /api/*, /auth/* (OAuth callback and logout keep
//   their exact URLs), /_next/*.
// - No redirect based on Accept-Language or location. The only preference-based redirect is the bare
//   home page `/` for a visitor who explicitly chose another enabled language with the switcher
//   (cn_locale cookie); an explicit URL (/en, /books, …) always wins over the saved choice.
import { defaultLocale, isLocale, isTranslatedPath, koreanOnlySections, koreanOnlySegment, koreanSections, unavailableSegment, type Locale } from './config.ts';

/** Internal rewrite kinds (the decided `pathname` is what proxy.ts rewrites to; the kind names the reason). */
export type RewriteRoute = 'ko' | 'ko-unavailable' | 'korean-only' | 'unavailable';

export type RouteDecision =
  | { kind: 'next'; session: boolean }
  | { kind: 'rewrite'; route: RewriteRoute; pathname: string; session: boolean }
  | { kind: 'redirect'; pathname: string; status: 307 | 308 };

/** Paths served by route handlers at the app root, outside the localized page tree. */
const bypass = [/^\/api(\/|$)/, /^\/auth(\/|$)/, /^\/_next(\/|$)/];

/** The local commerce demo never refreshed the Supabase session (it was outside the proxy matcher). */
const demoPath = /^\/demo(\/|$)/;

export function routeRequest(pathname: string, options: { enabled: readonly Locale[]; preferred?: string | null; closed?: readonly string[] }): RouteDecision {
  // Defensive: the proxy always receives an absolute path; anything else is passed through untouched.
  if (!pathname.startsWith('/')) return { kind: 'next', session: true };
  if (bypass.some((pattern) => pattern.test(pathname))) return { kind: 'next', session: true };

  // Moved in DEC-040. next.config.ts says the same, but Netlify asks this proxy first and never comes to that rule.
  if (pathname === '/samples') return { kind: 'redirect', pathname: '/free-workbook', status: 308 };

  const first = pathname.split('/')[1] ?? '';
  if (first === defaultLocale) {
    // /ko → /, /ko/books → /books. Leading slashes are collapsed so the target is always a same-origin path.
    const rest = pathname.slice(defaultLocale.length + 1).replace(/^\/+/, '/');
    return { kind: 'redirect', pathname: rest === '' ? '/' : rest, status: 308 };
  }
  if (isLocale(first) && options.enabled.includes(first)) {
    // English or Japanese: translated pages are served as they are; Korean-only customer sections show the
    // "available in Korean" notice; everything else (Studio, the demo, unknown paths) is a 404 in that language.
    const rest = pathname.slice(first.length + 1) || '/';
    const inner = rest.length > 1 ? rest.replace(/\/+$/, '') : rest;
    if (isTranslatedPath(inner)) return { kind: 'next', session: true };
    const section = inner.split('/')[1] ?? '';
    const koreanOnly = koreanOnlySections.includes(section) && !options.closed?.includes(section);
    return {
      kind: 'rewrite', route: koreanOnly ? 'korean-only' : 'unavailable',
      pathname: `/${first}/${koreanOnly ? koreanOnlySegment : unavailableSegment}${inner === '/' ? '' : inner}`, session: !demoPath.test(inner),
    };
  }

  // Unprefixed (Korean) path, or a locale that is not enabled here (served as an unknown Korean path → 404).
  if (pathname === '/' && isLocale(options.preferred) && options.preferred !== defaultLocale && options.enabled.includes(options.preferred)) {
    return { kind: 'redirect', pathname: `/${options.preferred}`, status: 307 };
  }
  // Sections of the preserved own shop that are closed here are unknown paths too. A Korean checkout address still reaches its
  // page, which sends the visitor to the product.
  if (first !== '' && (!koreanSections.includes(first) || (first !== 'checkout' && options.closed?.includes(first)))) {
    return { kind: 'rewrite', route: 'ko-unavailable', pathname: `/${defaultLocale}/${unavailableSegment}${pathname}`, session: true };
  }
  return { kind: 'rewrite', route: 'ko', pathname: `/${defaultLocale}${pathname === '/' ? '' : pathname}`, session: !demoPath.test(pathname) };
}
