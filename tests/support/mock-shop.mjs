// TEST ONLY. Bank-transfer checkout, payment accounts and Studio product registration for the local
// Supabase stand-in (tests/support/mock-supabase.mjs). It mirrors the SQL contract of
// supabase/migrations/20261217000000_bank_transfer_checkout.sql; the PGlite and PostgreSQL tests are
// the authority for the SQL itself. Every account, product and person here is synthetic.
import { handleRefunds, requestRefund } from './mock-refunds.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { aiSupportFrom } from '../../lib/commerce/ai-support.ts';
import { cleanSellerText, sellerFieldError, sellerKeys } from '../../lib/commerce/seller.ts';
import { cleanNoticeBody, cleanNoticeTitle, noticeDraftErrors } from '../../lib/commerce/notices.ts';

export const purchaseDoc = { id: 'mock-purchase-v1', kind: 'purchase', title: 'TEST ONLY purchase notice', body: 'Synthetic purchase notice for tests; not legal text.', body_sha256: 'y' };

const startingCategories = () => [
  { id: '3d3d3d3d-0000-4000-8000-00000000d001', code: 'handwriting', name: '손글씨 교재', kind: 'workbook', status: 'active', sort_order: 1, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
  { id: '3d3d3d3d-0000-4000-8000-00000000d002', code: 'diary', name: '다이어리 PDF', kind: 'diary', status: 'active', sort_order: 2, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
  { id: '3d3d3d3d-0000-4000-8000-00000000d003', code: 'font', name: '폰트', kind: 'font', status: 'active', sort_order: 3, next_number: 1, created_at: new Date().toISOString(), archived_at: null },
];
const noDiary = { duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null, colour: null, issue_year: null, issue_month: null, series: null,
  target_language: null, explanation_language: null };
// Migration 14 vocabulary (public catalog data).
const languages = [['ja', '일본어', 1], ['en', '영어', 2], ['fr', '프랑스어', 3], ['de', '독일어', 4], ['es', '스페인어', 5], ['ko', '한국어', 6]].map(([code, name, sort_order]) => ({ code, name, sort_order }));

export const freshShop = () => ({
  purchaseConsent: false,
  categories: startingCategories(),
  requests: new Map(), // request id -> { product id, operator }
  failCreate: [], // TEST ONLY: titles whose creation is refused (nothing created)
  loseCreate: [], // TEST ONLY: titles created but answered with an error once (lost response)
  loseStatus: false, // TEST ONLY: the next bulk status change is applied but answered with an error once (lost response)
  loseSeries: false, // TEST ONLY: the next series price change is applied but answered with an error once (lost response)
  batches: new Map(), // bulk-registration batches (migration 13): id -> { id, label, created_by, created_at, updated_at, state, holder, lease_until, items }
  failVerify: 0,
  faults: [], // TEST ONLY: [{ name: rpc name, mode: 'error' | 'lose', code? }], each used once ('lose' applies the call, then answers 500)
  losePut: 0, // TEST ONLY: store the next N uploads but drop the connection before answering
  losePutUnanswered: false, // TEST ONLY: losePut ends the connection before any answer instead of in the middle of one
  putDelayMs: 0, // TEST ONLY: delay before a storage upload is answered (to observe progress)
  failPut: 0, // TEST ONLY: storage uploads to refuse (HTTP 500) before accepting again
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
  // Notices (migration 10): versions created in Studio (TEST ONLY text), whether the built-in mock purchase notice
  // was retired by a Studio activation, and a failure switch (null | 'read' | 'save' | 'activate').
  notices: [],
  builtinPurchaseRetired: false,
  noticeFail: null,
  // Payment deadline (migration 11): operator payment decisions (public.payment_reviews) and the last scheduler run.
  reviews: [],
  expiryRun: null,
  // Refund management (migration 16): refund_requests rows (with settlement and internal notes), TEST ONLY.
  refunds: [],
  refundSeed: null,
});

// Migration 11 (DEC-061), mirrored: one rule, applied by the scheduler stand-in (/__control runExpiry) and inline.
const DAY_MS = 24 * 3600 * 1000;
const isExpired = (o, at = Date.now()) => o.status === 'awaiting_payment' && !o.transfer_reported_at && Date.parse(o.payment_due_at) <= at;
function expireOrder(o, audit) {
  if (!isExpired(o)) return false;
  Object.assign(o, { status: 'cancelled', cancel_reason: 'payment_expired', cancelled_at: new Date().toISOString() });
  audit(o.id, 'order_expired', { due: o.payment_due_at });
  return true;
}
/** What pg_cron runs every minute (private.expire_unpaid_orders): no session, no page visit. */
export function runExpiry(shop, audit) {
  let n = 0;
  for (const o of shop.shopOrders) if (expireOrder(o, audit)) n += 1;
  shop.expiryRun = { last_run_at: new Date().toISOString(), last_cancelled: n };
  return n;
}

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const builtinPurchase = (shop) => ({ ...purchaseDoc, body_sha256: sha(purchaseDoc.body), status: shop.builtinPurchaseRetired ? 'retired' : 'active',
  approval_note: 'TEST ONLY fixture', created_at: '2026-01-01T00:00:00.000Z', activated_at: '2026-01-01T00:00:00.000Z',
  retired_at: shop.builtinPurchaseRetired ? shop.builtinPurchaseRetired : null });
/** Every notice version this mock knows (built-in purchase notice while purchase consent is on, plus Studio versions). */
export const noticeDocs = (shop) => [...(shop.purchaseConsent ? [builtinPurchase(shop)] : []), ...shop.notices];
export const activePurchaseDoc = (shop) => noticeDocs(shop).find((d) => d.kind === 'purchase' && d.status === 'active') ?? null;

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
  if (!activePurchaseDoc(shop)) list.push('no_purchase_notice'); // any active purchase version, as catalog_sale in SQL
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
    if (shop.failPut > 0) { shop.failPut -= 1; send(response, 500, { message: 'TEST ONLY storage failure' }, cors); return true; }
    // TEST ONLY losePut: the object is stored but its answer never arrives complete (connection dropped mid-answer). Decided
    // when the request arrives, so a later change of the flag never affects an upload already waiting.
    const lose = shop.losePut > 0 ? (shop.losePut -= 1, true) : false;
    const store = () => {
      shop.objects.set(key, raw);
      // The answer starts and is cut off, so the browser cannot resend the request by itself (it would for a
      // connection reset before any answer) and sees a network error.
      if (lose && shop.losePutUnanswered) { response.socket?.destroy(); return; }
      if (lose) { response.writeHead(200, { ...cors, 'content-type': 'application/json', 'content-length': '100' }); response.write('{'); setTimeout(() => response.socket?.destroy(), 20); return; }
      send(response, 200, { Key: key }, cors);
    };
    if (shop.putDelayMs > 0) setTimeout(store, shop.putDelayMs); else store();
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
  if (path === '/rest/v1/product_languages' && request.method === 'GET') {
    send(response, 200, filterRows(languages, url));
    return true;
  }
  if (path === '/rest/v1/product_categories' && request.method === 'GET') {
    const list = filterRows(shop.categories, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  // Seller display fields for everyone (SQL: public.seller_info(), anon + authenticated); internal metadata never included.
  // After migration 22 the same values come with the empty ones to announce. Only for a test that asks for it; otherwise this is a database before it.
  if (path === '/rest/v1/rpc/seller_public' && shop.sellerPending && !shop.sellerFail) { send(response, 200, { values: shop.seller.values, pending: shop.sellerPending }); return true; }
  if (path === '/rest/v1/rpc/seller_public') { send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' }); return true; }
  // The telephone assistant (migration 32), only for a test that asks for it: [] or rows, newest first.
  if (path === '/rest/v1/rpc/ai_support') {
    if (!shop.ai) { send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' }); return true; }
    const { visible, ...rest } = shop.ai[0]?.data ?? {};
    send(response, 200, visible ? rest : null); return true;
  }
  if (path === '/rest/v1/rpc/seller_info') {
    if (shop.sellerFail === 'public') { send(response, 404, { code: 'PGRST202', message: 'Could not find the function public.seller_info' }); return true; }
    send(response, 200, [{ ...shop.seller.values }]);
    return true;
  }
  if (path === '/rest/v1/rpc/catalog_sale') { send(response, 200, catalogSale(shop, legacyProducts, downloadConsent)); return true; }
  if (path === '/rest/v1/rpc/checkout_payment_accounts') { send(response, 200, active(shop).map(({ id, bank_name }) => ({ id, bank_name }))); return true; }
  if (path === '/rest/v1/asset_verifications' && request.method === 'POST' && request.headers.authorization === 'Bearer sb_secret_mock') {
    // TEST ONLY: the verification record cannot be written (counted down once per call).
    if (shop.failVerify > 0) { shop.failVerify -= 1; send(response, 500, { message: 'verification write failed (TEST ONLY)' }); return true; }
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
  // TEST ONLY fault injection for one call of a named function.
  const fault = name && ctx.operator ? ctx.shop.faults.findIndex((f) => f.name === name) : -1;
  if (fault >= 0) {
    const [f] = ctx.shop.faults.splice(fault, 1);
    if (f.mode === 'error') { ctx.send(ctx.response, 400, { code: 'P0001', message: f.code ?? 'CN_UNKNOWN' }); ctx.record(name, JSON.parse(ctx.body || '{}')); return true; }
    const lost = route({ ...ctx, send: (response) => ctx.send(response, 500, { message: 'lost response (TEST ONLY)' }) });
    if (lost) ctx.record(name, JSON.parse(ctx.body || '{}'));
    return lost;
  }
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
  const expire = (o) => expireOrder(o, (_id, kind, detail) => ctx.audit(null, kind, detail));
  const review = (order, kind, amount, ref) => { const row = { id: shop.reviews.length + 1, order_id: order.id, kind, amount_krw: amount, evidence_ref: ref, recorded_at: now() }; shop.reviews.push(row); return row; };

  if (path === '/rest/v1/order_payments' && request.method === 'GET') {
    const rows = shop.shopOrders.filter((o) => operator || o.user_id === user).map((o) => o.payment);
    const list = filterRows(rows, url);
    const single = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    send(response, 200, single ? list[0] ?? null : list);
    return true;
  }
  if (path === '/rest/v1/orders' && (request.method === 'GET' || request.method === 'HEAD') && shop.shopOrders.length) {
    const rows = filterRows(shop.shopOrders.filter((o) => operator || o.user_id === user), url)
      .map(({ payment, consent_doc, attempts, customer_name, customer_email, colour, ...o }) => ({ ...o,
        download_attempts: (attempts ?? []).map(({ state, received_at }) => ({ state, received_at })), consent_records: [{ kind: 'purchase', document_id: consent_doc ?? purchaseDoc.id, recorded_at: o.created_at }],
        order_payments: { bank_name: payment.bank_name, depositor_name: payment.depositor_name },
        notification_outbox: shop.notifications[o.id] ? [{ kind: 'transfer_reported', state: shop.notifications[o.id].state }] : [] }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const single = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    send(response, 200, single ? rows[0] ?? null : rows, { 'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' });
    return true;
  }
  if (path === '/rest/v1/payment_reviews' && request.method === 'GET') {
    // RLS: operators only.
    const rows = operator ? shop.reviews.map((r) => ({ ...r, orders: { order_number: shop.shopOrders.find((o) => o.id === r.order_id)?.order_number ?? null } })) : [];
    send(response, 200, filterRows(rows, url));
    return true;
  }
  if (path === '/rest/v1/notification_outbox' && request.method === 'GET') {
    // RLS: operators only; customers read nothing.
    const rows = operator ? Object.entries(shop.notifications).map(([order_id, n]) => ({ order_id, kind: 'transfer_reported', ...n })) : [];
    const list = filterRows(rows, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  if (path === '/rest/v1/products' && (request.method === 'GET' || request.method === 'HEAD') && operator) {
    const embed = (p) => ({ ...noDiary, ...p, product_categories: { code: p.category ?? 'handwriting' } });
    const rows = filterRows([...ctx.legacyProducts, ...shop.shopProducts.map(({ asset, verified, ...p }) => p)].map(embed), url);
    send(response, 200, rows, { 'Content-Range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' });
    return true;
  }
  // Bulk-registration batches (migration 13): operators read them; customers read nothing.
  if (path === '/rest/v1/import_batches' && request.method === 'GET') {
    const rows = operator ? [...shop.batches.values()].map(({ items, ...b }) => ({ ...b, item_count: items.length })) : [];
    const list = filterRows(rows, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  if (path === '/rest/v1/asset_versions' && request.method === 'GET' && operator) {
    const rows = shop.shopProducts.filter((p) => p.asset).map((p) => p.asset);
    const list = filterRows(rows, url);
    send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? list[0] ?? null : list);
    return true;
  }
  // Refund management (migration 16): refund_requests reads and the studio_refund_* functions (tests/support/mock-refunds.mjs).
  if (handleRefunds({ shop, path, request, url, send, response, operator, user, holidays: ctx.holidays, args: path.startsWith('/rest/v1/rpc/') ? args() : {}, audit,
    err: (code) => err(send, response, code) })) return true;
  if (!path.startsWith('/rest/v1/rpc/')) return false;
  const name = path.slice('/rest/v1/rpc/'.length);
  const a = args();

  if (name === 'place_order') {
    const product = products().find((p) => p.slug === a.p_slug && p.status === 'published');
    if (!product || blockers(shop, product, downloadConsent).filter((b) => b !== 'no_purchase_notice').length) return err(send, response, 'CN_PRODUCT_UNAVAILABLE'), true;
    if (a.p_expected_price !== product.price_krw) return err(send, response, 'CN_PRICE_CHANGED'), true;
    const notice = activePurchaseDoc(shop);
    if (!notice || a.p_consent_document !== notice.id) return err(send, response, 'CN_CONSENT_INVALID'), true;
    const open = shop.shopOrders.find((o) => o.user_id === user && o.product_id === product.id && o.status !== 'cancelled' && o.status !== 'refunded');
    if (open && !expire(open)) return send(response, 200, open.id), true;
    const depositor = String(a.p_depositor ?? '').trim();
    if (!depositor || depositor.length > 40) return err(send, response, 'CN_DEPOSITOR_REQUIRED'), true;
    const account = shop.accounts.find((x) => x.id === a.p_account);
    if (!account || account.status !== 'active') return err(send, response, active(shop).length ? 'CN_ACCOUNT_UNAVAILABLE' : 'CN_NO_PAYMENT_ACCOUNT'), true;
    const id = randomUUID();
    const created = now();
    shop.shopOrders.push({
      id, consent_doc: notice.id, order_number: `CN-261211-${id.slice(0, 8).toUpperCase()}`, user_id: user, product_id: product.id, title_snapshot: product.title, price_krw: product.price_krw,
      status: 'awaiting_payment', refund_reason: null, created_at: created, paid_at: null, first_receipt_at: null, refund_requested_at: null, transfer_reported_at: null,
      payment_due_at: new Date(Date.parse(created) + DAY_MS).toISOString(), cancelled_at: null, cancel_reason: null,
      payment: { order_id: id, account_id: account.id, bank_name: account.bank_name, account_number: account.account_number, account_holder: account.account_holder,
        amount_krw: product.price_krw, depositor_name: depositor, created_at: created },
    });
    audit('order_created', { purchase_consent: notice.id, account: account.id });
    return send(response, 200, id), true;
  }
  if (name === 'report_transfer') {
    const order = shop.shopOrders.find((o) => o.id === a.p_order && o.user_id === user);
    if (!order) return err(send, response, 'CN_ORDER_NOT_FOUND'), true;
    if (expire(order)) return send(response, 200, null), true;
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
    if (expire(order)) return send(response, 200, 'cancelled'), true;
    const result = requestRefund(shop, order, user, a, audit);
    return (result.error ? err(send, response, result.error) : send(response, 200, result.value)), true;
  }
  if (name === 'confirm_payment' && shop.shopOrders.some((o) => o.id === a.p_order)) {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!String(a.p_evidence_ref ?? '').trim()) return err(send, response, 'CN_EVIDENCE_REQUIRED'), true;
    if (order.status === 'paid') return send(response, 200, 'already_confirmed'), true;
    if (expire(order)) return send(response, 200, 'expired'), true;
    if (order.status !== 'awaiting_payment') return err(send, response, 'CN_NOT_AWAITING_PAYMENT'), true;
    if (a.p_amount_krw !== order.price_krw) return err(send, response, 'CN_AMOUNT_MISMATCH'), true;
    order.status = 'paid'; order.paid_at = now();
    audit('payment_confirmed', { amount_krw: a.p_amount_krw });
    return send(response, 200, 'confirmed'), true;
  }
  if (name === 'studio_order_expiry_status') {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const at = Date.now();
    return send(response, 200, { last_run_at: shop.expiryRun?.last_run_at ?? null, last_cancelled: shop.expiryRun?.last_cancelled ?? null,
      overdue: shop.shopOrders.filter((o) => isExpired(o, at - 120_000)).length,
      held: shop.shopOrders.filter((o) => o.status === 'awaiting_payment' && o.transfer_reported_at && Date.parse(o.payment_due_at) <= at).length }), true;
  }
  if (['studio_cancel_unpaid', 'studio_late_deposit', 'studio_late_deposit_refunded'].includes(name)) {
    if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
    const ref = String(a.p_evidence_ref ?? '').trim();
    if (!ref || ref.length > 200) return err(send, response, 'CN_EVIDENCE_REQUIRED'), true;
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!order) return err(send, response, 'CN_ORDER_NOT_FOUND'), true;
    const has = (kind) => shop.reviews.find((r) => r.order_id === order.id && kind.includes(r.kind));
    if (name === 'studio_cancel_unpaid') {
      if (order.status === 'cancelled') return send(response, 200, 'already_cancelled'), true;
      if (order.status !== 'awaiting_payment') return err(send, response, 'CN_NOT_AWAITING_PAYMENT'), true;
      Object.assign(order, { status: 'cancelled', cancel_reason: 'no_deposit', cancelled_at: now() });
      review(order, 'no_deposit', null, ref);
      audit('order_cancelled_no_deposit', { reported: !!order.transfer_reported_at });
      return send(response, 200, 'cancelled'), true;
    }
    if (name === 'studio_late_deposit') {
      if (!['reinstate', 'refund'].includes(a.p_resolution)) return err(send, response, 'CN_INVALID_STATUS'), true;
      if (!Number.isInteger(a.p_amount_krw) || a.p_amount_krw < 1) return err(send, response, 'CN_AMOUNT_MISMATCH'), true;
      const recorded = has(['late_deposit_reinstated', 'late_deposit_refund_due']);
      if (recorded) return send(response, 200, recorded.kind), true;
      if (order.status !== 'cancelled') return err(send, response, 'CN_NOT_CANCELLED'), true;
      if (a.p_resolution === 'reinstate') {
        if (!['payment_expired', 'no_deposit'].includes(order.cancel_reason)) return err(send, response, 'CN_REINSTATE_NOT_ALLOWED'), true;
        if (a.p_amount_krw !== order.price_krw) return err(send, response, 'CN_AMOUNT_MISMATCH'), true;
        if (shop.shopOrders.some((o) => o.user_id === order.user_id && o.product_id === order.product_id && o.status !== 'cancelled')) return err(send, response, 'CN_OPEN_ORDER_EXISTS'), true;
        Object.assign(order, { status: 'paid', paid_at: now() });
        review(order, 'late_deposit_reinstated', a.p_amount_krw, ref);
        audit('late_deposit_reinstated', { amount_krw: a.p_amount_krw });
        return send(response, 200, 'late_deposit_reinstated'), true;
      }
      review(order, 'late_deposit_refund_due', a.p_amount_krw, ref);
      audit('late_deposit_refund_due', { amount_krw: a.p_amount_krw });
      return send(response, 200, 'late_deposit_refund_due'), true;
    }
    if (has(['late_deposit_refunded'])) return send(response, 200, 'already_refunded'), true;
    const owed = has(['late_deposit_refund_due']);
    if (!owed) return err(send, response, 'CN_NO_REFUND_DUE'), true;
    review(order, 'late_deposit_refunded', owed.amount_krw, ref);
    audit('late_deposit_refunded', { amount_krw: owed.amount_krw });
    return send(response, 200, 'refunded'), true;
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
    'studio_categories', 'studio_category_save', 'studio_category_set_status', 'studio_category_delete', 'studio_seller_settings', 'studio_seller_settings_save',
    'studio_consent_documents', 'studio_consent_draft_save', 'studio_consent_draft_delete', 'studio_consent_activate', 'studio_set_series', 'studio_series_prices',
    'studio_import_open', 'studio_import_note', 'studio_import_close', 'studio_import_state', 'studio_publish_products', 'studio_set_products_status',
    'studio_set_product_language', ...(shop.ai ? ['studio_ai_support', 'studio_ai_support_save'] : []),
    ...(shop.filing === undefined ? [] : ['studio_seller_filing', 'studio_seller_filing_save'])];
  if (!studio.includes(name)) return false;
  if (!operator) return err(send, response, 'CN_ADMIN_REQUIRED'), true;
  const productBySlug = shop.shopProducts.find((p) => p.slug === a.p_slug);
  const account = shop.accounts.find((x) => x.id === a.p_id);
  switch (name) {
    // TEST ONLY: null until something is saved, as in migration 30. Absent (undefined) before it.
    case 'studio_seller_filing': return send(response, 200, shop.filing), true;
    case 'studio_seller_filing_save':
      if (!['reported', 'preparing', 'processing', 'accepted', 'check'].includes(a.p_status)) return err(send, response, 'CN_FILING_INVALID'), true;
      shop.filing = { status: a.p_status, submitted_on: a.p_submitted_on, updated_at: now() };
      return send(response, 200, null), true;
    case 'studio_ai_support': return send(response, 200, shop.ai), true;
    case 'studio_ai_support_save': {
      const last = shop.ai[0], data = a.p_restore === null ? a.p_data : shop.ai.find((row) => row.id === a.p_restore)?.data;
      if ((last?.id ?? 0) !== a.p_revision) return err(send, response, 'CN_AI_STALE'), true;
      if (!aiSupportFrom(data)) return err(send, response, 'CN_AI_INVALID'), true;
      if (data.phone && data.phone === shop.seller.values.support_phone) return err(send, response, 'CN_AI_SAME'), true;
      if (data.visible && a.p_confirmed !== true) return err(send, response, 'CN_AI_CONFIRM'), true;
      shop.ai = [{ id: (last?.id ?? 0) + 1, data, note: a.p_note, restored_from: a.p_restore, at: now() }, ...shop.ai];
      audit('ai_support_saved', { id: shop.ai[0].id });
      return send(response, 200, shop.ai[0].id), true;
    }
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
      const only = (from) => Object.fromEntries(changed.map((key) => [key, from[key]]));
      (shop.sellerHistory ??= []).push({ revision: shop.seller.revision + 1, changed, before: only(shop.seller.values), after: only(values), saved_at: now() });
      shop.seller = { values: { ...values }, revision: shop.seller.revision + 1, updated_at: now() };
      audit('seller_settings_updated', { fields: changed, revision: shop.seller.revision });
      return send(response, 200, { revision: shop.seller.revision, changed }), true;
    }
    // Notices: mirrors migration 10 (create/replace drafts by hash, delete drafts, separate activation needing the
    // reviewed hash, the active version the operator saw and a note). The PGlite tests own the SQL.
    case 'studio_consent_documents': {
      if (shop.noticeFail === 'read') return send(response, 500, { code: 'XX000', message: 'TEST ONLY read failure' }), true;
      const accepted = (d) => d.kind === 'purchase' ? shop.shopOrders.filter((o) => (o.consent_doc ?? purchaseDoc.id) === d.id).length : 0;
      const rank = { active: 0, draft: 1, retired: 2 };
      const download = downloadConsent ? [{ id: 'mock-download-v1', kind: 'download', title: 'TEST ONLY download notice', body: 'Synthetic notice for tests; not legal text.',
        body_sha256: sha('Synthetic notice for tests; not legal text.'), status: 'active', approval_note: 'TEST ONLY fixture', created_at: '2026-01-01T00:00:00.000Z',
        activated_at: '2026-01-01T00:00:00.000Z', retired_at: null }] : [];
      return send(response, 200, [...noticeDocs(shop), ...download].map((d) => ({ ...d, accepted: accepted(d) }))
        .sort((x, y) => x.kind.localeCompare(y.kind) || rank[x.status] - rank[y.status] || (y.activated_at ?? y.created_at).localeCompare(x.activated_at ?? x.created_at))), true;
    }
    case 'studio_consent_draft_save': {
      if (shop.noticeFail === 'save') return send(response, 500, { code: 'XX000', message: 'TEST ONLY save failure' }), true;
      const draft = { id: String(a.p_id ?? ''), kind: a.p_kind, title: String(a.p_title ?? ''), body: String(a.p_body ?? '') };
      const errors = noticeDraftErrors(draft);
      if (errors.id || !['purchase', 'download'].includes(draft.kind)) return err(send, response, 'CN_CONSENT_FIELDS'), true;
      if (errors.title || errors.body || draft.title !== cleanNoticeTitle(draft.title) || draft.body !== cleanNoticeBody(draft.body)) return err(send, response, 'CN_CONSENT_TEXT'), true;
      const current = noticeDocs(shop).find((d) => d.id === draft.id);
      if (a.p_expected_sha256 === null) { if (current) return err(send, response, 'CN_CONSENT_ID_TAKEN'), true; }
      else {
        if (!current || current.status !== 'draft') return err(send, response, 'CN_CONSENT_NOT_DRAFT'), true;
        if (current.kind !== draft.kind) return err(send, response, 'CN_CONSENT_FIELDS'), true;
        if (current.body_sha256 !== a.p_expected_sha256) return err(send, response, 'CN_CONSENT_STALE'), true;
        if (current.title === draft.title && current.body === draft.body) return send(response, 200, { id: current.id, body_sha256: current.body_sha256, changed: false }), true;
        shop.notices = shop.notices.filter((d) => d.id !== current.id);
      }
      const doc = { ...draft, body_sha256: sha(draft.body), status: 'draft', approval_note: null, created_at: now(), activated_at: null, retired_at: null };
      shop.notices.push(doc);
      audit('consent_draft_saved', { id: doc.id, kind: doc.kind, sha256: doc.body_sha256, replaced: a.p_expected_sha256 !== null });
      return send(response, 200, { id: doc.id, body_sha256: doc.body_sha256, changed: true }), true;
    }
    case 'studio_consent_draft_delete': {
      const current = shop.notices.find((d) => d.id === a.p_id);
      if (!current || current.status !== 'draft') return err(send, response, 'CN_CONSENT_NOT_DRAFT'), true;
      if (current.body_sha256 !== a.p_expected_sha256) return err(send, response, 'CN_CONSENT_STALE'), true;
      shop.notices = shop.notices.filter((d) => d !== current);
      audit('consent_draft_deleted', { id: current.id, kind: current.kind, sha256: current.body_sha256 });
      return send(response, 200, null), true;
    }
    case 'studio_consent_activate': {
      if (shop.noticeFail === 'activate') return send(response, 500, { code: 'XX000', message: 'TEST ONLY activate failure' }), true;
      const note = String(a.p_approval_note ?? '').replace(/\s+/g, ' ').trim();
      if (!note || note.length > 500) return err(send, response, 'CN_CONSENT_NOTE'), true;
      const current = shop.notices.find((d) => d.id === a.p_id);
      if (!current || current.status !== 'draft') return err(send, response, 'CN_CONSENT_NOT_DRAFT'), true;
      if (current.body_sha256 !== a.p_expected_sha256) return err(send, response, 'CN_CONSENT_STALE'), true;
      const previous = noticeDocs(shop).find((d) => d.kind === current.kind && d.status === 'active') ?? null;
      if ((previous?.id ?? null) !== (a.p_expected_active ?? null)) return err(send, response, 'CN_CONSENT_STALE'), true;
      if (previous) {
        if (previous.id === purchaseDoc.id) shop.builtinPurchaseRetired = now();
        else Object.assign(previous, { status: 'retired', retired_at: now() });
      }
      Object.assign(current, { status: 'active', approval_note: note, activated_at: now() });
      audit('consent_activated', { id: current.id, kind: current.kind, sha256: current.body_sha256, retired: previous?.id ?? null });
      return send(response, 200, { id: current.id, kind: current.kind, retired: previous?.id ?? null }), true;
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
    // Diary series (migration 12), as public.studio_set_series / studio_series_prices: validate everything, then apply.
    // Bulk-registration batches (migration 13), as public.studio_import_* and studio_publish_products.
    case 'studio_import_open': {
      const items = Array.isArray(a.p_items) ? a.p_items : null;
      if (!a.p_batch || !a.p_holder || !items || !items.length || items.length > 300) return err(send, response, 'CN_BATCH_INVALID'), true;
      let b = shop.batches.get(a.p_batch);
      const nowMs = Date.now();
      if (b && b.holder && b.holder !== a.p_holder && Date.parse(b.lease_until) > nowMs) return err(send, response, 'CN_BATCH_BUSY'), true;
      if (b && (b.items.length !== items.length || items.some((i) => !b.items.some((x) => x.request_id === i.request && x.item_no === i.position)))) return err(send, response, 'CN_BATCH_CHANGED'), true;
      for (const i of items) {
        if (!i.request || !Number.isInteger(i.position) || typeof i.draft !== 'object') return err(send, response, 'CN_BATCH_INVALID'), true;
        for (const other of shop.batches.values()) if (other.id !== a.p_batch && other.items.some((x) => x.request_id === i.request)) return err(send, response, 'CN_REQUEST_CONFLICT'), true;
      }
      if (!b) { b = { id: a.p_batch, label: String(a.p_label ?? '').slice(0, 200), created_by: user, created_at: now(), updated_at: now(), state: 'open', holder: null, lease_until: null, items: [] }; shop.batches.set(b.id, b); }
      for (const i of items) {
        const row = { item_no: i.position, request_id: i.request, draft: i.draft, pdf_name: i.pdf_name ?? null, pdf_bytes: i.pdf_bytes ?? null, pdf_sha256: i.pdf_sha256 ?? null,
          cover_name: i.cover_name ?? null, cover_bytes: i.cover_bytes ?? null, cover_sha256: i.cover_sha256 ?? null, last_stage: null, last_error: null };
        const old = b.items.find((x) => x.item_no === i.position);
        if (!old) b.items.push(row);
        else if (!shop.requests.has(old.request_id)) Object.assign(old, { ...row, last_stage: old.last_stage, last_error: old.last_error });
      }
      Object.assign(b, { holder: a.p_holder, lease_until: new Date(nowMs + 120_000).toISOString(), state: 'open', updated_at: now() });
      audit('import_batch_open', { batch: b.id, items: items.length });
      return send(response, 200, items.length), true;
    }
    case 'studio_import_note': {
      const b = shop.batches.get(a.p_batch);
      if (!b) return err(send, response, 'CN_BATCH_NOT_FOUND'), true;
      if (b.holder && b.holder !== a.p_holder && Date.parse(b.lease_until) > Date.now()) return err(send, response, 'CN_BATCH_BUSY'), true;
      Object.assign(b, { holder: a.p_holder, lease_until: new Date(Date.now() + 120_000).toISOString(), updated_at: now() });
      if (a.p_request) {
        const item = b.items.find((x) => x.request_id === a.p_request);
        if (!item) return err(send, response, 'CN_BATCH_INVALID'), true;
        Object.assign(item, { last_stage: a.p_stage ?? null, last_error: a.p_error ?? null });
      }
      return send(response, 200, null), true;
    }
    case 'studio_import_close': {
      const b = shop.batches.get(a.p_batch);
      if (!b) return err(send, response, 'CN_BATCH_NOT_FOUND'), true;
      if (!['stopped', 'finished'].includes(a.p_state)) return err(send, response, 'CN_BATCH_INVALID'), true;
      if (b.holder && b.holder !== a.p_holder && Date.parse(b.lease_until) > Date.now()) return err(send, response, 'CN_BATCH_BUSY'), true;
      Object.assign(b, { holder: null, lease_until: null, state: a.p_state, updated_at: now() });
      return send(response, 200, null), true;
    }
    case 'studio_import_state': {
      const b = shop.batches.get(a.p_batch);
      if (!b) return err(send, response, 'CN_BATCH_NOT_FOUND'), true;
      const rows = [...b.items].sort((x, y) => x.item_no - y.item_no).map((i) => {
        const r = shop.requests.get(i.request_id);
        const p = r ? shop.shopProducts.find((x) => x.id === r.id) : null;
        const matches = !!p?.asset && p.asset.byte_length === i.pdf_bytes && p.asset.sha256 === i.pdf_sha256;
        return { ...i, slug: p?.slug ?? null, status: p?.status ?? null, price_krw: p?.price_krw ?? null, series: p?.series ?? null,
          has_description: p ? !!p.description : null, cover_set: !!p?.cover_path && p.cover_path.startsWith(`products/${p.id}/`),
          asset_id: p?.asset?.id ?? null, asset_matches: matches, asset_verified: !!p?.asset && !!p.verified };
      });
      return send(response, 200, rows), true;
    }
    // Status of selected products (migration 13, DEC-072), as public.studio_set_products_status; the batch page's
    // studio_publish_products is the same call with 'published'. Publishing re-checks readiness at apply time.
    case 'studio_publish_products':
    case 'studio_set_products_status': {
      const slugs = Array.isArray(a.p_slugs) ? a.p_slugs : [];
      const target = name === 'studio_publish_products' ? 'published' : a.p_status;
      if (!['draft', 'published', 'archived'].includes(target)) return err(send, response, 'CN_INVALID_STATUS'), true;
      if (!slugs.length || slugs.length > 300 || slugs.some((x) => typeof x !== 'string') || new Set(slugs).size !== slugs.length) return err(send, response, 'CN_BATCH_INVALID'), true;
      const out = slugs.map((slug) => {
        const p = shop.shopProducts.find((x) => x.slug === slug) ?? legacyProducts?.find((x) => x.slug === slug);
        if (!p) return { slug, outcome: 'not_found', code: 'CN_PRODUCT_NOT_FOUND', from_status: null };
        const from = p.status;
        if (from === target) return { slug, outcome: 'already', code: null, from_status: from };
        if (target === 'published') {
          const list = blockers(shop, { ...p, status: 'published' }, downloadConsent);
          const code = list.includes('not_sellable') ? 'CN_CATEGORY_NOT_SELLABLE'
            : list.some((x) => ['no_price', 'no_file', 'no_description', 'no_cover'].includes(x)) ? 'CN_PRODUCT_INCOMPLETE'
            : list.includes('file_unverified') ? 'CN_ASSET_UNVERIFIED' : list.length ? 'CN_NOTICE_REQUIRED' : null;
          if (code) return { slug, outcome: 'blocked', code, from_status: from };
        }
        p.status = target;
        audit('product_status', { slug, from, to: target, bulk: true });
        return { slug, outcome: 'changed', code: null, from_status: from };
      });
      const rows = name === 'studio_publish_products' ? out.map(({ from_status, ...r }) => ({ ...r, outcome: r.outcome === 'changed' ? 'published' : r.outcome })) : out;
      // A lost answer: the change is made, the browser never hears back.
      if (shop.loseStatus) { shop.loseStatus = false; return send(response, 500, { message: 'lost response (TEST ONLY)' }), true; }
      return send(response, 200, rows), true;
    }
    // Workbook languages (migration 14), as public.studio_set_product_language.
    case 'studio_set_product_language': {
      const slugs = Array.isArray(a.p_slugs) ? a.p_slugs : [];
      if (!['target', 'explanation'].includes(a.p_field) || (a.p_code !== null && !languages.some((l) => l.code === a.p_code))) return err(send, response, 'CN_LANGUAGE_INVALID'), true;
      if (!slugs.length || slugs.length > 300 || new Set(slugs).size !== slugs.length) return err(send, response, 'CN_BATCH_INVALID'), true;
      const column = a.p_field === 'target' ? 'target_language' : 'explanation_language';
      const out = slugs.map((slug) => {
        const p = shop.shopProducts.find((x) => x.slug === slug);
        if (!p) return { slug, outcome: 'not_found', previous: null };
        const previous = p[column] ?? null;
        if ((p.category ?? 'handwriting') !== 'handwriting' && shop.categories.find((c) => c.code === p.category)?.kind !== 'workbook') return { slug, outcome: 'not_workbook', previous };
        if (previous === a.p_code) return { slug, outcome: 'already', previous };
        p[column] = a.p_code;
        audit('product_language', { slug, field: a.p_field, from: previous, to: a.p_code });
        return { slug, outcome: 'changed', previous };
      });
      return send(response, 200, out), true;
    }
    case 'studio_set_series': {
      const series = String(a.p_series ?? '');
      const add = Array.isArray(a.p_add) ? a.p_add : []; const remove = Array.isArray(a.p_remove) ? a.p_remove : [];
      if (!/^[a-z][a-z0-9-]{1,39}$/.test(series) || add.length + remove.length === 0) return err(send, response, 'CN_SERIES_INVALID'), true;
      const named = [...add, ...remove].map((slug) => shop.shopProducts.find((p) => p.slug === slug));
      if (named.some((p) => !p)) return err(send, response, 'CN_PRODUCT_NOT_FOUND'), true;
      const key = (p) => `${p.duration_months}|${p.dated}|${p.year_from ?? 0}|${p.year_to ?? p.year_from ?? 0}|${String(p.colour).toLowerCase()}`;
      const taken = new Set(shop.shopProducts.filter((p) => p.series === series && !remove.includes(p.slug)).map(key));
      for (const p of add.map((slug) => shop.shopProducts.find((x) => x.slug === slug))) {
        if (shop.categories.find((c) => c.code === p.category)?.kind !== 'diary') return err(send, response, 'CN_SERIES_NOT_DIARY'), true;
        if (p.series && p.series !== series) return err(send, response, 'CN_SERIES_CONFLICT'), true;
        if (p.series === series) continue;
        if (!p.duration_months || p.dated == null || !p.colour || (p.dated && !p.year_from)) return err(send, response, 'CN_SERIES_DETAILS'), true;
        if (taken.has(key(p))) return err(send, response, 'CN_SERIES_DUPLICATE'), true;
        taken.add(key(p));
      }
      for (const p of remove.map((slug) => shop.shopProducts.find((x) => x.slug === slug))) if (p.series && p.series !== series) return err(send, response, 'CN_SERIES_CONFLICT'), true;
      let changed = 0;
      for (const p of shop.shopProducts) {
        if (add.includes(p.slug) && p.series !== series) { p.series = series; changed += 1; }
        else if (remove.includes(p.slug) && p.series === series) { p.series = null; changed += 1; }
      }
      if (changed) audit('product_series', { series, added: add, removed: remove });
      return send(response, 200, changed), true;
    }
    case 'studio_series_prices': {
      const series = String(a.p_series ?? ''); const prices = a.p_prices; const expected = a.p_expected;
      if (!/^[a-z][a-z0-9-]{1,39}$/.test(series)) return err(send, response, 'CN_SERIES_INVALID'), true;
      if (!prices || typeof prices !== 'object' || !expected || typeof expected !== 'object') return err(send, response, 'CN_PRICE_INVALID'), true;
      for (const [k, v] of Object.entries(prices)) if (!/^[1-9][0-9]?$/.test(k) || Number(k) > 60 || !Number.isInteger(v) || v < 1 || v > 10_000_000) return err(send, response, 'CN_PRICE_INVALID'), true;
      const members = shop.shopProducts.filter((p) => p.series === series);
      if (!members.length) return err(send, response, 'CN_SERIES_EMPTY'), true;
      if (Object.keys(expected).length !== members.length || members.some((p) => !(p.slug in expected))) return err(send, response, 'CN_STALE_PREVIEW'), true;
      for (const p of members) {
        const proposed = prices[String(p.duration_months)];
        if (proposed === undefined) return err(send, response, 'CN_SERIES_PRICE_MISSING'), true;
        if ((p.price_krw ?? null) !== proposed && (p.price_krw ?? null) !== expected[p.slug]) return err(send, response, 'CN_STALE_PREVIEW'), true;
      }
      let changed = 0;
      for (const p of members) {
        const proposed = prices[String(p.duration_months)];
        if ((p.price_krw ?? null) !== proposed) { audit('product_price', { slug: p.slug, from: p.price_krw ?? null, to: proposed, series }); p.price_krw = proposed; changed += 1; }
      }
      if (changed) audit('series_prices', { series, members: members.length, changed });
      if (shop.loseSeries) { shop.loseSeries = false; return send(response, 500, { message: 'lost response (TEST ONLY)' }), true; }
      return send(response, 200, changed), true;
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
