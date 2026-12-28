import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { tags } from '@/lib/cache/tags';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { cardOffer, offersFor, offerView, publicOffers, type Offer, type OfferView } from '@/lib/commerce/offers';
import { registeredFor } from '@/lib/commerce/registered-offers';
import { saleItems, type SaleItem, type SaleRow } from '@/lib/commerce/readiness';
import { staticCatalogue } from '@/lib/commerce/static-catalogue';
import { mark, str } from '@/lib/content/content';
import { hiddenProducts, productTexts } from '@/lib/content/server';
import { defaultLocale } from '@/lib/i18n/config';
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
  /** Selling on outside platforms: what this page's language offers per product, workbooks without a product row included. */
  outside: ReadonlyMap<string, { view: OfferView; text: string }>;
};

const empty = (known: boolean): SaleState => ({ known, items: new Map(), prices: new Map(), outside: new Map() });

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
  const outside = salesMode() === 'external';
  const [products, offers] = await Promise.all([publicRead('catalog_sale', { tag: tags.catalog }), outside && switchedOn('external_links') ? publicRead('external_sale', { tag: tags.offers }) : null]);
  if (!products) return outside ? external(saleItems(staticCatalogue), null) : empty(true);
  const { data, error } = products;
  if (error) {
    console.error(`Sale readiness query failed: ${error.message}`);
    return empty(false);
  }
  const items = await withTexts(saleItems((data ?? []) as SaleRow[]));
  // Before migration 24 the checked listings answer; when the read fails nothing is offered: “판매 준비 중”, never an unchecked address.
  const missing = offers?.error && beforeMigration(offers.error);
  if (offers?.error && !missing) console.error(`Outside offers query failed: ${offers.error.code ?? 'unknown'}`);
  if (outside) return external(items, missing ? null : publicOffers(offers?.data));
  const prices = new Map([...items].filter(([, item]) => item.orderable).map(([slug, item]) => [slug, item.price as number]));
  return { known: true, items, prices, outside: new Map() };
});

/** A server action has no page language (lib/i18n/server.ts); the names in an order are Korean. */
const textLocale = () => currentLocale().catch(() => defaultLocale);

/** The products as Studio describes them: titles, introductions and order changed there, and without what is hidden there. */
async function withTexts(items: Map<string, SaleItem>): Promise<Map<string, SaleItem>> {
  const [hidden, texts] = await Promise.all([hiddenProducts(), productTexts(await textLocale())]);
  return new Map([...items].filter(([slug]) => !hidden.has(slug)).map(([slug, item]) => {
    const own = texts.get(slug);
    return [slug, own ? { ...item, title: str(own.title) || item.title, description: str(own.summary) || item.description, sortOrder: typeof own.sort === 'number' ? own.sort : item.sortOrder } : item];
  }));
}

/** The published state of prices, addresses and products, for Studio's check after a change. */
export const offersMark = cache(async () => `offers-${mark([...(await saleState()).outside].map(([slug, { view }]) => [slug, view]).sort(([a], [b]) => String(a).localeCompare(String(b))))}`);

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

/** stored: null when the database has no list of offers (none configured, or before migration 24). */
async function external(items: Map<string, SaleItem>, stored: ReadonlyMap<string, Offer[]> | null): Promise<SaleState> {
  const locale = await textLocale();
  const offers = switchedOn('external_links') ? registeredFor(stored, items) : new Map<string, Offer[]>();
  const hidden = await hiddenProducts();
  const outside = new Map([...new Set([...items.keys(), ...offers.keys()])].filter((slug) => !hidden.has(slug)).map((slug) => {
    const view = offerView(offersFor(offers.get(slug), locale));
    return [slug, { view, text: cardOffer([view], locale) }] as const;
  }));
  return { known: true, prices: new Map(), outside, items: new Map([...items].map(([slug, item]) => {
    const own = outside.get(slug)!;
    return [slug, { ...item, price: null, orderable: own.view.state === 'on_sale', outside: own }];
  })) };
}
