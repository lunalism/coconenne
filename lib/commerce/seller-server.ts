import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import { pendingSeller, publicSeller, type PendingKey, type SellerValues } from '@/lib/commerce/seller';

/**
 * known: the saved display fields (each null until the owner saves it in Studio), and which empty ones the owner chose to
 *   announce as “(준비중)” (migration 22; none before it).
 * unavailable: Supabase is not configured, or the read failed (for example before migration 9): callers
 * render nothing about the seller rather than guessing, and the rest of the page works as before.
 */
export type SellerState = { known: true; values: SellerValues; pending: readonly PendingKey[] } | { known: false };

/**
 * Public seller and support details (public.seller_info, migration 9), read per request with the
 * visitor's own client, so a save in Studio shows on the next page view without a redeployment.
 * Cached per request so the footer and the page share one query. Only values that pass the same
 * validation as the save are returned.
 */
export const sellerInfo = cache(async (): Promise<SellerState> => {
  const current = await publicRead('seller_public', { tag: tags.seller, age: ages.site });
  if (!current) return { known: false };
  if (!current.error) {
    const row = current.data as { values?: unknown; pending?: unknown } | null;
    return { known: true, values: publicSeller(row?.values), pending: pendingSeller(row?.pending) };
  }
  // A database before migration 22 has only the earlier function. Any other failure is a failed read, not an empty detail.
  const { data, error } = (beforeMigration(current.error) ? await publicRead('seller_info', { tag: tags.seller, age: ages.site }) : null) ?? current;
  if (error) {
    console.error(`Seller info query failed: ${error.code ?? 'unknown'}`);
    return { known: false };
  }
  return { known: true, values: publicSeller(Array.isArray(data) ? data[0] : data), pending: [] };
});
