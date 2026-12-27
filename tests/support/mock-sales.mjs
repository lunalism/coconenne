// TEST ONLY: the outside-offer functions of migration 24 for the local mock. The real rules are tested in external-sales-db.test.ts.
import { randomUUID } from 'node:crypto';

/** Orders and new members closed, as the site runs with outside sales. */
export const freshSales = () => ({ offers: [], switches: { own_orders: false, new_members: false }, hosting: null, admitted: [] });
const offerOf = (row) => ({ slug: row.slug, platform: row.platform, locale: row.locale, state: row.state, url: row.state === 'on_sale' ? row.url : null, price_mode: row.price_mode, price_minor: row.price_minor, currency: row.currency, button_label: row.button_label });
export const mockOffer = (slug, over = {}) => ({ id: randomUUID(), slug, platform: 'gumroad', locale: 'all', url: 'https://example-shop.gumroad.com/l/sample', external_ref: null, price_mode: 'at_seller', price_minor: null, currency: null, button_label: null,
  state: 'on_sale', visible: true, sort_order: 100, link_state: 'ok', link_note: 'operator', checked_at: '2026-12-27T03:00:00Z', revision: 1, updated_at: '2026-12-27T03:00:00Z', ...over });

export function handleSalesPublic({ sales, shop, path, send, response }) {
  const name = path.replace('/rest/v1/rpc/', '');
  if (name === 'external_sale') {
    const open = new Set(shop.shopProducts.filter((p) => p.status === 'published').map((p) => p.slug));
    send(response, 200, sales.offers.filter((row) => open.has(row.slug) && row.visible && (row.state === 'stopped' || (row.state === 'on_sale' && row.link_state === 'ok'))).map(offerOf)); return true;
  }
  if (name === 'site_public') { send(response, 200, { hosting_provider: sales.hosting }); return true; }
  return false;
}

export function handleSalesSession({ sales, shop, session, operator, path, body, send, response, audit }) {
  const name = path.replace('/rest/v1/rpc/', ''), args = body ? JSON.parse(body) : {}, no = (message) => { send(response, 400, { code: 'P0001', message }); return true; };
  if (name === 'member_admitted') { send(response, 200, sales.switches.new_members || sales.admitted.includes(session.user.id) || (shop.shopOrders ?? []).length > 0); return true; }
  if (['place_order', 'place_card_order'].includes(name) && !sales.switches.own_orders) return no('CN_ORDERS_CLOSED');
  if (!/^studio_(external_offer|site)/.test(name)) return false;
  if (!operator) return no('CN_ADMIN_REQUIRED');
  if (name === 'studio_external_offers') {
    send(response, 200, { platforms: [], offers: sales.offers, products: shop.shopProducts.filter((p) => p.status !== 'archived').map((p) => ({ slug: p.slug, title: p.title, status: p.status, category: p.category ?? 'diary', series: p.series ?? null, colour: p.colour ?? null, duration_months: p.duration_months ?? null, dated: p.dated ?? null, year_from: p.year_from ?? null, year_to: p.year_to ?? null, price_krw: p.price_krw ?? null })) }); return true;
  }
  if (name === 'studio_external_offer_save') {
    const old = sales.offers.find((row) => row.slug === args.p_slug && row.locale === args.p_locale && row.platform === args.p_platform);
    if ((old?.revision ?? 0) !== args.p_revision) return no('CN_OFFER_STALE');
    const kept = old && old.url === args.p_values.url;
    const row = { ...mockOffer(args.p_slug), ...old, ...args.p_values, locale: args.p_locale, revision: (old?.revision ?? 0) + 1, link_state: kept ? old.link_state : 'unchecked', link_note: kept ? old.link_note : null, checked_at: kept ? old.checked_at : null };
    sales.offers = [...sales.offers.filter((item) => item !== old), row];
    audit(session.user.id, 'external_offer_saved', { slug: args.p_slug });
    send(response, 200, { id: row.id, revision: row.revision, link_state: row.link_state }); return true;
  }
  const row = sales.offers.find((item) => item.id === args.p_id);
  if (name === 'studio_external_offer_checked') { if (!row || row.url !== args.p_url) return no('CN_OFFER_STALE'); Object.assign(row, { link_state: args.p_ok ? 'ok' : 'problem', link_note: args.p_note, checked_at: new Date().toISOString() }); send(response, 200, true); return true; }
  if (name === 'studio_external_offer_remove') { if (!row || row.revision !== args.p_revision) return no('CN_OFFER_STALE'); sales.offers = sales.offers.filter((item) => item !== row); send(response, 200, true); return true; }
  if (name === 'studio_site_switch') { sales.switches[args.p_name] = args.p_on; send(response, 200, args.p_on); return true; }
  if (name === 'studio_site_save') { sales.hosting = args.p_hosting_provider.trim() || null; send(response, 200, true); return true; }
  if (name === 'studio_site') {
    const orders = shop.shopOrders ?? [], count = (status) => orders.filter((order) => order.status === status).length, at = new Date().toISOString();
    send(response, 200, { hosting_provider: sales.hosting, switches: Object.fromEntries(Object.entries(sales.switches).map(([key, enabled]) => [key, { enabled, changed_at: at }])), products: { published: shop.shopProducts.filter((p) => p.status === 'published').length, draft: shop.shopProducts.filter((p) => p.status === 'draft').length },
      earlier: { members: 2, operators: 1, buyers: orders.length ? 1 : 0, paid: count('paid'), unpaid: count('awaiting_payment'), refunding: count('refund_requested'), orders: orders.length }, recent: [{ at, kind: 'external_offer_saved' }] }); return true;
  }
  return false;
}
