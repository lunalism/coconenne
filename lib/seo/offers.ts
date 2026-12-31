// The page's own offers as structured data. Pure module (node --test).
import { offerCopy, platforms, type OfferView } from '../commerce/offers.ts';
import type { Locale } from '../i18n/config.ts';
import type { OfferFacts } from './jsonld.ts';

const homes = { gumroad: 'https://gumroad.com', booth: 'https://booth.pm', etsy: 'https://www.etsy.com', kmong: 'https://kmong.com' } as const;
/**
 * Only what the buttons say: on sale now, at an exact price. “From”, “about” and hidden prices are no price, and a paused or
 * ended sale is no offer. A page that offers two editions names each as the page does.
 */
export function viewOffers(view: OfferView | undefined, locale: Locale): OfferFacts[] {
  if (view?.state !== 'on_sale') return [];
  return view.offers.flatMap((offer) => (offer.url && offer.priceMode === 'exact' && offer.priceMinor && offer.currency ? [{ priceMinor: offer.priceMinor, currency: offer.currency, url: offer.url,
    store: { name: platforms[offer.platform].name, url: homes[offer.platform] }, ...(view.offers.length > 1 && offer.language ? { name: offerCopy(locale).languages[offer.language] } : {}) }] : []));
}
