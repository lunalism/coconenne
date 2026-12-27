import { cookies } from 'next/headers';
import { isSameOrigin, seeOther } from '@/lib/auth/http';
import { defaultLocale, isLocale, localePath } from '@/lib/i18n/config';
import { servedLocalesNow } from '@/lib/i18n/publication';
import { studioNext } from '@/lib/auth/admission';
import { switchesFrom } from '@/lib/site/switches';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * POST-only sign-out from a same-origin form. Asks Supabase to end this
 * session (scope "local": other devices stay signed in), which deletes its
 * auth.sessions row; the database then refuses the old access token
 * (public.session_is_active). Cookies are cleared even if the Auth server
 * cannot be reached, in which case the visitor is told the server-side
 * session may survive until it expires. The form's optional `locale` field
 * (an enabled storefront locale) only picks the language of the page shown next.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return new Response('Cross-origin sign-out refused.', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const supabase = await createSupabaseServerClient();
  const result = supabase ? await supabase.auth.signOut({ scope: 'local' }).catch((error: unknown) => ({ error })) : { error: null };
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.startsWith('sb-')) jar.delete(name);
  const field = await request.formData().then((form) => form.get('locale'), () => null);
  const locale = isLocale(field) && (await servedLocalesNow()).includes(field) ? field : defaultLocale;
  return seeOther(localePath(locale, result.error ? `/login?error=signout_incomplete${studioNext(switchesFrom())}` : '/'));
}
