import 'server-only';
import { cache } from 'react';
import { forbidden, notFound, redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isShopStudioPath, safeStudioPath, studioBase, studioMfaPath } from '@/lib/admin/paths';
import { switchedOn } from '@/lib/site/switches';
import { isGoogleOAuthSession, viewerFromUser, type Viewer } from './policy';

export type { Viewer };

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
  return viewerFromUser(user);
}

export async function requireCustomer(returnTo: string) {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return session;
}

export type StudioAccess = {
  granted: boolean;
  admin?: boolean;
  enroll_open?: boolean;
  enroll_until?: string | null;
  approved_factors?: string[];
  /** Approved factors with display labels, oldest first. Identified by id only. */
  factors?: { id: string; label: string; approved_at: string }[];
  unapproved_factors?: number;
  /** Factors this app approved and later revoked that are still registered in Supabase Auth. */
  revoked_factors?: { id: string; label: string; revoked_at: string }[];
  /** The operator's open authenticator replacement (migration 6), bound to one session. */
  replacement?: {
    id: string; stage: 'verified' | 'revoked' | 'removed'; retained: string; target: string; expires_at: string;
    this_session: boolean; can_enroll: boolean;
  } | null;
  /** This operator's open window for one spare authenticator (migration 28), bound to one session. */
  spare?: { id: string; verified: string; expires_at: string; this_session: boolean; can_enroll: boolean } | null;
  locked_until?: string | null;
};

/** The signed-in user's own studio state, from the database (public.studio_access). */
export async function studioAccess(supabase: Client): Promise<StudioAccess> {
  const { data, error } = await supabase.rpc('studio_access');
  if (error) throw new Error(`Studio access check failed: ${error.code ?? 'unknown'}`);
  return data as StudioAccess;
}

/**
 * Header link only (never authorization): true when the verified signed-in user has an active,
 * unrevoked operator grant, before or after MFA. Uses the same database check as /studio
 * (public.studio_access().granted, keyed by user id), not email text, client state or the
 * aal2-only is_admin(). Any error means false (fail closed). React cache() is per request, so
 * the answer is never shared between users; only the boolean leaves this function.
 */
export const hasStudioGrant = cache(async (): Promise<boolean> => (await viewerStudioAccess())?.granted === true);

/**
 * The signed-in visitor's own Studio state for this render (one public.studio_access call per request, shared by the
 * header link and the language preview), or null when signed out or on any error.
 */
const viewerStudioAccess = cache(async (): Promise<StudioAccess | null> => {
  const session = await getSession().catch(() => null);
  if (!session) return null;
  try {
    return await studioAccess(session.supabase);
  } catch {
    return null;
  }
});

/**
 * Operator preview of unpublished storefront languages (DEC-086): true only when the database's full Studio check
 * passes for this request's verified session (public.is_admin(), reported as studio_access().admin: grant + aal2
 * session upgraded with an approved factor and registered by the app). Never from a query parameter, cookie flag or
 * other client value. Any error means false. Pages rendered with it are private (proxy.ts sets no-store).
 */
export const operatorPreview = cache(async (): Promise<boolean> => (await viewerStudioAccess())?.admin === true);

/**
 * Operator gate for every /studio page and server action. The database decides
 * (public.is_admin, reported as access.admin): an unrevoked admin_grants row
 * keyed by user id, plus an aal2 session upgraded with an approved TOTP factor
 * and registered by this app's own verification step. Never by email text,
 * client input or the URL. A granted user without that session is sent to the
 * second-factor step; everyone else gets 403. Every mutation re-checks in SQL.
 */
export async function requireAdmin(returnTo = studioBase) {
  const session = await requireCustomer(returnTo);
  const access = await studioAccess(session.supabase);
  if (!access.granted) forbidden();
  if (access.admin !== true) redirect(`${studioMfaPath}?next=${encodeURIComponent(safeStudioPath(returnTo))}`);
  // The own shop's pages and their actions are closed in the creative studio. Said only to a verified operator.
  if (isShopStudioPath(returnTo) && !switchedOn('shop_studio')) notFound();
  return { ...session, access };
}

/**
 * The same operator gate for server actions that run inside a long browser task (bulk registration): instead of
 * redirecting (which would navigate away mid-batch), it reports why the call cannot run. The database re-checks
 * full Studio authorization in every function regardless.
 */
export async function adminForAction(): Promise<
  | ({ ok: true; access: StudioAccess } & NonNullable<Awaited<ReturnType<typeof getSession>>>)
  | { ok: false; code: 'CN_SESSION_EXPIRED' | 'CN_ADMIN_REQUIRED' | 'CN_MFA_REQUIRED' }> {
  const session = await getSession().catch(() => null);
  if (!session) return { ok: false, code: 'CN_SESSION_EXPIRED' };
  const access = await studioAccess(session.supabase).catch(() => null);
  if (!access) return { ok: false, code: 'CN_SESSION_EXPIRED' };
  if (!access.granted) return { ok: false, code: 'CN_ADMIN_REQUIRED' };
  if (access.admin !== true) return { ok: false, code: 'CN_MFA_REQUIRED' };
  return { ok: true, ...session, access };
}
