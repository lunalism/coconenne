'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { signInHome, signInOpen, studioNext } from '@/lib/auth/admission';
import { nextCookie, safeNextPath } from '@/lib/auth/policy';
import { switchesFrom } from '@/lib/site/switches';
import { localeOfPath, localePath } from '@/lib/i18n/config';
import { servedLocalesNow } from '@/lib/i18n/publication';
import { authCookieOptions, siteOrigin, supabaseConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** Starts Google OAuth (PKCE). Google is the only customer sign-in method. */
export async function signInWithGoogle(form: FormData) {
  const on = switchesFrom(), next = safeNextPath(form.get('next'), signInHome(on), await servedLocalesNow());
  // Problems are shown on the sign-in page in the storefront language of the return path.
  const login = (query: string) => localePath(localeOfPath(next), `/login?${query}`);
  if (!signInOpen(next, on)) redirect(login(`error=switched_off${studioNext(on)}`));
  const origin = siteOrigin();
  const settings = supabaseConfig();
  const supabase = await createSupabaseServerClient();
  if (!origin || !settings || !supabase) redirect(login(`error=unconfigured${studioNext(on, next)}`));
  // Exact redirect URL (no query): the return path travels in an HttpOnly cookie.
  (await cookies()).set(nextCookie, next, { ...authCookieOptions(), path: '/auth/callback', maxAge: 600 });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    // Signing in again before closing an account: Google shows its account chooser instead of returning at once.
    options: { redirectTo: new URL('/auth/callback', origin).toString(), ...(form.get('again') === '1' ? { queryParams: { prompt: 'select_account' } } : {}) },
  });
  if (error || !data.url || new URL(data.url).origin !== settings.url) redirect(login(`error=oauth${studioNext(on, next)}`));
  redirect(data.url);
}
