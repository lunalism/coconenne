import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';

export type SaleState = {
  /** False when the products query failed: callers must not offer ordering. */
  known: boolean;
  /** Published products with a price, by slug. The only source of sale prices. */
  prices: ReadonlyMap<string, number>;
};

/**
 * Sale availability comes from Supabase only (RLS shows anonymous visitors
 * published rows). Nothing is published yet, so every issue reads
 * “판매 준비 중”. Without Supabase settings nothing is on sale. Cached per
 * request so the page and the footer share one query.
 */
export const saleState = cache(async (): Promise<SaleState> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { known: true, prices: new Map() };
  const { data, error } = await supabase.from('products').select('slug, price_krw')
    .eq('status', 'published').not('price_krw', 'is', null);
  if (error) {
    console.error(`Products query failed: ${error.message}`);
    return { known: false, prices: new Map() };
  }
  return { known: true, prices: new Map((data ?? []).map((row: { slug: string; price_krw: number }) => [row.slug, row.price_krw])) };
});

export const freeWorkbookUrl = () => freeWorkbookUrlFrom(process.env);
