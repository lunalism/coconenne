'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cleanLabel } from '@/lib/admin/labels';
import { studioBase, studioPath, studioSecurityPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { createServiceClient } from '@/lib/supabase/service';

// Server actions can be invoked by POST to any page with the action's id, so the
// /studio location protects nothing by itself. requireAdmin() is the server-side
// gate (grant + registered aal2 session, decided in SQL) and the SQL functions
// re-check it, so a forged action call without both changes nothing.

export async function confirmPayment(id: string, form: FormData) {
  const back = studioPath('orders');
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_ORDER_NOT_FOUND`);
  if (form.get('matched') !== 'on') redirect(`${back}?error=CN_MATCH_REQUIRED`);
  const { error } = await supabase.rpc('confirm_payment', { p_order: id, p_evidence_ref: String(form.get('evidence') ?? '') });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}

export async function setProductStatus(slug: string, status: 'draft' | 'published' | 'archived') {
  const back = studioPath('products');
  const { supabase } = await requireAdmin(back);
  const { error } = await supabase.rpc('set_product_status', { p_slug: slug, p_status: status });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}

/**
 * Streams the stored private object through SHA-256 (constant memory, no file
 * bytes in the response) and records the result with the secret key, since
 * asset_verifications has no API write privilege. Publishing requires the
 * latest verification of the current asset version to pass.
 */
export async function verifyAsset(assetId: string) {
  const back = studioPath('products');
  const { supabase, viewer } = await requireAdmin(back);
  if (!isUuid(assetId)) redirect(`${back}?error=CN_PRODUCT_NOT_FOUND`);
  const storage = createServiceClient();
  if (!storage) redirect(`${back}?error=CN_DELIVERY_UNAVAILABLE`);
  const { data: asset, error } = await supabase.from('asset_versions')
    .select('id, object_path, byte_length, sha256').eq('id', assetId).maybeSingle<{ id: string; object_path: string; byte_length: number; sha256: string }>();
  if (error || !asset) redirect(`${back}?error=CN_PRODUCT_NOT_FOUND`);
  let observedBytes: number | null = null;
  let observedSha: string | null = null;
  const { data: signed } = await storage.storage.from('paid-workbooks').createSignedUrl(asset.object_path, 60);
  if (signed?.signedUrl) {
    const response = await fetch(signed.signedUrl, { cache: 'no-store' });
    if (response.ok && response.body) {
      const hash = createHash('sha256');
      let bytes = 0;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
        bytes += value.byteLength;
      }
      observedBytes = bytes;
      observedSha = hash.digest('hex');
    }
  }
  const ok = observedBytes === Number(asset.byte_length) && observedSha === asset.sha256;
  const { error: writeError } = await storage.from('asset_verifications').insert({
    asset_version_id: asset.id, ok, observed_bytes: observedBytes, observed_sha256: observedSha, checked_by: viewer.id,
  });
  if (writeError) redirect(`${back}?error=CN_UNKNOWN`);
  revalidatePath(studioBase, 'layout');
  redirect(ok ? back : `${back}?error=CN_ASSET_UNVERIFIED`);
}

/**
 * Renames one of the operator's own approved authenticators. The factor is identified by its id
 * (never by position or time); public.studio_factor_rename re-checks full studio authentication
 * (is_admin: grant + registered aal2 session) and that the factor belongs to this user. Only the
 * display label changes: no factor, secret or session is touched.
 */
export async function renameFactor(factorId: string, form: FormData) {
  const back = studioSecurityPath;
  const { supabase } = await requireAdmin(back);
  if (!isUuid(factorId)) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  const label = cleanLabel(form.get('label'));
  if (!label) redirect(`${back}?error=CN_LABEL_INVALID`);
  const { error } = await supabase.rpc('studio_factor_rename', { p_factor: factorId, p_label: label });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?renamed=1`);
}

// ---------------------------------------------------------------------------
// Authenticator replacement (migration 6, DEC-048). Order and checks:
//  1. the operator's code for the authenticator they KEEP is counted (studio_mfa_attempt, secret key)
//     and verified by Supabase, so this session is freshly upgraded with the kept factor;
//  2. studio_replacement_begin (secret key) binds a 15-minute replacement to this session;
//  3. studio_replacement_revoke ends this app's approval of the replaced factor (SQL keeps the kept one);
//  4. Supabase removes the replaced factor (mfa.unenroll; aal2 needed), and studio_replacement_removed
//     confirms in SQL that it is gone. Then /studio/mfa may approve ONE new factor in this session.
// Every step is retry-safe; a failure after step 3 leaves the old factor unable to open the studio.
// No codes, secrets or tokens are logged or stored.
// ---------------------------------------------------------------------------

async function advanceReplacement(supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'], id: string, target: string) {
  const { data: stage, error } = await supabase.rpc('studio_replacement_revoke', { p_id: id });
  if (error) return errorCode(error);
  if (stage === 'revoked') {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: target });
    // Already gone counts as removed; the database checks auth.mfa_factors itself.
    if (unenrollError && unenrollError.code !== 'mfa_factor_not_found') return 'CN_REPLACE_UNENROLL_FAILED';
    const { error: removedError } = await supabase.rpc('studio_replacement_removed', { p_id: id });
    if (removedError) return errorCode(removedError);
  }
  return null;
}

export async function beginReplacement(targetId: string, form: FormData) {
  const back = studioSecurityPath;
  const { supabase, viewer, access } = await requireAdmin(back);
  const approved = access.approved_factors ?? [];
  // Only one of this operator's two approved factors; the other one is kept. Never the last factor.
  if (!isUuid(targetId) || !approved.includes(targetId) || approved.length !== 2) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  if (access.replacement) redirect(`${back}?error=CN_REPLACE_OPEN`);
  const retained = approved.find((id) => id !== targetId)!;
  const code = String(form.get('code') ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) redirect(`${back}?error=CN_MFA_CODE_FORMAT&replace=${targetId}`);
  const { data: verified } = await supabase.auth.getClaims();
  const sessionId = verified?.claims?.session_id;
  const service = createServiceClient();
  if (typeof sessionId !== 'string' || !isUuid(sessionId) || !service) redirect(`${back}?error=CN_MFA_SESSION_INVALID`);
  const { data: gate, error: gateError } = await service.rpc('studio_mfa_attempt', { p_user: viewer.id, p_session: sessionId });
  if (gateError) redirect(`${back}?error=${errorCode(gateError)}`);
  if (!(gate as { allowed: boolean }).allowed) redirect(`${back}?error=CN_MFA_LOCKED`);
  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: retained, code });
  if (verifyError) redirect(`${back}?error=CN_MFA_CODE_WRONG&replace=${targetId}`);
  const { data: id, error: beginError } = await service.rpc('studio_replacement_begin', {
    p_user: viewer.id, p_session: sessionId, p_retained: retained, p_target: targetId,
  });
  if (beginError) {
    // The session is now upgraded with the kept factor; register it under that (approved) factor so it stays a studio session.
    await service.rpc('studio_mfa_register', { p_user: viewer.id, p_session: sessionId, p_factor: retained });
    redirect(`${back}?error=${errorCode(beginError)}`);
  }
  const problem = await advanceReplacement(supabase, String(id), targetId);
  revalidatePath(studioBase, 'layout');
  redirect(problem ? `${back}?error=${problem}` : back);
}

export async function retryReplacement(id: string) {
  const back = studioSecurityPath;
  const { supabase, access } = await requireAdmin(back);
  const open = access.replacement;
  if (!open || open.id !== id) redirect(`${back}?error=CN_REPLACE_NOT_FOUND`);
  const problem = await advanceReplacement(supabase, open.id, open.target);
  revalidatePath(studioBase, 'layout');
  redirect(problem ? `${back}?error=${problem}` : back);
}

export async function cancelReplacement(id: string) {
  const back = studioSecurityPath;
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_REPLACE_NOT_FOUND`);
  const { error } = await supabase.rpc('studio_replacement_cancel', { p_id: id });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}

/** Removes from Supabase Auth a factor whose studio approval was already revoked; only ids the database lists. */
export async function removeRevokedFactor(factorId: string) {
  const back = studioSecurityPath;
  const { supabase, access } = await requireAdmin(back);
  if (!(access.revoked_factors ?? []).some((factor) => factor.id === factorId)) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
  if (unenrollError && unenrollError.code !== 'mfa_factor_not_found') redirect(`${back}?error=CN_REPLACE_UNENROLL_FAILED`);
  const { error } = await supabase.rpc('studio_revoked_factor_removed', { p_factor: factorId });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}
