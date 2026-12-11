import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { saleItems, type SaleItem, type SaleRow } from '@/lib/commerce/readiness';
import type { CheckoutAccount } from '@/lib/commerce/types';

export type SaleState = {
  /** False when the readiness query failed: callers must not offer ordering. */
  known: boolean;
  /** Published products by slug, with price and whether they can be ordered now (public.catalog_sale). */
  items: ReadonlyMap<string, SaleItem>;
  /** Orderable products only, by slug: the only source of sale prices on the storefront. */
  prices: ReadonlyMap<string, number>;
};

const empty = (known: boolean): SaleState => ({ known, items: new Map(), prices: new Map() });

/**
 * Sale readiness comes from Supabase only (public.catalog_sale: published, priced, verified file, active
 * notices and an active payment account). Without Supabase settings nothing is on sale. Cached per
 * request so the page and the footer share one query.
 */
export const saleState = cache(async (): Promise<SaleState> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return empty(true);
  const { data, error } = await supabase.rpc('catalog_sale');
  if (error) {
    console.error(`Sale readiness query failed: ${error.message}`);
    return empty(false);
  }
  const items = saleItems((data ?? []) as SaleRow[]);
  const prices = new Map([...items].filter(([, item]) => item.orderable).map(([slug, item]) => [slug, item.price as number]));
  return { known: true, items, prices };
});

/** Active payment accounts for the order form: id and bank name only (public.checkout_payment_accounts). */
export const checkoutAccounts = cache(async (): Promise<CheckoutAccount[] | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('checkout_payment_accounts');
  if (error) {
    console.error(`Checkout accounts query failed: ${error.message}`);
    return null;
  }
  return (data ?? []) as CheckoutAccount[];
});

export const freeWorkbookUrl = () => freeWorkbookUrlFrom(process.env);
