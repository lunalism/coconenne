import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { publicSeller, type SellerValues } from '@/lib/commerce/seller';

/**
 * known: the saved display fields (each null until the owner saves it in Studio).
 * unavailable: Supabase is not configured, or the read failed (for example before migration 9): callers
 * render nothing about the seller rather than guessing, and the rest of the page works as before.
 */
export type SellerState = { known: true; values: SellerValues } | { known: false };

/**
 * Public seller and support details (public.seller_info, migration 9), read per request with the
 * visitor's own client, so a save in Studio shows on the next page view without a redeployment.
 * Cached per request so the footer and the page share one query. Only values that pass the same
 * validation as the save are returned.
 */
export const sellerInfo = cache(async (): Promise<SellerState> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { known: false };
  const { data, error } = await supabase.rpc('seller_info');
  if (error) {
    console.error(`Seller info query failed: ${error.code ?? 'unknown'}`);
    return { known: false };
  }
  return { known: true, values: publicSeller(Array.isArray(data) ? data[0] : data) };
});
