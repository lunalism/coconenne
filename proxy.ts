import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { loadLocaleAvailability } from '@/lib/i18n/availability';
import { localeCookie } from '@/lib/i18n/config';
import { routeRequest } from '@/lib/i18n/routing';
import { authCookieOptions, supabaseConfig } from '@/lib/supabase/config';

/**
 * 1. Locale routing (lib/i18n/routing.ts): existing Korean URLs are served from the internal /ko page tree without
 *    changing the browser URL; /ko/… is redirected to the unprefixed URL; /en and /ja are served only when
 *    public or previewed by this request (lib/i18n/availability.ts), nested paths included. No redirect from Accept-Language or location. Rewrites and redirects are built from `request.url`
 *    as received (next.config.ts sets `skipProxyUrlNormalize`): Next.js would otherwise rename a 127.0.0.1 host to
 *    `localhost`, which a local `next start --hostname 127.0.0.1` then treats as an external origin and proxies back
 *    to itself (the /ko canonical redirect then loops). The rewrite keeps the original query, so client navigation
 *    caches each filtered page under its own search string.
 * 2. Refreshes an expiring Supabase session and writes the rotated cookies, since Server Components cannot set
 *    cookies. This is not an authorization layer: pages, server actions and route handlers verify the session
 *    themselves (lib/auth/session.ts) and the database re-checks every mutation.
 */
export async function proxy(request: NextRequest) {
  const availability = await loadLocaleAvailability();
  const decision = routeRequest(request.nextUrl.pathname, {
    enabled: availability.served,
    preferred: request.cookies.get(localeCookie)?.value,
  });
  if (decision.kind === 'redirect') {
    // Same origin by construction: only the pathname changes; the query is kept (minus Next's internal `_rsc`
    // marker) and the browser keeps the fragment.
    const target = new URL(request.url);
    target.pathname = decision.pathname;
    target.searchParams.delete('_rsc');
    const response = NextResponse.redirect(target, decision.status);
    // The home redirect follows the visitor's own saved choice: never cache it.
    if (decision.status === 307) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  // Internal rewrite target: the same URL (host, query) with the page-tree pathname.
  const rewrite = decision.kind === 'rewrite' ? new URL(request.url) : null;
  if (rewrite && decision.kind === 'rewrite') rewrite.pathname = decision.pathname;
  // Forwarded request headers, rebuilt on each call so cookies refreshed below are included.
  const respond = () => {
    const init = { request: { headers: new Headers(request.headers) } };
    const response = rewrite ? NextResponse.rewrite(rewrite, init) : NextResponse.next(init);
    // While this request may see an unpublished language, no page may be stored by a shared cache: a preview
    // render must never be served to the public, nor a public page shown in place of a preview.
    if (availability.preview.length > 0) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };

  const settings = supabaseConfig();
  if (!settings || !decision.session) return respond();
  let response = respond();
  const supabase = createServerClient(settings.url, settings.publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = respond();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // /demo is matched now because it lives in the localized page tree; it still never refreshes the Supabase
  // session (routeRequest marks it session: false), as before.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|covers|previews|api/demo).*)'],
};
