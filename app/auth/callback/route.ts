import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { seeOther } from '@/lib/auth/http';
import { localeOfPath, localePath } from '@/lib/i18n/config';
import { servedLocalesNow } from '@/lib/i18n/publication';
import { nextCookie, safeNextPath } from '@/lib/auth/policy';
import { verifiedViewer } from '@/lib/auth/session';
import { siteOrigin } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * OAuth return. Exchanges the one-time PKCE code for a session (the verifier
 * cookie set when sign-in started must match), verifies the result is a Google
 * OAuth session, then redirects only to an allowlisted relative path on the
 * configured site origin. The path comes from the short-lived cn_auth_next
 * cookie, never from the callback URL, so the redirect URL stays exact.
 * Problems return to the sign-in page in the storefront language of that path.
 */
export async function GET(request: NextRequest) {
  const origin = siteOrigin();
  const supabase = await createSupabaseServerClient();
  if (!origin || !supabase) return seeOther('/login?error=unconfigured');
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  const next = safeNextPath(jar.get(nextCookie)?.value, '/library', await servedLocalesNow());
  jar.delete({ name: nextCookie, path: '/auth/callback' });
  const login = (query: string) => localePath(localeOfPath(next), `/login?${query}`);
  const code = params.get('code');
  if (!code || params.has('error')) return seeOther(login(`error=oauth&next=${encodeURIComponent(next)}`));
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return seeOther(login(`error=exchange&next=${encodeURIComponent(next)}`));
  if (!await verifiedViewer(supabase)) {
    await supabase.auth.signOut({ scope: 'local' });
    return seeOther(login('error=google_only'));
  }
  return seeOther(next);
}
