// What a page in one language offers for every product while the site sells on outside platforms. Pure module with relative
// imports: the pages (lib/commerce/sale.ts) and the telephone assistant's lookups (lib/mcp) decide with this one function.
import { issues } from '../catalog.ts';
import { koreanJaEntries, koreanSeriesEntries } from '../i18n/catalog/korean-series.ts';
import type { Locale } from '../i18n/config.ts';
import { controlledView, type SaleControls } from './controls.ts';
import { listedOffers, type Held, type Listings } from './listings.ts';
import { offersFor, offerView, type Offer, type OfferView } from './offers.ts';
import type { SaleItem } from './readiness.ts';

/** Workbook pages exist without a product row in the database. */
export const workbookSlugs: readonly string[] = [...issues.map((issue) => issue.slug), ...[...koreanSeriesEntries, ...koreanJaEntries].map((entry) => entry.slug!)];

export type OutsideInput = { items: ReadonlyMap<string, SaleItem>; /** Offers saved for one product. */ stored: ReadonlyMap<string, Offer[]>; /** Null when no product page may be offered. */ pages: { listings: Listings; held: Held } | null;
  hidden: ReadonlySet<string>; controls: SaleControls; locale: Locale };
/**
 * An offer Studio saved for one product comes first. A product whose own offer is held back (hidden, not on sale or not
 * checked) stays without one. Everything else is sold as its product page record says; `pages` is null when nothing may be.
 */
export function outsideViews({ items, stored, pages, hidden, controls, locale }: OutsideInput): Map<string, OfferView> {
  const offersOf = (slug: string) => {
    const own = offersFor(stored.get(slug), locale);
    if (own.length) return own;
    return !pages || pages.held.has(`${slug}|${locale}`) || pages.held.has(`${slug}|all`) ? [] : listedOffers(pages.listings, slug, locale, items.get(slug));
  };
  return new Map([...new Set([...items.keys(), ...workbookSlugs])].filter((slug) => !hidden.has(slug)).map((slug) => [slug, controlledView(offerView(offersOf(slug)), controls, locale)]));
}
