import 'server-only';
import { cache } from 'react';
import { forbidden, redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { googleAvatar, isGoogleOAuthSession } from './policy';

export type Viewer = { id: string; email: string | null; name: string | null; avatarUrl: string | null };

/**
 * Data access layer entry point. A visitor counts as signed in only when
 *  1. the Supabase access token verifies (getClaims),
 *  2. it is a Google OAuth session (also enforced in SQL), and
 *  3. the Auth server confirms the user and session still exist (getUser),
 *     so a signed-out or revoked session is rejected immediately.
 * React cache() dedupes this within one render; route handlers and server
 * actions call it afresh.
 */
export const getSession = cache(async () => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const viewer = await verifiedViewer(supabase);
  return viewer ? { supabase, viewer } : null;
});

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

/** Also used by the OAuth callback on the client that just exchanged the code. */
export async function verifiedViewer(supabase: Client): Promise<Viewer | null> {
  const { data: verified, error: claimsError } = await supabase.auth.getClaims();
  const claims = verified?.claims;
  if (claimsError || !claims || !isGoogleOAuthSession(claims)) return null;
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user || user.id !== claims.sub) return null;
  const metadata = user.user_metadata as { full_name?: unknown; name?: unknown; avatar_url?: unknown; picture?: unknown } | undefined;
  const name = typeof metadata?.full_name === 'string' ? metadata.full_name : typeof metadata?.name === 'string' ? metadata.name : null;
  return { id: user.id, email: user.email ?? null, name, avatarUrl: googleAvatar(metadata?.avatar_url) ?? googleAvatar(metadata?.picture) };
}

export async function requireCustomer(returnTo: string) {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return session;
}

/**
 * Operators are authorized by an admin_grants row keyed by the Supabase user
 * id, checked in the database (public.is_admin). Never by email text, client
 * input or an unlisted URL. Every admin mutation is re-checked inside SQL.
 */
export async function requireAdmin(returnTo = '/admin') {
  const session = await requireCustomer(returnTo);
  const { data, error } = await session.supabase.rpc('is_admin');
  if (error) throw new Error(`Administrator check failed: ${error.message}`);
  if (data !== true) forbidden();
  return session;
}
