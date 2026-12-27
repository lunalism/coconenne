// Synthetic outside offers for the local review copy of Studio. The addresses are made up (“example-shop”) and never leave it.
import type { OfferRow, OffersData, SiteFacts } from '../admin/offers.ts';
import { platforms, withVariant } from '../commerce/offers.ts';
import { staticCatalogue } from '../commerce/static-catalogue.ts';

const base = 'https://example-shop.gumroad.com/l/';
const row = (slug: string, index: number, change: Partial<OfferRow>): OfferRow => ({ id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, slug, platform: 'gumroad', locale: 'all', url: `${base}sample`, external_ref: null, price_mode: 'at_seller', price_minor: null, currency: null,
  button_label: null, state: 'on_sale', visible: true, sort_order: 100, link_state: 'ok', link_note: 'http_200', checked_at: '2026-12-27T03:00:00Z', revision: 1, updated_at: '2026-12-27T03:00:00Z', ...change });

export function demoOffers(populated: boolean): OffersData {
  const products = staticCatalogue.map((item) => ({ slug: item.slug, title: item.title ?? item.slug, status: 'published', category: 'diary', series: item.series ?? null, colour: item.colour ?? null, duration_months: item.duration_months ?? null, dated: item.dated ?? null,
    year_from: item.year_from ?? null, year_to: item.year_to ?? null, price_krw: null }));
  const list = Object.entries(platforms).map(([code, item]) => ({ code, name: item.name, hosts: [...item.hosts], enabled: item.enabled }));
  const [a, b, c, d, e] = products.map((item) => item.slug);
  return { platforms: list, products, offers: populated ? [
    row(a, 1, { url: withVariant(`${base}sample-diary`, '크림'), price_mode: 'from', price_minor: 500, currency: 'USD' }), row(a, 2, { locale: 'en', price_mode: 'exact', price_minor: 990, currency: 'USD' }),
    row(b, 3, { link_state: 'problem', link_note: 'not_found' }), row(c, 4, { link_state: 'unchecked', link_note: null, checked_at: null }), row(d, 5, { state: 'stopped' }), row(e, 6, { visible: false })] : [] };
}
export const demoSite = (populated: boolean, now: Date): SiteFacts => ({ hosting_provider: null, switches: { own_orders: { enabled: !populated, changed_at: now.toISOString() }, new_members: { enabled: !populated, changed_at: now.toISOString() } }, products: { published: 55, draft: populated ? 2 : 0 },
  earlier: populated ? { members: 4, operators: 1, buyers: 2, paid: 3, unpaid: 0, refunding: 1, orders: 5 } : { members: 1, operators: 1, buyers: 0, paid: 0, unpaid: 0, refunding: 0, orders: 0 },
  recent: populated ? ['external_offer_saved', 'site_switch', 'seller_settings_updated'].map((kind, index) => ({ kind, at: new Date(now.getTime() - (index + 1) * 3600_000).toISOString() })) : [] });
