// The owner's Gumroad listings for the built-in monthly workbooks, checked on the public store on 2026-12-27: same covers,
// explanation language, months and page counts (12 volumes, 1,119 pages), US$3.99 for one month. Each address opens the
// listing with that month chosen. Pure module with relative imports for node --test.
//
// Used only for a workbook the database cannot answer for (see registeredFor). Studio's own offers always win.
// Not here: the free workbooks (downloaded from this site), the 6- and 12-volume sets (no page of their own) and the
// Japanese-explained edition (its storefront is not public).
import { issues } from '../catalog.ts';
import { koreanSeriesEntries } from '../i18n/catalog/korean-series.ts';
import { checkOfferUrl, withVariant, type Offer } from './offers.ts';

const store = 'https://chrisholic.gumroad.com/l/';
const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const listings = {
  'bimoji-ko': { url: `${store}bimoji-japanese-handwriting`, option: (month: number) => `${month}월호`, priceMinor: 399 },
  'korean-handwriting-en': { url: `${store}korean-handwriting-365-en`, option: (month: number) => enMonths[month - 1], priceMinor: 399 },
} as const;

const offer = ({ url, option, priceMinor }: (typeof listings)[keyof typeof listings], month: number): Offer[] => {
  const made = withVariant(url, option(month));
  if (!checkOfferUrl('gumroad', made).ok || !made.includes('?variant=')) throw new Error(`registered offer: ${made}`);
  return [{ platform: 'gumroad', locale: 'all', state: 'on_sale', url: made, priceMode: 'exact', priceMinor, currency: 'USD', buttonLabel: null }];
};
export const registeredOffers: ReadonlyMap<string, Offer[]> = new Map([
  ...issues.map((issue) => [issue.slug, offer(listings['bimoji-ko'], issue.month)] as const),
  ...koreanSeriesEntries.map((entry) => [entry.slug!, offer(listings['korean-handwriting-en'], entry.issue!.month)] as const),
]);

/**
 * The stored offers plus the listings above where the database has no say: `stored` is null without a database or before
 * migration 24, and a workbook without a published product row cannot have an offer there. A published workbook whose
 * offer was hidden, stopped or never entered in Studio stays as Studio says.
 */
export function registeredFor(stored: ReadonlyMap<string, Offer[]> | null, published: { has(slug: string): boolean }): Map<string, Offer[]> {
  const out = new Map(stored ?? []);
  for (const [slug, offers] of registeredOffers) if (!out.has(slug) && (!stored || !published.has(slug))) out.set(slug, offers);
  return out;
}
