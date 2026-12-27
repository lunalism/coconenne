import { OfferCard } from '@/components/offer-card';
import { PolicyLinks } from '@/components/policy-links';
import type { OfferView } from '@/lib/commerce/offers';
import { saleState } from '@/lib/commerce/sale';
import type { Locale } from '@/lib/i18n/config';

/** Where to buy a product when the site sells on outside platforms. No sign-in, no order form; without a checked address no button. */
export async function ExternalPurchase({ slug, locale }: { slug: string; locale: Locale }) {
  const { known, items } = await saleState();
  const view: OfferView = items.get(slug)?.outside?.view ?? { state: 'preparing' };
  return <><OfferCard view={view} locale={locale} unknown={!known} />{view.state === 'on_sale' && <PolicyLinks locale={locale} show={['refund', 'license']} />}</>;
}
