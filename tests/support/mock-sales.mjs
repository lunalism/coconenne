// TEST ONLY: the outside-offer functions of migration 24 for the local mock. The real rules are tested in external-sales-db.test.ts.
import { randomUUID } from 'node:crypto';

/** Orders and new members closed, as the site runs with outside sales. */
export const freshSales = () => ({ offers: [], listings: [], controls: [], switches: { own_orders: false, new_members: false }, hosting: null, admitted: [] });
const offerOf = (row) => ({ slug: row.slug, platform: row.platform, locale: row.locale, state: row.state, url: row.state === 'on_sale' ? row.url : null, price_mode: row.price_mode, price_minor: row.price_minor, currency: row.currency, button_label: row.button_label });
export const mockOffer = (slug, over = {}) => ({ id: randomUUID(), slug, platform: 'gumroad', locale: 'all', url: 'https://example-shop.gumroad.com/l/sample', external_ref: null, price_mode: 'at_seller', price_minor: null, currency: null, button_label: null,
  state: 'on_sale', visible: true, sort_order: 100, link_state: 'ok', link_note: 'operator', checked_at: '2026-12-27T03:00:00Z', revision: 1, updated_at: '2026-12-27T03:00:00Z', ...over });

export function handleSalesPublic({ sales, shop, path, send, response }) {
  const name = path.replace('/rest/v1/rpc/', '');
  if (name === 'external_sale') {
    const open = new Set(shop.shopProducts.filter((p) => p.status === 'published').map((p) => p.slug));
    send(response, 200, sales.offers.filter((row) => open.has(row.slug) && row.visible && (['stopped', 'ended'].includes(row.state) || (row.state === 'on_sale' && row.link_state === 'ok'))).map(offerOf)); return true;
  }
  if (name === 'sale_controls') { send(response, 200, sales.controls?.[0]?.data ?? null); return true; }
  if (name === 'search_settings') {
    if (sales.searchFail) { send(response, sales.searchFail === 'missing' ? 404 : 500, { code: sales.searchFail === 'missing' ? 'PGRST202' : 'XX000', message: 'TEST ONLY search settings failure' }); return true; }
    send(response, 200, sales.search?.[0]?.data ?? null); return true; }
  if (name === 'external_listings') {
    const held = sales.offers.filter((row) => !(row.visible && (['stopped', 'ended'].includes(row.state) || (row.state === 'on_sale' && row.link_state === 'ok'))));
    send(response, 200, { listings: sales.listings.map(({ id, data, link_state }) => ({ id, data, link_state })), held: held.map(({ slug, locale }) => ({ slug, locale })) }); return true;
  }
  if (name === 'site_public') { send(response, 200, { hosting_provider: sales.hosting }); return true; }
  return false;
}

export function handleSalesSession({ sales, shop, session, operator, path, body, send, response, audit }) {
  const name = path.replace('/rest/v1/rpc/', ''), args = body ? JSON.parse(body) : {}, no = (message) => { send(response, 400, { code: 'P0001', message }); return true; };
  if (name === 'member_admitted') { send(response, 200, sales.switches.new_members || sales.admitted.includes(session.user.id) || (shop.shopOrders ?? []).length > 0); return true; }
  if (['place_order', 'place_card_order'].includes(name) && !sales.switches.own_orders) return no('CN_ORDERS_CLOSED');
  if (!/^studio_(external_(offer|listing)|sale_controls|search|site)/.test(name)) return false;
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
  if (name === 'studio_sale_controls') { send(response, 200, sales.controls ?? []); return true; }
  if (name === 'studio_sale_controls_save') {
    const rows = sales.controls ?? [], data = args.p_restore === null ? args.p_data : rows.find((item) => item.id === args.p_restore)?.data;
    if ((rows[0]?.id ?? 0) !== args.p_revision) return no('CN_SALE_STALE');
    if (!data) return no('CN_SALE_INVALID');
    sales.controls = [{ id: (rows[0]?.id ?? 0) + 1, data, note: args.p_note, restored_from: args.p_restore, at: new Date().toISOString() }, ...rows];
    audit(session.user.id, 'sale_controls_saved', {}); send(response, 200, sales.controls[0].id); return true;
  }
  if (name.startsWith('studio_search')) { if (sales.searchFail) { send(response, sales.searchFail === 'missing' ? 404 : 500, { code: sales.searchFail === 'missing' ? 'PGRST202' : 'XX000', message: 'TEST ONLY search settings failure' }); return true; } }
  if (name === 'studio_search') { send(response, 200, { settings: sales.search ?? [], engines: sales.engines ?? [] }); return true; }
  if (name === 'studio_search_save') {
    const rows = sales.search ?? [], data = args.p_restore === null ? args.p_data : rows.find((item) => item.id === args.p_restore)?.data;
    if ((rows[0]?.id ?? 0) !== args.p_revision) return no('CN_SEARCH_STALE');
    if (!data) return no('CN_SEARCH_INVALID');
    sales.search = [{ id: (rows[0]?.id ?? 0) + 1, data, note: args.p_note, restored_from: args.p_restore, at: new Date().toISOString() }, ...rows];
    audit(session.user.id, 'search_settings_saved', {}); send(response, 200, sales.search[0].id); return true;
  }
  if (name === 'studio_search_engine_save') {
    const rows = sales.engines ?? [], old = rows.find((row) => row.engine === args.p_engine);
    if ((old?.revision ?? 0) !== args.p_revision) return no('CN_SEARCH_STALE');
    sales.engines = [...rows.filter((row) => row !== old), { engine: args.p_engine, state: args.p_state, checked_on: args.p_checked_on, note: args.p_note, revision: (old?.revision ?? 0) + 1, updated_at: new Date().toISOString() }];
    audit(session.user.id, 'search_engine_noted', {}); send(response, 200, sales.engines.at(-1).revision); return true;
  }
  if (name === 'studio_external_listings') { send(response, 200, sales.listings); return true; }
  if (name.startsWith('studio_external_listing_')) {
    const old = sales.listings.find((item) => item.id === args.p_id);
    if ((old?.revision ?? 0) !== args.p_revision) return no('CN_LISTING_STALE');
    if (name.endsWith('_reset')) sales.listings = sales.listings.filter((item) => item !== old);
    else if (name.endsWith('_checked')) Object.assign(old, { link_state: args.p_ok ? 'ok' : 'problem', link_note: args.p_note, checked_at: new Date().toISOString(), data: { ...old.data, options: old.data.options.map((option) => ({ ...option, checked: args.p_ok && args.p_keys.includes(option.key) })) } });
    else {
      const same = old?.data.url === args.p_data.url, seen = (option) => Boolean(same && old.data.options.some((item) => item.key === option.key && item.name === option.name && item.checked));
      const next = { id: args.p_id, data: { ...args.p_data, options: args.p_data.options.map((option) => ({ ...option, checked: seen(option) })) }, link_state: same ? old.link_state : 'unchecked', link_note: same ? old.link_note : null, checked_at: same ? old.checked_at : null, revision: (old?.revision ?? 0) + 1, updated_at: new Date().toISOString() };
      sales.listings = [...sales.listings.filter((item) => item !== old), next];
    }
    audit(session.user.id, name.slice('studio_'.length).replace(/save$/, 'saved'), { id: args.p_id });
    send(response, 200, true); return true;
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
