import { cookies } from 'next/headers';
import { isSameOrigin, seeOther } from '@/lib/auth/http';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * POST-only sign-out from a same-origin form. Asks Supabase to end this
 * session (scope "local": other devices stay signed in), which deletes its
 * auth.sessions row; the database then refuses the old access token
 * (public.session_is_active). Cookies are cleared even if the Auth server
 * cannot be reached, in which case the visitor is told the server-side
 * session may survive until it expires.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return new Response('Cross-origin sign-out refused.', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const supabase = await createSupabaseServerClient();
  const result = supabase ? await supabase.auth.signOut({ scope: 'local' }).catch((error: unknown) => ({ error })) : { error: null };
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.startsWith('sb-')) jar.delete(name);
  return seeOther(result.error ? '/login?error=signout_incomplete' : '/');
}
