'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { createServiceClient } from '@/lib/supabase/service';

// requireAdmin() is the server-side gate; the SQL functions re-check the
// admin grant, so a forged action call without one changes nothing.

export async function confirmPayment(id: string, form: FormData) {
  const back = '/admin/orders';
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_ORDER_NOT_FOUND`);
  if (form.get('matched') !== 'on') redirect(`${back}?error=CN_MATCH_REQUIRED`);
  const { error } = await supabase.rpc('confirm_payment', { p_order: id, p_evidence_ref: String(form.get('evidence') ?? '') });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath('/admin', 'layout');
  redirect(back);
}

export async function setProductStatus(slug: string, status: 'draft' | 'published' | 'archived') {
  const back = '/admin/products';
  const { supabase } = await requireAdmin(back);
  const { error } = await supabase.rpc('set_product_status', { p_slug: slug, p_status: status });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath('/admin', 'layout');
  redirect(back);
}

/**
 * Streams the stored private object through SHA-256 (constant memory, no file
 * bytes in the response) and records the result with the secret key, since
 * asset_verifications has no API write privilege. Publishing requires the
 * latest verification of the current asset version to pass.
 */
export async function verifyAsset(assetId: string) {
  const back = '/admin/products';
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
  revalidatePath('/admin', 'layout');
  redirect(ok ? back : `${back}?error=CN_ASSET_UNVERIFIED`);
}
