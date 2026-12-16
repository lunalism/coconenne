'use server';

import { revalidatePath } from 'next/cache';
import { revalidateCatalog } from '@/lib/seo/catalog';
import { verifyStoredAsset } from '@/lib/admin/assets';
import type { ItemState } from '@/lib/admin/batch';
import { adminForAction } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { validSlug } from '@/lib/commerce/readiness';

// Bulk-registration batches (DEC-070, migration 13). Each call re-runs the operator gate (reporting an ended
// session instead of redirecting) and each database function re-checks full Studio authorization. The state of
// every item is read from products, covers, file versions and verifications, never from the browser.

type Fail = { ok: false; code: string; message: string };
const fail = (code: string): Fail => ({ ok: false, code, message: errorMessage(code) ?? code });
const sha = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export type BatchItemInput = {
  position: number; request: string; draft: Record<string, string>;
  pdf_name: string | null; pdf_bytes: number | null; pdf_sha256: string | null;
  cover_name: string | null; cover_bytes: number | null; cover_sha256: string | null;
};

/** Records the batch (first time) or reopens it, and takes this tab's run lease. */
export async function openBatch(batch: string, label: string, items: BatchItemInput[], holder: string): Promise<{ ok: true; items: number } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(batch) || !isUuid(holder) || !Array.isArray(items) || !items.length || items.length > 300) return fail('CN_BATCH_INVALID');
  for (const item of items) {
    if (!isUuid(item.request) || !Number.isInteger(item.position) || typeof item.draft !== 'object'
      || (item.pdf_sha256 !== null && !sha(item.pdf_sha256)) || (item.cover_sha256 !== null && !sha(item.cover_sha256))) return fail('CN_BATCH_INVALID');
  }
  const { data, error } = await gate.supabase.rpc('studio_import_open', { p_batch: batch, p_label: String(label).slice(0, 200), p_items: items, p_holder: holder });
  if (error) return fail(errorCode(error));
  return { ok: true, items: Number(data) };
}

/** Renews the lease; with an item, records its stage and error code (informational only). */
export async function noteBatch(batch: string, holder: string, request: string | null, stage: string | null, code: string | null): Promise<{ ok: true } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(batch) || !isUuid(holder) || (request !== null && !isUuid(request))) return fail('CN_BATCH_INVALID');
  const { error } = await gate.supabase.rpc('studio_import_note', { p_batch: batch, p_holder: holder, p_request: request, p_stage: stage,
    p_error: code && /^CN_[A-Z_]{2,40}$/.test(code) ? code : null });
  return error ? fail(errorCode(error)) : { ok: true };
}

/** Ends this tab's run ('stopped' or 'finished'); completed work stays. */
export async function closeBatch(batch: string, holder: string, state: 'stopped' | 'finished'): Promise<{ ok: true } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(batch) || !isUuid(holder) || (state !== 'stopped' && state !== 'finished')) return fail('CN_BATCH_INVALID');
  const { error } = await gate.supabase.rpc('studio_import_close', { p_batch: batch, p_holder: holder, p_state: state });
  revalidatePath('/studio', 'layout');
  return error ? fail(errorCode(error)) : { ok: true };
}

/** The authoritative state of every item (used before any retry: an uncertain step is resolved here first). */
export async function batchState(batch: string): Promise<{ ok: true; items: ItemState[] } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(batch)) return fail('CN_BATCH_NOT_FOUND');
  const { data, error } = await gate.supabase.rpc('studio_import_state', { p_batch: batch });
  if (error) return fail(errorCode(error));
  return { ok: true, items: (data ?? []) as ItemState[] };
}

/** Verifies the product's already registered current file again (no upload, no new version). */
export async function verifyRegisteredFile(assetId: string): Promise<{ ok: true } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(assetId)) return fail('CN_PRODUCT_NOT_FOUND');
  const result = await verifyStoredAsset(gate.supabase, gate.viewer.id, assetId);
  revalidateCatalog();
  return result.ok ? { ok: true } : fail(result.code);
}

export type PublishOutcome = { slug: string; outcome: 'published' | 'already' | 'blocked' | 'not_found'; code: string | null; message: string | null };

/** Publishes exactly the reviewed products; each is re-checked in SQL and reported. Repeating is safe. */
export async function publishSelected(slugs: string[]): Promise<{ ok: true; results: PublishOutcome[] } | Fail> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(slugs) || !slugs.length || slugs.length > 300 || !slugs.every((slug) => typeof slug === 'string' && validSlug(slug))) return fail('CN_BATCH_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_publish_products', { p_slugs: slugs });
  if (error) return fail(errorCode(error));
  revalidateCatalog();
  return { ok: true, results: ((data ?? []) as Omit<PublishOutcome, 'message'>[]).map((row) => ({ ...row, message: row.code ? errorMessage(row.code) ?? row.code : null })) };
}
