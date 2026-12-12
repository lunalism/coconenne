// TEST ONLY. Bank-transfer checkout, payment accounts and Studio product registration for the local
// Supabase stand-in (tests/support/mock-supabase.mjs). It mirrors the SQL contract of
// supabase/migrations/20261217000000_bank_transfer_checkout.sql; the PGlite and PostgreSQL tests are
// the authority for the SQL itself. Every account, product and person here is synthetic.
import { createHash, randomUUID } from 'node:crypto';
import { cleanSellerText, sellerFieldError, sellerKeys } from '../../lib/commerce/seller.ts';

export const purchaseDoc = { id: 'mock-purchase-v1', kind: 'purchase', title: 'TEST ONLY purchase notice', body: 'Synthetic purchase notice for tests; not legal text.', body_sha256: 'y' };

const startingCategories = () => [
  { id: '3d3d3d3d-0000-4000-8000-00000000d001', code: 'handwriting', name: '손글씨 교재', kind: 'workbook', status: 'active', sort_order: 1, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
  { id: '3d3d3d3d-0000-4000-8000-00000000d002', code: 'diary', name: '다이어리 PDF', kind: 'diary', status: 'active', sort_order: 2, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
  { id: '3d3d3d3d-0000-4000-8000-00000000d003', code: 'font', name: '폰트', kind: 'font', status: 'active', sort_order: 3, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
];
const noDiary = { duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null, colour: null, issue_year: null, issue_month: null };

export const freshShop = () => ({
  purchaseConsent: false,
  categories: startingCategories(),
  requests: new Map(), // request id -> { product id, operator }
  failCreate: [], // TEST ONLY: titles whose creation is refused (nothing created)
  loseCreate: [], // TEST ONLY: titles created but answered with an error once (lost response)
  accounts: [], // { id, bank_name, account_number, account_holder, status, sort_order, created_at, updated_at, archived_at }
  shopProducts: [], // { id, slug, title, description, cover_path, sort_order, price_krw, status, asset: { id, object_path, byte_length, sha256 } | null, verified }
  shopOrders: [], // order rows + payment snapshot
  objects: new Map(), // 'bucket/path' -> Buffer (uploads through signed upload URLs)
  uploadTokens: new Map(), // token -> 'bucket/path'
  verifications: [],
  // Operator Telegram notifications (migration 8): order id -> outbox row for kind 'transfer_reported'.
  notifications: {},
  notificationCalls: [], // claim/finish calls (TEST ONLY record; no secrets)
  // Seller details (migration 9): the one settings row, and a TEST ONLY failure switch
  // (null | 'public' (seller_info fails) | 'read' (studio read fails) | 'save' (save fails with a server error)).
  seller: { values: Object.fromEntries(sellerKeys.map((key) => [key, null])), revision: 0, updated_at: null },
  sellerFail: null,
});

/** Synthetic seed for the review scenario: two accounts and one orderable product using the synthetic PDF. */
export function seedShop(shop, { pdfSha, pdfBytes, accounts = 'two', product = true } = {}) {
  const now = new Date().toISOString();
  shop.accounts = accounts === 'none' ? [] : [
    { id: '0a0a0a0a-0000-4000-8000-00000000a001', bank_name: '테스트은행', account_number: '000-0000-0001', account_holder: '합성 예금주', status: 'active', sort_order: 1, created_at: now, updated_at: now, archived_at: null },
    { id: '0a0a0a0a-0000-4000-8000-00000000a002', bank_name: '예시뱅크', account_number: '0000-00-0000002', account_holder: '합성 상호', status: accounts === 'one' ? 'inactive' : 'active', sort_order: 2, created_at: now, updated_at: now, archived_at: null },
  ];
  shop.purchaseConsent = true;
  if (product) shop.shopProducts = [{
    id: '1b1b1b1b-0000-4000-8000-00000000b001', slug: 'bimoji-monthly-01', title: '365일 일본어 바른 글씨 습관 — 1월호', description: 'TEST ONLY description',
    cover_path: '/covers/bimoji-monthly-01.jpg', sort_order: 1, price_krw: 1500, status: 'published', category: 'handwriting', ...noDiary, issue_month: 1,
    asset: { id: '2c2c2c2c-0000-4000-8000-00000000c001', object_path: 'test/synthetic.pdf', byte_length: pdfBytes, sha256: pdfSha }, verified: true,
  }];
}

const blockers = (shop, product, downloadConsent) => {
  const list = [];
  if (product.status !== 'published') list.push('not_published');
  if (shop.categories.find((c) => c.code === product.category)?.kind === 'font') list.push('not_sellable');
  if (!product.price_krw) list.push('no_price');
  if (!product.description) list.push('no_description');
  if (!product.cover_path) list.push('no_cover');
  if (!product.asset) list.push('no_file'); else if (!product.verified) list.push('file_unverified');
  if (!shop.purchaseConsent) list.push('no_purchase_notice');
  if (!downloadConsent) list.push('no_download_notice');
  return list;
};
const active = (shop) => shop.accounts.filter((a) => a.status === 'active').sort((a, b) => a.sort_order - b.sort_order);
const err = (send, response, code) => send(response, 400, { code: 'P0001', message: code });

/** catalog_sale for anon and authenticated: legacy control rows plus shop products. */
export function catalogSale(shop, legacyRows, downloadConsent) {
  const accounts = active(shop).length > 0;
  const legacy = legacyRows.map((row) => {
    const orderable = !!row.orderable && accounts;
    return { slug: row.slug, title: row.title ?? row.slug, description: row.description ?? null, cover_path: row.cover_path ?? null, sort_order: row.sort_order ?? 1000,
      price_krw: row.price_krw, orderable, reason: orderable ? null : row.orderable ? 'no_payment_account' : row.reason ?? 'no_purchase_notice',
      category: 'handwriting', category_name: '손글씨 교재', ...noDiary };
  });
  const own = shop.shopProducts.filter((p) => p.status === 'published').map((p) => {
    const list = blockers(shop, p, downloadConsent);
    const category = shop.categories.find((c) => c.code === p.category);
    return { slug: p.slug, title: p.title, description: p.description, cover_path: p.cover_path, sort_order: p.sort_order, price_krw: p.price_krw,
      orderable: list.length === 0 && accounts, reason: list[0] ?? (accounts ? null : 'no_payment_account'),
      category: p.category, category_name: category?.name ?? p.category, ...Object.fromEntries(Object.keys(noDiary).map((key) => [key, p[key] ?? null])) };
  });
  return [...legacy, ...own].sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug));
}

const filterRows = (rows, url) => {
  let out = rows;
  for (const [key, value] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
    if (value.startsWith('eq.')) out = out.filter((row) => String(row[key]) === value.slice(3));
    else if (value.startsWith('in.(')) { const set = new Set(value.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, ''))); out = out.filter((row) => set.has(String(row[key]))); }
  }
  return out;
};

/**
 * Routes that need no session (storage uploads, public covers, anon RPCs, secret-key writes). Returns true if handled.
 */
export function handlePublic(ctx) {
  const { shop, path, request, url, body, raw, send, response, legacyProducts, downloadConsent } = ctx;
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-upsert, authorization' };
  // Operator notification claim and outcome: secret key only, like the service_role-only SQL functions.
  if (path === '/rest/v1/rpc/operator_notification_claim' || path === '/rest/v1/rpc/operator_notification_finish') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') { send(response, 401, { code: '42501', message: 'permission denied' }); return true; }
    const a = JSON.parse(body || '{}');
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    const n = shop.notifications[a.p_order];
    shop.notificationCalls.push({ name: path.slice('/rest/v1/rpc/'.length), args: a });
    if (path.endsWith('_claim')) {
      // Single-threaded mock: the check and the update cannot interleave, like the SQL row lock.
      if (!order || !n || n.state !== 'queued') { send(response, 200, []); return true; }
      if (order.status !== 'awaiting_payment') { Object.assign(n, { state: 'failed', last_error: 'order_not_awaiting', lease_until: null }); send(response, 200, []); return true; }
      Object.assign(n, { state: 'attempted', attempts: n.attempts + 1, lease_until: new Date(Date.now() + 45_000).toISOString(), last_attempt_at: new Date().toISOString(), last_error: null });
      send(response, 200, [{ attempt: n.attempts, order_number: order.order_number, title: order.title_snapshot, amount_krw: order.payment.amount_krw }]);
      return true;
    }
    if (!['accepted', 'failed'].includes(a.p_outcome)) { send(response, 400, { code: 'P0001', message: 'CN_INVALID_STATUS' }); return true; }
    const ok = !!n && n.state === 'attempted' && n.attempts === a.p_attempt;
    if (ok) Object.assign(n, a.p_outcome === 'accepted' ? { state: 'provider_accepted', accepted_at: new Date().toISOString(), last_error: null, lease_until: null }
      : { state: 'failed', last_error: /^[a-z0-9_]{1,40}$/.test(a.p_error ?? '') ? a.p_error : 'unknown', lease_until: null });
    send(response, 200, ok);
    return true;
  }
  const sign = /^\/storage\/v1\/object\/upload\/sign\/(product-covers|paid-workbooks)\/(.+)$/.exec(path);
  if (sign && request.method === 'POST') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') { send(response, 403, { message: 'secret key required' }); return true; }
    const token = randomUUID();
    shop.uploadTokens.set(token, `${sign[1]}/${sign[2]}`);
    send(response, 200, { url: `/object/upload/sign/${sign[1]}/${sign[2]}?token=${token}` });
    return true;
  }
  if (sign && request.method === 'OPTIONS') { response.writeHead(204, cors); response.end(); return true; }
  if (sign && request.method === 'PUT') {
    const key = shop.uploadTokens.get(url.searchParams.get('token'));
    if (key !== `${sign[1]}/${sign[2]}`) { send(response, 400, { message: 'invalid signature' }, cors); return true; }
    shop.uploadTokens.delete(url.searchParams.get('token')); // single use
    shop.objects.set(key, raw);
    send(response, 200, { Key: key }, cors);
    return true;
  }
  const cover = /^\/storage\/v1\/object\/public\/product-covers\/(.+)$/.exec(path);
  if (cover && request.method === 'GET') {
    const bytes = shop.objects.get(`product-covers/${cover[1]}`);
    if (!bytes) { send(response, 404, { message: 'not found' }); return true; }
    response.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': bytes.length });
    response.end(bytes);
    return true;
  }
  if (path === '/rest/v1/product_categories' && request.method === 'GET') {
    const list = filterRows(shop.categories, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  // Seller display fields for everyone (SQL: public.seller_info(), anon + authenticated); internal metadata never included.
  if (path === '/rest/v1/rpc/seller_info') {
    if (shop.sellerFail === 'public') { send(response, 404, { code: 'PGRST202', message: 'Could not find the function public.seller_info' }); return true; }
    send(response, 200, [{ ...shop.seller.values }]);
    return true;
  }
  if (path === '/rest/v1/rpc/catalog_sale') { send(response, 200, catalogSale(shop, legacyProducts, downloadConsent)); return true; }
  if (path === '/rest/v1/rpc/checkout_payment_accounts') { send(response, 200, active(shop).map(({ id, bank_name }) => ({ id, bank_name }))); return true; }
  if (path === '/rest/v1/asset_verifications' && request.method === 'POST' && request.headers.authorization === 'Bearer sb_secret_mock') {
    const row = JSON.parse(body || '{}');
    shop.verifications.push(row);
    const product = shop.shopProducts.find((p) => p.asset?.id === row.asset_version_id);
    if (product) product.verified = !!row.ok;
    send(response, 201, null);
    return true;
  }
  return false;
}

/** Bytes of a private paid object for a signed download (test/synthetic.pdf is served by the caller). */
export const storedObject = (shop, bucket, path) => shop.objects.get(`${bucket}/${path}`);

/** Session routes. Returns true if handled; only handled RPCs are recorded (the caller records the rest). */
export function handleSession(ctx) {
  const name = ctx.path.startsWith('/rest/v1/rpc/') ? ctx.path.slice('/rest/v1/rpc/'.length) : null;
  const handled = route(ctx);
  if (handled && name) ctx.record(name, JSON.parse(ctx.body || '{}'));
  return handled;
}

function route(ctx) {
  const { shop, path, request, url, body, send, response, session, operator, downloadConsent } = ctx;
  const user = session.user.id;
  const args = () => JSON.parse(body || '{}');
  const now = () => new Date().toISOString();
  const products = () => (operator ? shop.shopProducts : shop.shopProducts.filter((p) => p.status === 'published'));
  const accountsOut = () => shop.accounts.map((a) => ({ ...a, order_count: shop.shopOrders.filter((o) => o.payment.account_id === a.id).length }))
    .sort((a, b) => (a.status === 'archived') - (b.status === 'archived') || a.sort_order - b.sort_order);
  const audit = (kind, detail) => ctx.audit(user, kind, detail);

  if (path === '/rest/v1/order_payments' && request.method === 'GET') {
    const rows = shop.shopOrders.filter((o) => operator || o.user_id === user).map((o) => o.payment);
    const list = filterRows(rows, url);
    const single = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    send(response, 200, single ? list[0] ?? null : list);
    return true;
  }
  if (path === '/rest/v1/orders' && request.method === 'GET' && shop.shopOrders.length) {
    const rows = filterRows(shop.shopOrders.filter((o) => operator || o.user_id === user), url)
      .map(({ payment, ...o }) => ({ ...o, download_attempts: [], consent_records: [{ kind: 'purchase', document_id: purchaseDoc.id, recorded_at: o.created_at }],
        order_payments: { bank_name: payment.bank_name, depositor_name: payment.depositor_name },
        notification_outbox: shop.notifications[o.id] ? [{ kind: 'transfer_reported', state: shop.notifications[o.id].state }] : [] }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const single = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    send(response, 200, single ? rows[0] ?? null : rows, { 'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' });
    return true;
  }
  if (path === '/rest/v1/notification_outbox' && request.method === 'GET') {
    // RLS: operators only; customers read nothing.
    const rows = operator ? Object.entries(shop.notifications).map(([order_id, n]) => ({ order_id, kind: 'transfer_reported', ...n })) : [];
    const list = filterRows(rows, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  if (path === '/rest/v1/products' && request.method === 'GET' && operator) {
    const embed = (p) => ({ ...noDiary, ...p, product_categories: { code: p.category ?? 'handwriting' } });
    send(response, 200, filterRows([...ctx.legacyProducts, ...shop.shopProducts.map(({ asset, verified, ...p }) => p)].map(embed), url));
    return true;
  }
  if (path === '/rest/v1/asset_versions' && request.method === 'GET' && operator) {
    const rows = shop.shopProducts.filter((p) => p.asset).map((p) => p.asset);
    const list = filterRows(rows, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  if (!path.startsWith('/rest/v1/rpc/')) return false;
  const name = path.slice('/rest/v1/rpc/'.length);
  const a = args();

  if (name === 'place_order') {
    const product = products().find((p) => p.slug === a.p_slug && p.status === 'published');
    if (!product || blockers(shop, product, downloadConsent).filter((b) => b !== 'no_purchase_notice').length) return err(send, response, 'CN_PRODUCT_UNAVAILABLE'), true;
    if (a.p_expected_price !== product.price_krw) return err(send, response, 'CN_PRICE_CHANGED'), true;
    if (a.p_consent_document !== purchaseDoc.id || !shop.purchaseConsent) return err(send, response, 'CN_CONSENT_INVALID'), true;
    const open = shop.shopOrders.find((o) => o.user_id === user && o.product_id === product.id && o.status !== 'cancelled');
    if (open) return send(response, 200, open.id), true;
    const depositor = String(a.p_depositor ?? '').trim();
    if (!depositor || depositor.length > 40) return err(send, response, 'CN_DEPOSITOR_REQUIRED'), true;
    const account = shop.accounts.find((x) => x.id === a.p_account);
    if (!account || account.status !== 'active') return err(send, response, active(shop).length ? 'CN_ACCOUNT_UNAVAILABLE' : 'CN_NO_PAYMENT_ACCOUNT'), true;
    const id = randomUUID();
    const created = now();
    shop.shopOrders.push({
      id, order_number: `CN-261211-${id.slice(0, 8).toUpperCase()}`, user_id: user, product_id: product.id, title_snapshot: product.title, price_krw: product.price_krw,
      status: 'awaiting_payment', refund_reason: null, created_at: created, paid_at: null, first_receipt_at: null, refund_requested_at: null, transfer_reported_at: null,
      payment: { order_id: id, account_id: account.id, bank_name: account.bank_name, account_number: account.account_number, account_holder: account.account_holder,
        amount_krw: product.price_krw, depositor_name: depositor, created_at: created },
    });
    audit('order_created', { purchase_consent: purchaseDoc.id, account: account.id });
    return send(response, 200, id), true;
  }
  if (name === 'report_transfer') {
    const order = shop.shopOrders.find((o) => o.id === a.p_order && o.user_id === user);
    if (!order) return err(send, response, 'CN_ORDER_NOT_FOUND'), true;
    if (order.status !== 'awaiting_payment') return err(send, response, 'CN_NOT_AWAITING_PAYMENT'), true;
    if (!order.transfer_reported_at) {
      order.transfer_reported_at = now();
      audit('transfer_reported', {});
      shop.notifications[order.id] ??= { state: 'queued', attempts: 0, last_error: null, lease_until: null, last_attempt_at: null, accepted_at: null };
    }
    return send(response, 200, order.transfer_reported_at), true;
  }
  if (name === 'studio_notification_requeue') {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!order) return err(send, response, 'CN_ORDER_NOT_FOUND'), true;
    const n = shop.notifications[order.id];
    if (!n) return err(send, response, 'CN_NOTIFICATION_NOT_FOUND'), true;
    if (order.status !== 'awaiting_payment') return err(send, response, 'CN_NOT_AWAITING_PAYMENT'), true;
    if (n.state === 'queued') return send(response, 200, 'queued'), true;
    if (n.state === 'provider_accepted') return err(send, response, 'CN_NOTIFICATION_SENT'), true;
    if (n.state === 'attempted' && Date.parse(n.lease_until) > Date.now()) return err(send, response, 'CN_NOTIFICATION_BUSY'), true;
    audit('operator_notification_requeued', { from: n.state, attempts: n.attempts });
    Object.assign(n, { state: 'queued', lease_until: null });
    return send(response, 200, 'queued'), true;
  }
  if (name === 'request_refund') {
    const order = shop.shopOrders.find((o) => o.id === a.p_order && o.user_id === user);
    if (!order) return false;
    if (order.status === 'awaiting_payment') { order.status = 'cancelled'; return send(response, 200, 'cancelled'), true; }
    order.status = 'refund_requested'; order.refund_reason = a.p_reason;
    return send(response, 200, 'refund_requested'), true;
  }
  if (name === 'confirm_payment' && shop.shopOrders.some((o) => o.id === a.p_order)) {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!String(a.p_evidence_ref ?? '').trim()) return err(send, response, 'CN_EVIDENCE_REQUIRED'), true;
    if (order.status === 'paid') return send(response, 200, 'already_confirmed'), true;
    if (order.status !== 'awaiting_payment') return err(send, response, 'CN_NOT_AWAITING_PAYMENT'), true;
    if (a.p_amount_krw !== order.price_krw) return err(send, response, 'CN_AMOUNT_MISMATCH'), true;
    order.status = 'paid'; order.paid_at = now();
    audit('payment_confirmed', { amount_krw: a.p_amount_krw });
    return send(response, 200, 'confirmed'), true;
  }

  if (name === 'set_product_status' && shop.shopProducts.some((p) => p.slug === a.p_slug)) {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const product = shop.shopProducts.find((p) => p.slug === a.p_slug);
    if (a.p_status === 'published') {
      const list = blockers(shop, { ...product, status: 'published' }, downloadConsent);
      if (list.includes('not_sellable')) return err(send, response, 'CN_CATEGORY_NOT_SELLABLE'), true;
      if (list.some((b) => ['no_price', 'no_file', 'no_description', 'no_cover'].includes(b))) return err(send, response, 'CN_PRODUCT_INCOMPLETE'), true;
      if (list.includes('file_unverified')) return err(send, response, 'CN_ASSET_UNVERIFIED'), true;
      if (list.length) return err(send, response, 'CN_NOTICE_REQUIRED'), true;
    }
    product.status = a.p_status;
    return send(response, 200, null), true;
  }
  const studio = ['studio_set_product_price', 'studio_payment_accounts', 'studio_payment_account_save', 'studio_payment_account_set_status',
    'studio_payment_account_move', 'studio_payment_account_delete', 'studio_create_product', 'studio_update_product', 'studio_set_product_cover', 'studio_register_asset',
    'studio_categories', 'studio_category_save', 'studio_category_set_status', 'studio_category_delete', 'studio_seller_settings', 'studio_seller_settings_save'];
  if (!studio.includes(name)) return false;
  if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
  const productBySlug = shop.shopProducts.find((p) => p.slug === a.p_slug);
  const account = shop.accounts.find((x) => x.id === a.p_id);
  switch (name) {
    // Seller details: mirrors public.studio_seller_settings / _save (canonical values only, stale revision refused,
    // audit with field names only). The PGlite tests own the SQL.
    case 'studio_seller_settings':
      if (shop.sellerFail === 'read') return send(response, 500, { code: 'XX000', message: 'TEST ONLY read failure' }), true;
      return send(response, 200, { values: { ...shop.seller.values }, revision: shop.seller.revision, updated_at: shop.seller.updated_at }), true;
    case 'studio_seller_settings_save': {
      if (shop.sellerFail === 'save') return send(response, 500, { code: 'XX000', message: 'TEST ONLY save failure' }), true;
      const values = a.p_values;
      if (!values || typeof values !== 'object' || Array.isArray(values) || Object.keys(values).sort().join() !== [...sellerKeys].sort().join()
        || Object.values(values).some((v) => v !== null && typeof v !== 'string')) return err(send, response, 'CN_SELLER_FIELDS'), true;
      if (sellerKeys.some((key) => values[key] !== null && (values[key] !== cleanSellerText(values[key]) || sellerFieldError(key, values[key])))) return err(send, response, 'CN_SELLER_INVALID'), true;
      if (a.p_revision !== shop.seller.revision) return err(send, response, 'CN_SELLER_STALE'), true;
      const changed = sellerKeys.filter((key) => shop.seller.values[key] !== values[key]);
      if (changed.length === 0) return send(response, 200, { revision: shop.seller.revision, changed: [] }), true;
      shop.seller = { values: { ...values }, revision: shop.seller.revision + 1, updated_at: now() };
      audit('seller_settings_updated', { fields: changed, revision: shop.seller.revision });
      return send(response, 200, { revision: shop.seller.revision, changed }), true;
    }
    case 'studio_payment_accounts': return send(response, 200, accountsOut()), true;
    case 'studio_payment_account_save': {
      const bank = String(a.p_bank ?? '').trim(); const number = String(a.p_number ?? '').replace(/\s+/g, ''); const holder = String(a.p_holder ?? '').trim();
      if (!bank || bank.length > 40 || !holder || holder.length > 60 || !/^[0-9]+(-[0-9]+)*$/.test(number) || number.length < 6 || number.length > 40) return err(send, response, 'CN_ACCOUNT_INVALID'), true;
      if (a.p_id === null) {
        const id = randomUUID();
        shop.accounts.push({ id, bank_name: bank, account_number: number, account_holder: holder, status: 'inactive', sort_order: Math.max(0, ...shop.accounts.map((x) => x.sort_order)) + 1, created_at: now(), updated_at: now(), archived_at: null });
        audit('payment_account_created', { account: id });
        return send(response, 200, id), true;
      }
      if (!account) return err(send, response, 'CN_ACCOUNT_NOT_FOUND'), true;
      if (account.status === 'archived') return err(send, response, 'CN_ACCOUNT_ARCHIVED'), true;
      Object.assign(account, { bank_name: bank, account_number: number, account_holder: holder, updated_at: now() });
      audit('payment_account_updated', { account: account.id });
      return send(response, 200, account.id), true;
    }
    case 'studio_payment_account_set_status': {
      if (!account) return err(send, response, 'CN_ACCOUNT_NOT_FOUND'), true;
      if (account.status === 'archived') return err(send, response, 'CN_ACCOUNT_ARCHIVED'), true;
      if (account.status !== a.p_status) { audit('payment_account_status', { account: account.id, from: account.status, to: a.p_status });
        Object.assign(account, { status: a.p_status, archived_at: a.p_status === 'archived' ? now() : null, updated_at: now() }); }
      return send(response, 200, null), true;
    }
    case 'studio_payment_account_move': {
      const live = shop.accounts.filter((x) => x.status !== 'archived').sort((x, y) => x.sort_order - y.sort_order);
      const i = live.findIndex((x) => x.id === a.p_id);
      if (i < 0) return err(send, response, 'CN_ACCOUNT_NOT_FOUND'), true;
      const j = i + a.p_offset;
      if (j >= 0 && j < live.length) { [live[i], live[j]] = [live[j], live[i]]; live.forEach((x, n) => { x.sort_order = n + 1; }); audit('payment_account_reordered', { account: a.p_id, offset: a.p_offset }); }
      return send(response, 200, null), true;
    }
    case 'studio_payment_account_delete': {
      if (!account) return err(send, response, 'CN_ACCOUNT_NOT_FOUND'), true;
      if (account.status === 'active') return err(send, response, 'CN_ACCOUNT_ACTIVE'), true;
      if (shop.shopOrders.some((o) => o.payment.account_id === account.id)) return err(send, response, 'CN_ACCOUNT_REFERENCED'), true;
      shop.accounts = shop.accounts.filter((x) => x.id !== account.id);
      audit('payment_account_deleted', { account: account.id });
      return send(response, 200, null), true;
    }
    case 'studio_set_product_price': {
      if (!productBySlug) return err(send, response, 'CN_PRODUCT_NOT_FOUND'), true;
      if (!Number.isInteger(a.p_price_krw) || a.p_price_krw < 1 || a.p_price_krw > 10_000_000) return err(send, response, 'CN_PRICE_INVALID'), true;
      productBySlug.price_krw = a.p_price_krw;
      return send(response, 200, null), true;
    }
    case 'studio_create_product': {
      const earlier = shop.requests.get(a.p_request);
      if (earlier) {
        if (earlier.operator !== user) return err(send, response, 'CN_REQUEST_CONFLICT'), true;
        return send(response, 200, { id: earlier.id, slug: shop.shopProducts.find((p) => p.id === earlier.id).slug, replayed: true }), true;
      }
      const title = String(a.p_title ?? '').trim();
      if (!title) return err(send, response, 'CN_PRODUCT_FIELDS'), true;
      const category = shop.categories.find((c) => c.code === a.p_category);
      if (!category) return err(send, response, 'CN_CATEGORY_NOT_FOUND'), true;
      if (category.status !== 'active') return err(send, response, 'CN_CATEGORY_ARCHIVED'), true;
      const details = productDetails(category.kind, a.p_details);
      if (typeof details === 'string') return err(send, response, details), true;
      if (shop.failCreate.includes(title)) return err(send, response, 'CN_UNKNOWN'), true; // TEST ONLY: refused, nothing allocated
      const n = category.next_number++;
      const slug = `${category.code}-${n < 1_000_000 ? String(n).padStart(6, '0') : n}`;
      const id = randomUUID();
      shop.shopProducts.push({ id, slug, title, description: a.p_description ? String(a.p_description).trim() : null, cover_path: null,
        sort_order: a.p_sort_order ?? 1000, price_krw: a.p_price_krw ?? null, status: 'draft', asset: null, verified: false, category: category.code,
        ...details });
      shop.requests.set(a.p_request, { id, operator: user });
      audit('product_created', { slug, category: category.code, price_krw: a.p_price_krw ?? null });
      if (shop.loseCreate.includes(title)) { shop.loseCreate = shop.loseCreate.filter((t) => t !== title); return send(response, 500, { message: 'lost response (TEST ONLY)' }), true; }
      return send(response, 200, { id, slug, replayed: false }), true;
    }
    case 'studio_update_product': {
      if (!productBySlug) return err(send, response, 'CN_PRODUCT_NOT_FOUND'), true;
      const category = shop.categories.find((c) => c.code === a.p_category);
      if (!category) return err(send, response, 'CN_CATEGORY_NOT_FOUND'), true;
      if (category.code !== productBySlug.category && category.status !== 'active') return err(send, response, 'CN_CATEGORY_ARCHIVED'), true;
      const details = productDetails(category.kind, a.p_details);
      if (typeof details === 'string') return err(send, response, details), true;
      if (productBySlug.status === 'published' && category.kind === 'font') return err(send, response, 'CN_CATEGORY_NOT_SELLABLE'), true;
      Object.assign(productBySlug, { title: String(a.p_title).trim(), description: a.p_description, sort_order: a.p_sort_order, category: category.code,
        ...details });
      audit('product_updated', { slug: productBySlug.slug });
      return send(response, 200, null), true;
    }
    case 'studio_categories': return send(response, 200, shop.categories.map((c) => ({ ...c, product_count: shop.shopProducts.filter((p) => p.category === c.code).length
      + (c.code === 'handwriting' ? ctx.legacyProducts.length : 0) }))
      .sort((x, y) => x.status.localeCompare(y.status) || x.sort_order - y.sort_order)), true;
    case 'studio_category_save': {
      const code = String(a.p_code ?? '').trim().toLowerCase(); const label = String(a.p_name ?? '').trim();
      if (!/^[a-z][a-z0-9]{1,19}$/.test(code) || !label || label.length > 40 || !['workbook', 'diary', 'font'].includes(a.p_kind)) return err(send, response, 'CN_CATEGORY_INVALID'), true;
      if (a.p_id === null) {
        if (shop.categories.some((c) => c.code === code)) return err(send, response, 'CN_CATEGORY_TAKEN'), true;
        const id = randomUUID();
        shop.categories.push({ id, code, name: label, kind: a.p_kind, status: 'active', sort_order: shop.categories.length + 1, next_number: 1, created_at: now(), archived_at: null });
        audit('product_category_created', { category: id, code });
        return send(response, 200, id), true;
      }
      const category = shop.categories.find((c) => c.id === a.p_id);
      if (!category) return err(send, response, 'CN_CATEGORY_NOT_FOUND'), true;
      if (code !== category.code && shop.categories.some((c) => c.code === code)) return err(send, response, 'CN_CATEGORY_TAKEN'), true;
      const used = ['handwriting', 'diary', 'font'].includes(category.code) || category.next_number > 1 || shop.shopProducts.some((p) => p.category === category.code);
      if ((code !== category.code || a.p_kind !== category.kind) && used) return err(send, response, 'CN_CATEGORY_LOCKED'), true;
      Object.assign(category, { code, name: label, kind: a.p_kind });
      audit('product_category_updated', { category: category.id });
      return send(response, 200, category.id), true;
    }
    case 'studio_category_set_status': {
      const category = shop.categories.find((c) => c.id === a.p_id);
      if (!category) return err(send, response, 'CN_CATEGORY_NOT_FOUND'), true;
      if (category.status !== a.p_status) { Object.assign(category, { status: a.p_status, archived_at: a.p_status === 'archived' ? now() : null });
        audit('product_category_status', { category: category.id, to: a.p_status }); }
      return send(response, 200, null), true;
    }
    case 'studio_category_delete': {
      const category = shop.categories.find((c) => c.id === a.p_id);
      if (!category) return err(send, response, 'CN_CATEGORY_NOT_FOUND'), true;
      if (['handwriting', 'diary', 'font'].includes(category.code) || category.next_number > 1 || shop.shopProducts.some((p) => p.category === category.code)) return err(send, response, 'CN_CATEGORY_REFERENCED'), true;
      shop.categories = shop.categories.filter((c) => c.id !== category.id);
      audit('product_category_deleted', { category: category.id });
      return send(response, 200, null), true;
    }
    case 'studio_set_product_cover': {
      if (!productBySlug) return err(send, response, 'CN_PRODUCT_NOT_FOUND'), true;
      if (!String(a.p_path).startsWith(`products/${productBySlug.id}/`) || !shop.objects.has(`product-covers/${a.p_path}`)) return err(send, response, 'CN_COVER_INVALID'), true;
      productBySlug.cover_path = a.p_path;
      return send(response, 200, null), true;
    }
    case 'studio_register_asset': {
      if (!productBySlug) return err(send, response, 'CN_PRODUCT_NOT_FOUND'), true;
      if (!new RegExp(`^products/${productBySlug.id}/[A-Za-z0-9._-]+\\.pdf$`).test(a.p_path) || !/^[0-9a-f]{64}$/.test(a.p_sha256)) return err(send, response, 'CN_ASSET_INVALID'), true;
      const id = randomUUID();
      productBySlug.asset = { id, object_path: a.p_path, byte_length: a.p_bytes, sha256: a.p_sha256 };
      productBySlug.verified = false;
      return send(response, 200, id), true;
    }
    default: return false;
  }
}

/** Same rules as private.product_details (migration 7): one jsonb object, keys by category kind, ranges and duration agree.
 * Returns the nine columns, or an error code. */
function productDetails(kind, d) {
  if (d === null || d === undefined) d = {};
  if (typeof d !== 'object' || Array.isArray(d)) return 'CN_PRODUCT_FIELDS';
  const types = { duration_months: 'number', dated: 'boolean', year_from: 'number', month_from: 'number', year_to: 'number', month_to: 'number', colour: 'string', issue_year: 'number', issue_month: 'number' };
  for (const [key, value] of Object.entries(d)) {
    if (!(key in types)) return 'CN_PRODUCT_FIELDS';
    if (value !== null && (typeof value !== types[key] || (types[key] === 'number' && !(Number.isInteger(value) && value >= 0 && value <= 999999)))) return 'CN_PRODUCT_FIELDS';
  }
  const v = Object.fromEntries(Object.keys(types).map((key) => [key, d[key] ?? null]));
  v.colour = v.colour === null ? null : v.colour.trim().replace(/\s+/g, ' ') || null;
  const diaryAny = ['duration_months', 'dated', 'year_from', 'month_from', 'year_to', 'month_to', 'colour'].some((key) => v[key] !== null);
  const issueAny = v.issue_year !== null || v.issue_month !== null;
  if (kind !== 'diary' && diaryAny) return 'CN_DIARY_FIELDS';
  if (kind !== 'workbook' && issueAny) return 'CN_ISSUE_FIELDS';
  if (issueAny && (v.issue_month === null || v.issue_month < 1 || v.issue_month > 12 || (v.issue_year !== null && (v.issue_year < 2000 || v.issue_year > 2100)))) return 'CN_ISSUE_FIELDS';
  if (v.duration_months !== null && (v.duration_months < 1 || v.duration_months > 60)) return 'CN_DIARY_FIELDS';
  if (v.colour !== null && v.colour.length > 40) return 'CN_DIARY_FIELDS';
  if (v.year_from === null && (v.year_to !== null || v.month_from !== null || v.month_to !== null)) return 'CN_DIARY_FIELDS';
  if (v.year_from !== null && (v.dated !== true || v.year_from < 2000 || v.year_from > 2100)) return 'CN_DIARY_FIELDS';
  if (v.year_to !== null && (v.year_to < v.year_from || v.year_to > v.year_from + 10)) return 'CN_DIARY_FIELDS';
  if ((v.month_from === null) !== (v.month_to === null)) return 'CN_DIARY_FIELDS';
  if (v.month_from !== null) {
    if (v.year_to === null || v.month_from < 1 || v.month_from > 12 || v.month_to < 1 || v.month_to > 12) return 'CN_DIARY_FIELDS';
    if (v.year_to * 12 + v.month_to < v.year_from * 12 + v.month_from) return 'CN_DIARY_FIELDS';
    const span = (v.year_to - v.year_from) * 12 + v.month_to - v.month_from + 1;
    if (v.duration_months !== null && v.duration_months !== span) return 'CN_DIARY_FIELDS';
  } else if (v.year_from !== null && v.duration_months !== null) {
    const years = (v.year_to ?? v.year_from) - v.year_from + 1;
    if (v.duration_months > years * 12 || v.duration_months < Math.max(1, (years - 2) * 12 + 2)) return 'CN_DIARY_FIELDS';
  }
  return v;
}

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
