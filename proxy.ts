import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { authCookieOptions, supabaseConfig } from '@/lib/supabase/config';

/**
 * Refreshes an expiring Supabase session and writes the rotated cookies, since
 * Server Components cannot set cookies. This is not an authorization layer:
 * pages, server actions and route handlers verify the session themselves
 * (lib/auth/session.ts) and the database re-checks every mutation.
 */
export async function proxy(request: NextRequest) {
  const settings = supabaseConfig();
  if (!settings) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(settings.url, settings.publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|covers|previews|api/demo|demo).*)'],
};
