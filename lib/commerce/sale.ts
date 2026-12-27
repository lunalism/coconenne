import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { cardOffer, offersFor, offerView, publicOffers, type Offer } from '@/lib/commerce/offers';
import { saleItems, type SaleItem, type SaleRow } from '@/lib/commerce/readiness';
import { staticCatalogue } from '@/lib/commerce/static-catalogue';
import { currentLocale } from '@/lib/i18n/server';
import { salesMode, switchedOn } from '@/lib/site/switches';
import type { CheckoutAccount } from '@/lib/commerce/types';

export type SaleState = {
  /** False when the readiness query failed: callers must not offer ordering. */
  known: boolean;
  /** Published products by slug, with price and whether they can be ordered now (public.catalog_sale). */
  items: ReadonlyMap<string, SaleItem>;
  /** Products that can be ordered here, by slug, with the price an order costs. Empty while the site sells elsewhere. */
  prices: ReadonlyMap<string, number>;
};

const empty = (known: boolean): SaleState => ({ known, items: new Map(), prices: new Map() });

/**
 * Sale readiness comes from Supabase only (public.catalog_sale: published, priced, verified file, active
 * notices and an active payment account). Without Supabase settings nothing is on sale. Cached per
 * request so the page and the footer share one query.
 *
 * Selling on outside platforms (lib/site/switches.ts), “orderable” means a checked address exists for this page's
 * language (public.external_sale, migration 24), and there is no price to order at here. Without a database the built-in
 * list of published diaries stands in, with nothing on sale.
 */
export const saleState = cache(async (): Promise<SaleState> => {
  const supabase = await createSupabaseServerClient();
  const outside = salesMode() === 'external';
  if (!supabase) return outside ? external(saleItems(staticCatalogue), new Map()) : empty(true);
  const [{ data, error }, offers] = await Promise.all([supabase.rpc('catalog_sale'), outside && switchedOn('external_links') ? supabase.rpc('external_sale') : null]);
  if (error) {
    console.error(`Sale readiness query failed: ${error.message}`);
    return empty(false);
  }
  const items = saleItems((data ?? []) as SaleRow[]);
  // Before migration 24, or when the read fails, nothing is offered: “판매 준비 중”, never an unchecked address.
  if (offers?.error) console.error(`Outside offers query failed: ${offers.error.code ?? 'unknown'}`);
  if (outside) return external(items, publicOffers(offers?.data));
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

export const freeWorkbookUrl = () => (switchedOn('free_downloads') ? freeWorkbookUrlFrom(process.env) : null);

async function external(items: Map<string, SaleItem>, offers: ReadonlyMap<string, Offer[]>): Promise<SaleState> {
  const locale = await currentLocale();
  return { known: true, prices: new Map(), items: new Map([...items].map(([slug, item]) => {
    const view = offerView(offersFor(offers.get(slug), locale));
    return [slug, { ...item, price: null, orderable: view.state === 'on_sale', outside: { view, text: cardOffer([view], locale) } }];
  })) };
}
