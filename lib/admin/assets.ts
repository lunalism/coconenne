import 'server-only';
import { switchedOn } from '@/lib/site/switches';
import { createHash } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/service';
import type { createSupabaseServerClient } from '@/lib/supabase/server';

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
export type VerifyResult = { ok: true } | { ok: false; code: string };

/**
 * Server-side verification of a stored paid PDF (the existing flow, DEC-031): streams the private
 * object through SHA-256 in constant memory, compares bytes and hash with the registered asset version,
 * and records the result with the secret key (asset_verifications has no API write privilege).
 * Call only after requireAdmin(); the asset row is read with the operator's own session (RLS).
 */
export async function verifyStoredAsset(supabase: Client, operatorId: string, assetId: string): Promise<VerifyResult> {
  if (!switchedOn('file_checks')) return { ok: false, code: 'CN_FILE_CHECKS_OFF' };
  const storage = createServiceClient();
  if (!storage) return { ok: false, code: 'CN_DELIVERY_UNAVAILABLE' };
  const { data: asset, error } = await supabase.from('asset_versions')
    .select('id, object_path, byte_length, sha256').eq('id', assetId).maybeSingle<{ id: string; object_path: string; byte_length: number; sha256: string }>();
  if (error || !asset) return { ok: false, code: 'CN_PRODUCT_NOT_FOUND' };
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
    asset_version_id: asset.id, ok, observed_bytes: observedBytes, observed_sha256: observedSha, checked_by: operatorId,
  });
  if (writeError) return { ok: false, code: 'CN_UNKNOWN' };
  return ok ? { ok: true } : { ok: false, code: 'CN_ASSET_UNVERIFIED' };
}
