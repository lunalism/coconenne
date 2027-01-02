import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { tags } from '@/lib/cache/tags';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { cardOffer, publicOffers, type Offer, type OfferView } from '@/lib/commerce/offers';
import { outsideViews } from '@/lib/commerce/outside';
import { publicListings, type Held, type Listings } from '@/lib/commerce/listings';
import { controlledListings, controlledView, type SaleControls } from '@/lib/commerce/controls';
import { DIARY_SERIES } from '@/lib/commerce/diary-series';
import { diaryPreviewGroup } from '@/lib/diary-previews';
import { goodsNow } from '@/lib/goods/server';
import type { Locale } from '@/lib/i18n/config';
import { saleControls } from '@/lib/commerce/controls-server';
import { saleItems, type SaleItem, type SaleRow } from '@/lib/commerce/readiness';
import { staticCatalogue } from '@/lib/commerce/static-catalogue';
import { mark, str } from '@/lib/content/content';
import { hiddenProducts, productTexts } from '@/lib/content/server';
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
  /** The outside product pages (lib/commerce/listings.ts): sets, samples and free files that are no product here. Empty when nothing may be offered. */
  listings: Listings;
};

const empty = (known: boolean): SaleState => ({ known, items: new Map(), prices: new Map(), outside: new Map(), listings: new Map() });

/**
 * Sale readiness comes from Supabase only (public.catalog_sale: published, priced, verified file, active
 * notices and an active payment account). Without Supabase settings nothing is on sale. Cached per
 * request so the page and the footer share one query.
 *
 * Selling on outside platforms (lib/site/switches.ts), “orderable” means a checked address exists for this page's
 * language (public.external_sale, migration 24, or the product page records of migration 26), and there is no price to
 * order at here. Without a database the built-in list of published diaries stands in, sold as the built-in records say.
 */
type Source = { known: false } | { known: true; bare: boolean; items: Map<string, SaleItem>; stored: ReadonlyMap<string, Offer[]>; pages: { listings: Listings; held: Held } | null };
const saleSource = cache(async (): Promise<Source> => {
  const outside = salesMode() === 'external';
  const linked = outside && switchedOn('external_links');
  const [products, offers, pages] = await Promise.all([publicRead('catalog_sale', { tag: tags.catalog }), linked ? publicRead('external_sale', { tag: tags.offers }) : null, linked ? publicRead('external_listings', { tag: tags.offers }) : null]);
  if (!products) return { known: true, bare: true, items: outside ? saleItems(staticCatalogue) : new Map(), stored: new Map(), pages: linked ? publicListings(null) : null };
  const { data, error } = products;
  if (error) {
    console.error(`Sale readiness query failed: ${error.message}`);
    return { known: false };
  }
  const items = await withTexts(saleItems((data ?? []) as SaleRow[]));
  // Before migrations 24 and 26 the built-in records answer; when a read fails nothing is offered: “판매 준비 중”, never an unchecked address.
  const failed = [offers, pages].map((read) => read?.error).find((read) => read && !beforeMigration(read));
  if (failed) console.error(`Outside offers query failed: ${failed.code ?? 'unknown'}`);
  return { known: true, bare: false, items, stored: publicOffers(offers?.data), pages: linked && !failed ? publicListings(pages?.data) : null };
});
export const saleState = cache(async (): Promise<SaleState> => {
  const source = await saleSource();
  if (!source.known) return empty(false);
  const { items, stored, pages } = source;
  if (salesMode() === 'external') return external(items, stored, pages);
  if (source.bare) return empty(true);
  const prices = new Map([...items].filter(([, item]) => item.orderable).map(([slug, item]) => [slug, item.price as number]));
  return { known: true, items, prices, outside: new Map(), listings: new Map() };
});

/** The products as Studio describes them: titles, introductions and order changed there, and without what is hidden there. */
async function withTexts(items: Map<string, SaleItem>): Promise<Map<string, SaleItem>> {
  const [hidden, texts] = await Promise.all([hiddenProducts(), productTexts(await currentLocale())]);
  return new Map([...items].filter(([slug]) => !hidden.has(slug)).map(([slug, item]) => {
    const own = texts.get(slug);
    return [slug, own ? { ...item, title: str(own.title) || item.title, description: str(own.summary) || item.description, sortOrder: typeof own.sort === 'number' ? own.sort : item.sortOrder } : item];
  }));
}

/** The published state of prices, addresses and products, for Studio's check after a change. */
export const offersMark = cache(async () => { const [{ outside, listings }, { free }] = await Promise.all([saleState(), saleControls()]); return `offers-${mark([free, [...outside].map(([slug, { view }]) => [slug, view]).sort(([a], [b]) => String(a).localeCompare(String(b))), [...listings]])}`; });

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

/** The free workbook of this site, unless the deployment or the operator (migration 31) switched it off. */
export const freeWorkbookUrl = async () => (switchedOn('free_downloads') && (await saleControls()).free ? freeWorkbookUrlFrom(process.env) : null);

const viewsIn = async (items: Map<string, SaleItem>, stored: ReadonlyMap<string, Offer[]>, pages: { listings: Listings; held: Held } | null, locale: Locale) => {
  const [hidden, controls] = await Promise.all([hiddenProducts(), saleControls()]);
  return withEditions(outsideViews({ items, stored, pages, hidden, controls, locale }), items, controls, locale);
};
/** What the buttons of every language do right now, for Studio → 판매 링크: made by the same steps as the pages. Null when it cannot be told. */
export async function saleEverywhere(): Promise<Record<Locale, ReadonlyMap<string, OfferView>> | null> {
  const source = await saleSource();
  if (!source.known || salesMode() !== 'external') return null;
  const [ko, en, ja] = await Promise.all((['ko', 'en', 'ja'] as const).map((locale) => viewsIn(source.items, source.stored, source.pages, locale)));
  return { ko, en, ja };
}

async function external(items: Map<string, SaleItem>, stored: ReadonlyMap<string, Offer[]>, pages: { listings: Listings; held: Held } | null): Promise<SaleState> {
  const locale = await currentLocale(), controls = await saleControls(), views = await viewsIn(items, stored, pages, locale);
  const outside = new Map([...views].map(([slug, view]) => [slug, { view, text: cardOffer([view], locale) }] as const));
  return { known: true, prices: new Map(), outside, listings: pages ? controlledListings(pages.listings, controls, locale) : new Map(), items: new Map([...items].map(([slug, item]) => {
    const own = outside.get(slug)!;
    return [slug, { ...item, price: null, orderable: own.view.state === 'on_sale', outside: own }];
  })) };
}

/**
 * The editions of a diary that were added in Studio (migration 37) beside those of the built-in records: one entry serves all
 * colours of a diary. An edition entered there replaces the record of the same language; paused or ended there, it is not sold.
 */
async function withEditions(views: Map<string, OfferView>, items: ReadonlyMap<string, SaleItem>, controls: SaleControls, locale: Locale): Promise<Map<string, OfferView>> {
  const { diaries } = await goodsNow(locale);
  if (!diaries.size || !switchedOn('external_links')) return views;
  return new Map([...views].map(([slug, view]) => {
    const item = items.get(slug), group = item?.series === DIARY_SERIES ? diaryPreviewGroup(item.diary) : null, added = group ? diaries.get(group.key) ?? [] : [];
    if (!added.length) return [slug, view];
    const languages = new Set(added.map((pdf) => pdf.language)), offers = [...(view.state === 'on_sale' ? view.offers : []).filter((offer) => !offer.language || !languages.has(offer.language)), ...added.flatMap((pdf) => (pdf.offer?.state === 'on_sale' ? [{ ...pdf.offer, allColours: pdf.allColours }] : []))];
    return [slug, offers.length ? controlledView({ state: 'on_sale', offers: offers.sort((a, b) => Number(b.language === locale) - Number(a.language === locale)) }, controls, locale) : view.state === 'on_sale' ? { state: 'stopped' } : view];
  }));
}
