'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cleanLabel } from '@/lib/admin/labels';
import { studioBase, studioPath } from '@/lib/admin/paths';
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
  const back = studioPath('');
  const { supabase } = await requireAdmin(back);
  if (!isUuid(factorId)) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  const label = cleanLabel(form.get('label'));
  if (!label) redirect(`${back}?error=CN_LABEL_INVALID`);
  const { error } = await supabase.rpc('studio_factor_rename', { p_factor: factorId, p_label: label });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?renamed=1`);
}
