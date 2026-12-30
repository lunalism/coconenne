import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { seeOther } from '@/lib/auth/http';
import { localeOfPath, localePath } from '@/lib/i18n/config';
import { servedLocalesNow } from '@/lib/i18n/publication';
import { nextCookie, safeNextPath } from '@/lib/auth/policy';
import { finishClosure } from '@/lib/account/closure-server';
import { signInHome, signInOpen, studioNext } from '@/lib/auth/admission';
import { admitted, refusalNote } from '@/lib/auth/admission-server';
import { switchesFrom } from '@/lib/site/switches';
import { verifiedViewer } from '@/lib/auth/session';
import { ownQuery } from '@/lib/site/environment';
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
  const origin = siteOrigin(), on = switchesFrom(), home = signInHome(on);
  const supabase = await createSupabaseServerClient();
  if (!origin || !supabase) return seeOther(`/login?error=unconfigured${studioNext(on)}`);
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  // A return path kept from before the member login closed leads nowhere now: use Studio instead.
  const asked = safeNextPath(jar.get(nextCookie)?.value, home, await servedLocalesNow());
  const next = signInOpen(asked, on) ? asked : home;
  jar.delete({ name: nextCookie, path: '/auth/callback' });
  const login = (query: string) => localePath(localeOfPath(next), `/login?${query}`);
  const code = params.get('code');
  // Supabase Auth itself refuses new accounts when sign-ups are off there, or through the hook of migration 24.
  if (/signup_disabled|CN_MEMBERS_CLOSED/.test(`${params.get('error_code')} ${params.get('error_description')}`)) {
    refusalNote('auth', 'signup_disabled');
    return seeOther(login(`error=members_closed${studioNext(on, next)}`));
  }
  if (!code || params.has('error')) return seeOther(login(`error=oauth&next=${encodeURIComponent(next)}`));
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return seeOther(login(`error=exchange&next=${encodeURIComponent(next)}`));
  const viewer = await verifiedViewer(supabase);
  if (!viewer) {
    await supabase.auth.signOut({ scope: 'local' });
    return seeOther(login(`error=google_only${studioNext(on, next)}`));
  }
  // A closed account whose sign-in details were not removed yet: finish that instead of signing in. The next sign-in then
  // starts a new, empty account. Before migration 19 the function does not exist and nobody can be closed.
  const { data: closure } = await supabase.rpc('account_closure_state');
  if (closure === 'access_ended' || closure === 'completed') {
    const done = await finishClosure(viewer.id);
    await supabase.auth.signOut({ scope: 'local' });
    return seeOther(`/account/closed?state=${done ? 'again' : 'pending'}`);
  }
  const refused = await admitted(supabase);
  if (refused) {
    if (refused !== 'check_failed') refusalNote('admission', refused);
    await supabase.auth.signOut({ scope: 'local' });
    return seeOther(login(`error=${refused}&next=${encodeURIComponent(next)}`));
  }
  return seeOther(ownQuery(next));
}
