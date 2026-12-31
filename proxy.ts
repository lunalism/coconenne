import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { encodeForwardedPublication, forwardedPublicationHeader, loadLocaleAvailability, resolveAvailability, type LocaleAvailability, type LocalePublication } from '@/lib/i18n/availability';
import { defaultLocale, isLocale, localeCookie, pathLocale, stripLocale, type Locale } from '@/lib/i18n/config';
import { publicationSource } from '@/lib/i18n/publication';
import { routeRequest } from '@/lib/i18n/routing';
import { draftCookie, pageCacheOn, storedMissing, storedPage } from '@/lib/cache/routes';
import { refusedOnPreview } from '@/lib/preview-settings';
import { closedSections, switchesFrom } from '@/lib/site/switches';
import { authCookieOptions, supabaseConfig } from '@/lib/supabase/config';

/**
 * 1. Locale routing (lib/i18n/routing.ts): existing Korean URLs are served from the internal /ko page tree without
 *    changing the browser URL; /ko/… is redirected to the unprefixed URL; /en and /ja are served only when
 *    public or previewed by this request (lib/i18n/availability.ts), nested paths included. No redirect from
 *    Accept-Language or location. Rewrites and redirects are built from `request.url` as received (next.config.ts
 *    sets `skipProxyUrlNormalize`): Next.js would otherwise rename a 127.0.0.1 host to `localhost`, which a local
 *    `next start --hostname 127.0.0.1` then treats as an external origin and proxies back to itself (the /ko
 *    canonical redirect then loops). The rewrite keeps the original query, so client navigation caches each filtered
 *    page under its own search string.
 * 2. Language publication (DEC-086): only a request that asks for a non-default language (/en…, /ja…, or the home
 *    page with a saved choice) reads the publication setting, fresh from the database (lib/i18n/publication.ts), so a
 *    change made in Studio applies at the next request. Korean pages never wait for it. When the language is not
 *    public and the visitor has a session, the database decides whether this is a Studio operator with verified MFA
 *    (public.is_admin()); only then is the unpublished language served, as a private, uncached preview. A failed
 *    read means Korean only.
 * 3. Refreshes an expiring Supabase session and writes the rotated cookies, since Server Components cannot set
 *    cookies. This is not an authorization layer: pages, server actions and route handlers verify the session
 *    themselves (lib/auth/session.ts) and the database re-checks every mutation.
 * 4. Stored pages (lib/cache/routes.ts): a plain visit to a public page is rewritten to app/site-cache, where the same page
 *    is kept until it changes. The language check then happens when that page is made. A signed-in operator who asks for
 *    another language, or who is looking at drafts, stays in the per-request tree.
 * 0. On a test deployment whose database is not confirmed as separate, nothing but reading (lib/preview-settings.ts).
 */
export async function proxy(request: NextRequest) {
  if (refusedOnPreview(request.method, process.env)) {
    return new NextResponse('Preview: 저장, 주문, 환불, 탈퇴는 이 주소에서 막혀 있습니다. (Changes are off on this preview.)', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const preferred = request.cookies.get(localeCookie)?.value;
  const stored = pageCacheOn() && (request.method === 'GET' || request.method === 'HEAD') && !request.cookies.has(draftCookie);
  if (stored) {
    const prefixed = pathLocale(request.nextUrl.pathname);
    const turned = request.nextUrl.pathname === '/' && isLocale(preferred) && preferred !== defaultLocale;
    const target = turned || (prefixed && hasSessionCookie(request)) || /^\/ko(\/|$)/.test(request.nextUrl.pathname) ? null
      : storedPage(prefixed ?? defaultLocale, stripLocale(request.nextUrl.pathname), request.nextUrl.searchParams);
    if (target) return toStored(request, target);
  }
  const settings = supabaseConfig();
  // Rotated session cookies, collected from every Supabase call below and written onto the final response.
  const rotated: { name: string; value: string; options: Parameters<NextResponse['cookies']['set']>[2] }[] = [];
  const rotatedHeaders: Record<string, string> = {};
  let client: ReturnType<typeof createServerClient> | null = null;
  const supabase = () => client ??= createServerClient(settings!.url, settings!.publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value, options } of list) {
          request.cookies.set(name, value);
          rotated.push({ name, value, options });
        }
        Object.assign(rotatedHeaders, headers ?? {});
      },
    },
  });

  const { availability, fresh } = await requestAvailability(request, preferred, settings ? supabase : null);
  const decision = routeRequest(request.nextUrl.pathname, { enabled: availability.served, preferred, closed: closedSections(switchesFrom()) });
  // While this request may see an unpublished language, no response may be stored by a shared cache: a preview
  // render must never be served to the public, nor a public page shown in place of a preview.
  const privateResponse = availability.preview.length > 0;
  const finish = (response: NextResponse) => {
    for (const { name, value, options } of rotated) response.cookies.set(name, value, options);
    for (const [key, value] of Object.entries(rotatedHeaders)) response.headers.set(key, value);
    if (privateResponse) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };

  if (decision.kind === 'redirect') {
    // Same origin by construction: only the pathname changes; the query is kept (minus Next's internal `_rsc`
    // marker) and the browser keeps the fragment.
    const target = new URL(request.url);
    target.pathname = decision.pathname;
    target.searchParams.delete('_rsc');
    const response = NextResponse.redirect(target, decision.status);
    // The home redirect follows the visitor's own saved choice: never cache it.
    if (decision.status === 307) response.headers.set('Cache-Control', 'private, no-store');
    return finish(response);
  }
  if (stored && decision.kind === 'rewrite' && decision.route === 'ko-unavailable') return toStored(request, storedMissing(defaultLocale));
  if (settings && decision.session) await supabase().auth.getClaims();
  // Internal rewrite target: the same URL (host, query) with the page-tree pathname. The forwarded request headers
  // are built after every Supabase call above, so refreshed cookies reach the page.
  // The publication answer read here goes along, so the render decides as this proxy did (never a client's copy).
  const forwarded = new Headers(request.headers);
  forwarded.delete(forwardedPublicationHeader);
  if (fresh) forwarded.set(forwardedPublicationHeader, encodeForwardedPublication(availability));
  const init = { request: { headers: forwarded } };
  if (decision.kind === 'rewrite') {
    const rewrite = new URL(request.url);
    rewrite.pathname = decision.pathname;
    return finish(NextResponse.rewrite(rewrite, init));
  }
  return finish(NextResponse.next(init));
}

/** The stored copy of a page. Its address carries no query, so that a link with tracking parameters is not a page of its own. */
function toStored(request: NextRequest, pathname: string) {
  const target = new URL(request.url);
  target.pathname = pathname;
  const marker = target.searchParams.get('_rsc');
  target.search = marker === null ? '' : `?_rsc=${encodeURIComponent(marker)}`;
  const headers = new Headers(request.headers);
  headers.delete(forwardedPublicationHeader);
  return NextResponse.rewrite(target, { request: { headers } });
}

/** The non-default language this request asks for: its path prefix, or a saved choice on the home page. */
function requestedLocale(request: NextRequest, preferred: string | undefined): Locale | null {
  const prefixed = pathLocale(request.nextUrl.pathname);
  if (prefixed) return prefixed;
  if (request.nextUrl.pathname === '/' && isLocale(preferred) && preferred !== defaultLocale) return preferred;
  return null;
}

const hasSessionCookie = (request: NextRequest) => request.cookies.getAll().some(({ name }) => name.startsWith('sb-') && name.includes('-auth-token'));

async function requestAvailability(request: NextRequest, preferred: string | undefined,
  supabase: (() => ReturnType<typeof createServerClient>) | null): Promise<{ availability: LocaleAvailability; fresh: boolean }> {
  const wanted = requestedLocale(request, preferred);
  // Korean is always public: a Korean page needs no publication read (only this deployment's preview languages,
  // which decide the private cache header).
  if (!wanted) return { availability: resolveAvailability([]), fresh: false };
  const loaded = await loadLocaleAvailability(publicationSource('fresh'));
  if (loaded.served.includes(wanted) || !supabase || !hasSessionCookie(request)) return { availability: loaded, fresh: true };
  if (!(await isOperator(supabase()))) return { availability: loaded, fresh: true };
  // An MFA operator: every configured language, on top of the same publication answer (Korean-only if it failed).
  const publications: LocalePublication[] | null = loaded.source === 'fallback' ? null : loaded.public.map((locale) => ({ locale, published: true }));
  return { availability: resolveAvailability(publications, { operator: true }, loaded.source), fresh: true };
}

/** The database's full Studio check for this session (grant + aal2 + approved, registered factor). Errors mean no. */
async function isOperator(client: ReturnType<typeof createServerClient>): Promise<boolean> {
  try {
    const { data: claims } = await client.auth.getClaims();
    if (!claims?.claims) return false;
    const { data, error } = await client.rpc('is_admin');
    return !error && data === true;
  } catch {
    return false;
  }
}

export const config = {
  // /demo is matched now because it lives in the localized page tree; it still never refreshes the Supabase
  // session (routeRequest marks it session: false), as before.
  // SEO Phase 2 (DEC-087): the icon files, robots.txt and sitemap.xml (exact names only) and the per-language
  // IndexNow key (scripts/indexnow.mjs), sitemaps and social cards (/sitemap/…, /og/…) are served as they are, never rewritten into the localized page tree
  // (where they would be 404s, or the home page as /favicon.ico was before). Exact names keep every other path, e.g.
  // /icon-x, going through this proxy, which strips any client copy of the forwarded publication header.
  matcher: ['/((?!_next/static|_next/image|(?:favicon\\.ico|favicon-(?:16|32|48)\\.png|icon\\.svg|icon-(?:96|192|512)\\.png|apple-touch-icon\\.png|robots\\.txt|sitemap\\.xml|d102bebfa777d46adbc715fa5a55cefe\\.txt)$|sitemap/|og/|covers|shop-pictures/|previews|portfolio/|webfonts/|vendor/|api/demo).*)'],
};
