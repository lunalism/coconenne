// TEST ONLY. A tiny stand-in for the Supabase Auth + PostgREST HTTP API so the
// Google OAuth wiring (PKCE redirect, code exchange, cookies, server-side
// session validation, logout revocation) can be exercised in a browser without
// credentials. It does not talk to Google or Supabase. Tokens are ES256 JWTs
// signed with a throwaway key served from a JWKS endpoint, so the app's real
// signature verification path (getClaims) runs.
import { freshContent, handleContentPublic, handleContentStorage, handleContentStudio } from './mock-content.mjs';
import { handleMcpPublic, handleMcpStudio } from './mock-mcp.mjs';
import { freshSales, handleSalesPublic, handleSalesSession } from './mock-sales.mjs';
import { closureOf, freshCompliance, handleClosureService, handleCompliance } from './mock-compliance.mjs';
import { seedRefundOrders } from './mock-refunds.mjs';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { base32Secret, verifyTotp } from './totp.mjs';
import { testCoverFile, testCoverSvg } from './diary-fixture.mjs';
import { freshShop, handlePublic, handleSession, activePurchaseDoc, noticeDocs, runExpiry, seedShop, storedObject } from './mock-shop.mjs';

// A browser that leaves a page drops its open requests. That ends the request, not this server; anything else still does.
process.on('unhandledRejection', (error) => { if (error?.code !== 'ECONNRESET') throw error; });

const port = Number(process.env.MOCK_SUPABASE_PORT ?? 54329);
const base = `http://127.0.0.1:${port}`;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const kid = 'mock-key';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };

const state = {
  provider: 'google', withOrder: false, consent: false, products: [], metricsFail: false,
  // TEST ONLY (DEC-082): synthetic download attempts with customers for Studio → 다운로드, and a switch that answers like a
  // database without migration 15 ({ downloadAttempts: [...], downloadsMissing: true } through /__control).
  downloadAttempts: [], downloadsMissing: false,
  // TEST ONLY: synthetic PDF 저장 clicks ({ id, attempt_id, reported_at }), recorded saves, and a switch that fails save reports.
  downloadSaves: [], saveFail: false,
  // TEST ONLY: studio_access answers 500 (grant lookup failure).
  accessError: false,
  authorize: [], exchanges: [], logouts: [], rpc: [], storage: [], challenges: new Map(), sessions: new Map(), signed: new Map(),
  // TEST ONLY Umami stand-in (DEC-050): payloads the real tracker sent, API calls the app made (no key recorded), failure mode.
  refused: [], umamiSends: [], umamiCalls: [], umamiMode: 'ok',
  // TEST ONLY Telegram Bot API stand-in (DEC-058): sendMessage calls the app made and the answer mode
  // ('ok' | 'reject' (400) | 'unauthorized' (401) | 'outage' (502) | 'slow' (answers ok after 2.5 s, past the app's test timeout)).
  telegramCalls: [], telegramMode: 'ok',
  // TEST ONLY storefront language publication (migration 17, DEC-086): rows like private.storefront_locales, the read
  // mode of public.storefront_locale_publication ('ok' | 'error' (500) | 'missing' (PGRST202, before migration 17) |
  // 'malformed') and how often it was read (to show which requests read it).
  locales: null, localesMode: 'ok', localeReads: 0,
  // TEST ONLY public Storage buckets for free workbooks (supabase/drafts/free_workbook_bucket.sql and
  // free_workbook_pages_bucket.sql): objects uploaded with the secret key by scripts/korean-free-upload.mjs, served to
  // anyone at /storage/v1/object/public/<bucket>/<path>. Key `<bucket>/<path>` → { body, type, cacheControl }.
  publicObjects: new Map(), publicReads: [],
};
// Like the bucket settings: which content types each public free bucket accepts, and its per-file limit.
const publicBuckets = { 'free-workbooks': { types: ['application/pdf'], limit: 26214400 }, 'free-workbook-pages': { types: ['image/jpeg'], limit: 2097152 } };
/** MOCK_LOCALES=en,ja: open from the start, for servers whose first page is kept (tests/inner-address.spec.ts). */
const openLocales = (process.env.MOCK_LOCALES ?? '').split(',');
const freshLocales = () => new Map([['ko', true], ['en', openLocales.includes('en')], ['ja', openLocales.includes('ja')]].map(([locale, published]) =>
  [locale, { locale, published, revision: 0, updated_at: '2026-12-16T00:00:00.000Z', updated_by: null }]));
state.locales = freshLocales();
// TEST ONLY synthetic bot token and chat id the 3277 server is configured with (never real values).
const TELEGRAM_TEST_TOKEN = '123456789:TEST_ONLY_not_a_real_bot_token_abcdef';
const TELEGRAM_TEST_CHAT = '100000001';
const UMAMI_KEY = 'umami_test_key_0123456789';
const UMAMI_WEBSITE = '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f';
const umamiTracker = readFileSync(new URL('./vendor/umami-script.js', import.meta.url));
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-umami-website-id, x-umami-hostname, x-umami-cache',
  // As Umami’s own server answers (next.config.ts, CORS_MAX_AGE): asked once a day, not before every report.
  'Access-Control-Max-Age': '86400' };
// Studio MFA state. Mirrors the SQL contract of supabase/migrations/20261213000000_studio_mfa_audit.sql
// (the PGlite tests in tests/database.test.ts are the authority for the SQL itself) and the
// provider behaviour read in Supabase Auth's source (internal/api/mfa.go).
// grant: null or { enroll_until: ISO string | null, revoked: boolean }.
const freshMfa = () => ({
  grant: null, factors: new Map(), approved: new Set(), approvedAt: new Map(), labels: new Map(), registered: new Map(), mfaChallenges: new Map(),
  throttle: null, audit: [],
  // Migration 6 (studio_replacements): one open replacement, revoked approvals, and a switch that makes
  // the provider's unenroll fail (to test partial failure). The PGlite/PostgreSQL tests own the SQL.
  replacement: null, revoked: new Map(), unenrollFail: false,
});
Object.assign(state, freshMfa());
state.shop = freshShop();
state.compliance = freshCompliance();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const audit = (actor, kind, detail = {}) => state.audit.push({
  id: state.audit.length + 1, occurred_at: new Date().toISOString(), kind, actor, order_id: null, detail,
});
// Synthetic paid file (6 MiB of deterministic bytes) — larger than the 4.5 MB
// Vercel Function response limit, so it must not pass through the app.
const pdf = Buffer.alloc(6 * 1024 * 1024);
for (let i = 0; i < pdf.length; i += 1) pdf[i] = (i * 31 + 7) % 251;
const pdfSha = createHash('sha256').update(pdf).digest('hex');
const orderId = '5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c';
const order = () => ({
  id: orderId, order_number: 'CN-261211-TEST0001', user_id: '00000000-0000-4000-8000-000000000001', title_snapshot: 'Synthetic mock workbook',
  price_krw: 1, status: 'paid', refund_reason: null, created_at: new Date().toISOString(), paid_at: new Date().toISOString(),
  first_receipt_at: null, download_attempts: [], consent_records: [],
});
const consentDoc = { id: 'mock-download-v1', kind: 'download', title: 'TEST ONLY download notice', body: 'Synthetic notice for tests; not legal text.', body_sha256: 'x',
  activated_at: '2026-12-11T15:00:00.000Z' }; // TEST ONLY: 2026-12-12 00:00 KST
// Same shape Supabase Auth stores for Google users (name, full_name, picture, avatar_url, email,
// email_verified, iss, sub, provider_id), with synthetic values. The photo URL lets browser tests prove
// the app never renders or fetches it (PRIV-01).
const googleMetadata = {
  iss: 'https://www.googleapis.com/userinfo/v2/me', sub: '100000000000000000001', provider_id: '100000000000000000001',
  name: 'Synthetic Google User', full_name: 'Synthetic Google User', email: 'reader@example.test', email_verified: true,
  picture: 'https://lh3.googleusercontent.com/a/synthetic-test-photo', avatar_url: 'https://lh3.googleusercontent.com/a/synthetic-test-photo',
};
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

function token(user, sessionId, provider, aal = 'aal1') {
  const now = Math.floor(Date.now() / 1000);
  const first = { method: provider === 'google' ? 'oauth' : 'otp', timestamp: now };
  const payload = {
    iss: `${base}/auth/v1`, aud: 'authenticated', role: 'authenticated', sub: user.id, email: user.email,
    exp: now + 3600, iat: now, session_id: sessionId, aal, is_anonymous: false,
    amr: aal === 'aal2' ? [{ method: 'totp', timestamp: now }, first] : [first],
    app_metadata: { provider, providers: [provider] }, user_metadata: googleMetadata,
  };
  const head = b64({ alg: 'ES256', typ: 'JWT', kid });
  const body = b64(payload);
  const signature = sign('sha256', Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${signature}`;
}

function bearer(request) {
  const raw = (request.headers.authorization ?? '').replace(/^Bearer /, '');
  try {
    const payload = JSON.parse(Buffer.from(raw.split('.')[1], 'base64url').toString());
    // Like Supabase: any token issued for the session stays usable until it expires, while the session exists.
    const session = state.sessions.get(payload.session_id);
    if (!session?.tokens.has(raw)) return undefined;
    session.claims = payload; // claims of the token on this request (read synchronously by the caller)
    return session;
  } catch {
    return undefined;
  }
}

const send = (response, status, body, headers = {}) => {
  response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  response.end(body === undefined ? '' : JSON.stringify(body));
};

// The browsers of the tests have this as their proxy (tests/support/no-outside.mjs): an address that is not here is refused and noted.
const server = createServer(async (request, response) => {
  if (/^https?:/.test(request.url) && !['127.0.0.1', 'localhost'].includes(new URL(request.url).hostname)) { state.refused.push(request.url); request.resume(); return send(response, 403, { message: 'outside (TEST ONLY)' }); }
  const url = new URL(request.url, base);
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const body = raw.toString('utf8');
  const path = url.pathname;

  // TEST ONLY: the free workbook's public file.
  if (path === '/free/test-free-workbook.pdf') { response.writeHead(200, { 'Content-Type': 'application/pdf' }); return response.end('%PDF-1.4 TEST ONLY'); }
  if (path === '/health') return send(response, 200, { ok: true });
  if (state.content && await handleContentStorage({ content: state.content, path, request, raw: () => raw, send, response })) return;

  // --- Telegram Bot API (TEST ONLY): records what the app sent; the token itself is never stored ---
  const telegram = /^\/telegram\/bot([^/]+)\/sendMessage$/.exec(path);
  if (telegram && request.method === 'POST') {
    const parsed = JSON.parse(body || '{}');
    const call = { tokenOk: telegram[1] === TELEGRAM_TEST_TOKEN, chatOk: parsed.chat_id === TELEGRAM_TEST_CHAT, keys: Object.keys(parsed).sort(),
      text: parsed.text, reply_markup: parsed.reply_markup, parse_mode: parsed.parse_mode ?? null, mode: state.telegramMode, at: Date.now() };
    state.telegramCalls.push(call);
    if (!call.tokenOk) return send(response, 401, { ok: false, error_code: 401, description: 'Unauthorized' });
    if (state.telegramMode === 'reject') return send(response, 400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
    if (state.telegramMode === 'unauthorized') return send(response, 401, { ok: false, error_code: 401, description: 'Unauthorized' });
    if (state.telegramMode === 'outage') return send(response, 502, { ok: false, error_code: 502, description: 'Bad Gateway' });
    if (state.telegramMode === 'slow') await new Promise((resolve) => setTimeout(resolve, 2500));
    return send(response, 200, { ok: true, result: { message_id: state.telegramCalls.length, chat: { id: Number(TELEGRAM_TEST_CHAT), type: 'private', first_name: 'Synthetic' }, date: Math.floor(Date.now() / 1000) } });
  }

  // --- Umami (TEST ONLY): the vendored real tracker, its collection endpoint, and the read API ---
  if (path === '/umami/script.js') {
    response.writeHead(200, { 'Content-Type': 'application/javascript' });
    return response.end(umamiTracker);
  }
  if (path === '/umami/api/send') {
    if (request.method === 'OPTIONS') { response.writeHead(204, cors); return response.end(); }
    const parsed = JSON.parse(body || '{}');
    state.umamiSends.push({ type: parsed.type, payload: parsed.payload, websiteHeader: request.headers['x-umami-website-id'] ?? null });
    return send(response, 200, { cache: 'test-cache' }, cors);
  }
  const umamiApi = /^\/umami\/v1\/websites\/([0-9a-f-]{36})\/(stats|pageviews|metrics)$/.exec(path);
  if (umamiApi) {
    const params = Object.fromEntries(url.searchParams);
    state.umamiCalls.push({ path: umamiApi[2], params, authorized: request.headers.authorization === `Bearer ${UMAMI_KEY}` });
    if (request.headers.authorization !== `Bearer ${UMAMI_KEY}`) return send(response, 401, { error: 'Unauthorized' });
    if (umamiApi[1] !== UMAMI_WEBSITE) return send(response, 404, { error: 'Not found' });
    if (state.umamiMode === 'fail') return send(response, 503, { error: 'TEST ONLY outage' });
    if (state.umamiMode === 'unauthorized') return send(response, 401, { error: 'Unauthorized' });
    const empty = state.umamiMode === 'empty';
    // TEST ONLY: `umamiStats` (through /__control) replaces the synthetic totals for layout checks with large values.
    if (umamiApi[2] === 'stats') return send(response, 200, empty ? { pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0 } : (state.umamiStats ?? { pageviews: 240, visitors: 100, visits: 130, bounces: 40, totaltime: 9000 }));
    if (umamiApi[2] === 'pageviews') {
      const day = new Date(Number(params.endAt) + 9 * 3600_000).toISOString().slice(0, 10);
      return send(response, 200, { pageviews: empty ? [] : [{ x: `${day} 00:00:00`, y: 240 }], sessions: empty ? [] : [{ x: `${day} 00:00:00`, y: 100 }] });
    }
    const rows = {
      country: [{ x: 'KR', y: 60 }, { x: 'JP', y: 20 }, { x: 'US', y: 8 }, { x: 'TW', y: 5 }, { x: 'DE', y: 3 }, { x: 'FR', y: 2 }],
      referrer: [{ x: 'search.naver.com', y: 12 }], path: [{ x: '/', y: 120 }, { x: '/free-workbook', y: 70 }], device: [{ x: 'mobile', y: 58 }, { x: 'desktop', y: 42 }],
      event: [{ x: 'free_pdf_click', y: 9 }],
    }[params.type] ?? [];
    return send(response, 200, empty ? [] : rows);
  }
  if (path === '/__state') return send(response, 200, {
    ...state, challenges: undefined, mfaChallenges: undefined,
    shop: { ...state.shop, objects: [...state.shop.objects].map(([key, bytes]) => ({ key, bytes: bytes.length })), uploadTokens: state.shop.uploadTokens.size, requests: state.shop.requests.size,
      batches: [...state.shop.batches.values()] },
    sessions: [...state.sessions.values()].map(({ id, revoked, aal }) => ({ id, revoked, aal })),
    factors: [...state.factors.values()].map(({ id, status, friendly_name: name }) => ({ id, status, name, approved: state.approved.has(id), label: state.labels.get(id) ?? null })),
    labels: undefined, approvedAt: undefined, revoked: [...state.revoked.keys()],
    replacement: state.replacement && { ...state.replacement },
    approved: [...state.approved], registered: [...state.registered].map(([session, entry]) => ({ session, factor: entry.factor })),
    locales: [...state.locales.values()], publicObjects: state.publicObjects.size, sales: state.sales ?? null, content: state.content ? { ...state.content, objects: Object.keys(state.content.objects) } : null,
  });
  if (path === '/__control' && request.method === 'POST') {
    const { resetMfa, deleteFactors, ageThrottle, ageReplacement, ageSessions, compliance, shop, locales, publicObjects, sales, content, ...rest } = JSON.parse(body);
    // TEST ONLY: texts managed in Studio (migration 25); 'reset' is a database without it, 'empty' one with nothing written yet.
    if (content === 'reset') state.content = null; else if (content === 'empty') state.content = freshContent();
    else if (content?.items) state.content = { ...freshContent(), ...content }; // exactly these rows
    else if (content?.dueIn) for (const row of state.content.versions) if (row.state === 'scheduled') row.publish_at = new Date(Date.now() + content.dueIn).toISOString();
    // TEST ONLY: outside offers and closed orders/members (migration 24); 'reset' is a database without it.
    if (sales === 'reset') state.sales = null; else if (sales) state.sales = { ...('searchFail' in sales && state.sales || freshSales()), ...sales };
    if (publicObjects === 'reset') { state.publicObjects = new Map(); state.publicReads = []; }
    // TEST ONLY: 'reset' (Korean only), or { en: true, ja: false } set directly (no operator, no audit: a fixture).
    if (locales === 'reset') state.locales = freshLocales();
    else if (locales && typeof locales === 'object') {
      for (const [locale, published] of Object.entries(locales)) {
        const row = state.locales.get(locale) ?? { locale, published: false, revision: 0, updated_at: new Date().toISOString(), updated_by: null };
        state.locales.set(locale, { ...row, published: locale === 'ko' ? true : published === true, revision: row.revision + 1, updated_at: new Date().toISOString() });
      }
    }
    // TEST ONLY: end every signed-in session (as an expired login), or expire a batch's run lease.
    if (rest.expireSessions) { for (const session of state.sessions.values()) session.revoked = true; delete rest.expireSessions; }
    if (rest.expireLease) { const b = state.shop.batches.get(rest.expireLease); if (b && b.holder) b.lease_until = new Date(Date.now() - 1000).toISOString(); delete rest.expireLease; }
    // TEST ONLY closure, calendar and retention state: 'reset', or fields such as { closureSwitch, closureFail }; and sign-ins made 11 minutes older.
    if (compliance === 'reset') state.compliance = freshCompliance();
    else if (compliance && typeof compliance === 'object') Object.assign(state.compliance, compliance);
    if (ageSessions) for (const session of state.sessions.values()) session.created -= 11 * 60_000;
    // TEST ONLY checkout state: 'reset', or { seed: 'two' | 'one' | 'none', product?: boolean, purchaseConsent?, failCreate?: titles, loseCreate?: titles }.
    if (shop === 'reset') { state.shop = freshShop(); if (!compliance) state.compliance = freshCompliance(); }
    else if (shop && typeof shop === 'object') {
      if (shop.seed) seedShop(state.shop, { pdfSha, pdfBytes: pdf.length, accounts: shop.seed, product: shop.product !== false });
      for (const key of ['sellerPending', 'filing', 'ai', 'mcp', 'purchaseConsent', 'failCreate', 'loseCreate', 'loseSeries', 'loseStatus', 'sellerFail', 'noticeFail', 'faults', 'putDelayMs', 'losePut', 'losePutUnanswered', 'failPut', 'failVerify', 'refundMetricsPatch']) if (key in shop) state.shop[key] = shop[key];
      // TEST ONLY: preset seller values (synthetic), as if saved in Studio.
      // TEST ONLY: simulate a draft changed elsewhere (its hash no longer matches what the page loaded).
      if (shop.noticeStale) { const d = state.shop.notices.find((x) => x.id === shop.noticeStale); if (d) d.body_sha256 = 'f'.repeat(64); }
      if (shop.seller) state.shop.seller = { values: { ...state.shop.seller.values, ...shop.seller }, revision: state.shop.seller.revision + 1, updated_at: new Date().toISOString() };
      // TEST ONLY: add synthetic products (e.g. published diaries for catalog and homepage tests).
      if (Array.isArray(shop.addProducts)) state.shop.shopProducts.push(...shop.addProducts);
      // TEST ONLY: set fields of a shop product directly (synthetic cover/file state for catalog tests).
      if (shop.patchProduct) Object.assign(state.shop.shopProducts.find((p) => p.slug === shop.patchProduct.slug) ?? {}, shop.patchProduct);
      // TEST ONLY: activate another purchase-notice version (as Studio would), retiring the current one: { id, title, body }.
      if (shop.activatePurchaseNotice) {
        const doc = shop.activatePurchaseNotice; const at = new Date().toISOString();
        const previous = activePurchaseDoc(state.shop);
        if (previous?.id === 'mock-purchase-v1') state.shop.builtinPurchaseRetired = at;
        else if (previous) Object.assign(previous, { status: 'retired', retired_at: at });
        state.shop.notices.push({ id: doc.id, kind: 'purchase', title: doc.title, body: doc.body, body_sha256: createHash('sha256').update(doc.body, 'utf8').digest('hex'),
          status: 'active', approval_note: 'TEST ONLY', created_at: at, activated_at: at, retired_at: null, accepted: 0 });
      }
      // TEST ONLY: change an operator notification row (e.g. an expired lease, as after a crashed send).
      if (shop.patchNotification) Object.assign(state.shop.notifications[shop.patchNotification.order] ?? {}, shop.patchNotification.set);
      // TEST ONLY: move an order's stored payment deadline (offset ms from now), as time passing would.
      if (shop.orderDue) { const o = state.shop.shopOrders.find((x) => x.id === shop.orderDue.order); if (o) o.payment_due_at = new Date(Date.now() + shop.orderDue.offsetMs).toISOString(); }
      // TEST ONLY: synthetic orders of the mock customer in every refund state (browser suite and local owner preview).
      if (shop.seedRefunds) state.shop.refundSeed = seedRefundOrders(state.shop, state.compliance.account.id);
      // TEST ONLY: one run of the scheduled cancellation, as pg_cron runs it (no session, no page).
      if (shop.runExpiry) runExpiry(state.shop, (order, kind, detail) => audit(null, kind, { ...detail, order }));
    }
    if (ageReplacement && state.replacement) state.replacement.expires = Date.now() - 1000;
    if (resetMfa) Object.assign(state, freshMfa());
    if (deleteFactors) for (const id of [...state.factors.keys()]) { state.factors.delete(id); state.approved.delete(id); }
    if (ageThrottle && state.throttle) state.throttle.start -= WINDOW_MS + 1000;
    Object.assign(state, rest);
    return send(response, 200, { ok: true });
  }
  if (path === '/auth/v1/.well-known/jwks.json') return send(response, 200, { keys: [jwk] });

  if (path === '/auth/v1/authorize') {
    const entry = Object.fromEntries(url.searchParams);
    state.authorize.push(entry);
    const code = randomUUID();
    state.challenges.set(code, { challenge: entry.code_challenge, provider: state.provider });
    const target = new URL(entry.redirect_to);
    target.searchParams.set('code', code);
    response.writeHead(302, { Location: target.toString() });
    return response.end();
  }

  if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
    const { auth_code: code, code_verifier: verifier } = JSON.parse(body || '{}');
    const pending = state.challenges.get(code);
    state.challenges.delete(code); // one-time code
    const computed = verifier ? createHash('sha256').update(verifier).digest('base64url') : '';
    const pkce = !!pending && computed === pending.challenge;
    state.exchanges.push({ pkce });
    if (!pkce) return send(response, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed', code: 'bad_code_verifier' });
    const user = {
      id: state.compliance.account.id, aud: 'authenticated', role: 'authenticated', email: 'reader@example.test',
      app_metadata: { provider: pending.provider, providers: [pending.provider] }, user_metadata: googleMetadata,
      identities: [], created_at: state.compliance.account.created_at,
    };
    const id = randomUUID();
    const access = token(user, id, pending.provider);
    state.sessions.set(id, { id, created: Date.now(), tokens: new Set([access]), user, revoked: false, aal: 'aal1', factor_id: null, provider: pending.provider });
    return send(response, 200, {
      access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: randomUUID(), user,
    });
  }

  if (path === '/auth/v1/user') {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 403, { code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
    return send(response, 200, userWithFactors(session.user));
  }

  // --- Supabase Auth MFA endpoints (TOTP), callable directly with any session's access token ---
  const factorPath = /^\/auth\/v1\/factors(?:\/([0-9a-f-]{36})(?:\/(challenge|verify))?)?$/.exec(path);
  if (factorPath) {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 401, { code: 'session_not_found', msg: 'invalid session' });
    const userId = session.user.id;
    const own = [...state.factors.values()].filter((factor) => factor.user_id === userId);
    const [, factorId, step] = factorPath;
    if (!factorId && request.method === 'POST') {
      const params = JSON.parse(body || '{}');
      if (params.factor_type !== 'totp') return send(response, 422, { code: 'validation_failed', msg: 'TEST ONLY: totp only' });
      // Supabase: once a factor is verified, enrolling another needs an aal2 session.
      if (own.some((factor) => factor.status === 'verified') && session.aal !== 'aal2') {
        return send(response, 403, { code: 'insufficient_aal', msg: 'AAL2 required to enroll a new factor' });
      }
      if (own.length >= 10) return send(response, 422, { code: 'too_many_enrolled_mfa_factors', msg: 'Maximum number of verified factors reached' });
      // Supabase: friendly_name is unique per user.
      if (params.friendly_name && own.some((factor) => factor.friendly_name === params.friendly_name)) {
        return send(response, 422, { code: 'mfa_factor_name_conflict', msg: 'A factor with this friendly name already exists' });
      }
      const factor = { id: randomUUID(), user_id: userId, friendly_name: params.friendly_name ?? '', factor_type: 'totp', status: 'unverified',
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(), secret: base32Secret() };
      state.factors.set(factor.id, factor);
      return send(response, 200, { id: factor.id, type: 'totp', friendly_name: factor.friendly_name, totp: {
        qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/><path d="M20 20h60v60H20zM120 20h60v60h-60zM20 120h60v60H20z" fill="#111"/><text x="100" y="140" font-size="12">TEST ONLY</text></svg>',
        secret: factor.secret, uri: `otpauth://totp/coconenne:test?secret=${factor.secret}&issuer=coconenne` } });
    }
    const factor = factorId ? state.factors.get(factorId) : undefined;
    if (!factor || factor.user_id !== userId) return send(response, 404, { code: 'mfa_factor_not_found', msg: 'Factor not found' });
    if (request.method === 'DELETE' && !step) {
      if (factor.status === 'verified' && session.aal !== 'aal2') return send(response, 403, { code: 'insufficient_aal', msg: 'AAL2 required' });
      state.rpc.push({ name: 'auth:unenroll', args: { factor: factor.id, failed: state.unenrollFail } });
      if (state.unenrollFail) return send(response, 500, { code: 'unexpected_failure', msg: 'TEST ONLY: provider unavailable' });
      state.factors.delete(factor.id);
      // Supabase: sessions that were upgraded with this factor go back to aal1 (DowngradeSessionsToAAL1).
      for (const other of state.sessions.values()) if (other.factor_id === factor.id) { other.aal = 'aal1'; other.factor_id = null; }
      return send(response, 200, { id: factor.id });
    }
    if (step === 'challenge') {
      const challenge = randomUUID();
      state.mfaChallenges.set(challenge, { factor: factor.id, expires: Date.now() + 300_000 });
      return send(response, 200, { id: challenge, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (step === 'verify') {
      const { challenge_id: challengeId, code } = JSON.parse(body || '{}');
      const challenge = state.mfaChallenges.get(challengeId);
      state.rpc.push({ name: 'auth:verify', args: { direct: request.headers['x-test-direct'] === '1' } });
      if (!challenge || challenge.factor !== factor.id || challenge.expires < Date.now()) return send(response, 422, { code: 'mfa_challenge_expired', msg: 'Challenge expired' });
      if (!verifyTotp(factor.secret, String(code))) return send(response, 422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      state.mfaChallenges.delete(challengeId);
      factor.status = 'verified';
      // Supabase: the session becomes aal2 with this factor; the user's aal1 sessions end; unverified TOTP factors are deleted.
      const live = state.sessions.get(session.id);
      live.aal = 'aal2';
      live.factor_id = factor.id;
      for (const other of state.sessions.values()) if (other.user.id === userId && other.id !== live.id && other.aal !== 'aal2') other.revoked = true;
      for (const other of [...state.factors.values()]) if (other.user_id === userId && other.status === 'unverified') state.factors.delete(other.id);
      const access = token(live.user, live.id, live.provider, 'aal2');
      live.tokens.add(access);
      return send(response, 200, { access_token: access, token_type: 'bearer', expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: randomUUID(), user: userWithFactors(live.user) });
    }
    return send(response, 405, { msg: 'method not allowed' });
  }

  if (handleClosureService({ compliance: state.compliance, sessions: state.sessions, path, request, body, send, response, audit })) return;
  if (path === '/auth/v1/logout') {
    const session = bearer(request);
    if (session) session.revoked = true;
    state.logouts.push({ scope: url.searchParams.get('scope'), revoked: !!session });
    return send(response, 204);
  }

  const signedObject = /^\/storage\/v1\/object\/sign\/paid-workbooks\/(products\/.+)$/.exec(path);
  if (signedObject && request.method === 'POST') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 403, { message: 'secret key required' });
    const tokenValue = randomUUID();
    state.signed.set(tokenValue, Date.now() + 60_000);
    return send(response, 200, { signedURL: `/object/sign/paid-workbooks/${signedObject[1]}?token=${tokenValue}` });
  }
  if (signedObject && request.method === 'GET') {
    const expires = state.signed.get(url.searchParams.get('token'));
    const bytes = storedObject(state.shop, 'paid-workbooks', signedObject[1]);
    if (!expires || expires <= Date.now() || !bytes) return send(response, 400, { message: 'invalid signature' });
    response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': bytes.length });
    return response.end(bytes);
  }
  if (path === '/storage/v1/object/sign/paid-workbooks/test/synthetic.pdf' && request.method === 'POST') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 403, { message: 'secret key required' });
    const tokenValue = randomUUID();
    const { expiresIn } = JSON.parse(body || '{}');
    state.signed.set(tokenValue, Date.now() + expiresIn * 1000);
    state.storage.push({ signed: true, expiresIn });
    return send(response, 200, { signedURL: `/object/sign/paid-workbooks/test/synthetic.pdf?token=${tokenValue}` });
  }
  if (path === '/storage/v1/object/sign/paid-workbooks/test/synthetic.pdf' && request.method === 'GET') {
    const expires = state.signed.get(url.searchParams.get('token'));
    state.storage.push({ served: !!expires && expires > Date.now(), origin: request.headers.origin ?? null });
    if (!expires || expires <= Date.now()) return send(response, 400, { message: 'invalid signature' }, { 'Access-Control-Allow-Origin': '*' });
    response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length, 'Access-Control-Allow-Origin': '*' });
    return response.end(pdf);
  }

  // TEST ONLY product covers of synthetic diaries (tests/support/diary-fixture.mjs): public product-cover objects
  // products/<id>/test-cover.svg, drawn from that product's own edition and colour; 404 for any other product.
  {
    const cover = new RegExp(`^/storage/v1/object/public/product-covers/products/([0-9a-f-]{36})/${testCoverFile.replace('.', '\\.')}$`).exec(path);
    if (cover && (request.method === 'GET' || request.method === 'HEAD')) {
      const product = state.shop.shopProducts.find((p) => p.id === cover[1] && p.cover_path === `products/${p.id}/${testCoverFile}`);
      if (!product) return send(response, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
      return response.end(request.method === 'HEAD' ? undefined : testCoverSvg(product));
    }
  }

  // Made product pictures, on a computer that has them (scripts/shop-pictures.mjs); elsewhere the storage has none.
  {
    const made = /^\/storage\/v1\/object\/public\/shop-pictures\/p\/([0-9a-f]{16}-\d+\.(avif|webp))$/.exec(path);
    if (made && request.method === 'GET') {
      // TEST ONLY: { pictures: { wait, asked: {} } } through /__control: every first request fails, a repeat comes after `wait` ms or never (null).
      if (state.pictures) {
        const { wait, asked } = state.pictures;
        asked[request.url] = (asked[request.url] ?? 0) + 1;
        if (!request.url.includes('again=')) return send(response, 503, { error: 'unavailable' });
        if (wait === null) return undefined;
        await new Promise((done) => setTimeout(done, wait));
      }
      const file = join(import.meta.dirname, '../../pictures/made', made[1]);
      if (!existsSync(file)) return send(response, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      response.writeHead(200, { 'Content-Type': `image/${made[2]}`, 'Cache-Control': 'max-age=31536000' });
      return response.end(readFileSync(file));
    }
  }

  // Public free-workbook buckets: upload (secret key only), removal (secret key only) and public reads.
  {
    const upload = /^\/storage\/v1\/object\/(free-workbooks|free-workbook-pages)\/(.+)$/.exec(path);
    if (upload && request.method === 'POST') {
      if (!/^Bearer sb_secret_mock$/.test(request.headers.authorization ?? '')) return send(response, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      const [, bucket, key] = upload;
      const type = String(request.headers['content-type'] ?? '').split(';')[0].trim();
      if (!publicBuckets[bucket].types.includes(type)) return send(response, 400, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${type} is not supported` });
      if (raw.length > publicBuckets[bucket].limit) return send(response, 400, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      const id = `${bucket}/${decodeURIComponent(key)}`;
      if (state.publicObjects.has(id) && request.headers['x-upsert'] !== 'true') return send(response, 400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      state.publicObjects.set(id, { body: Buffer.from(raw), type, cacheControl: String(request.headers['cache-control'] ?? '') });
      return send(response, 200, { Key: id, Id: randomUUID() });
    }
    const removal = /^\/storage\/v1\/object\/(free-workbooks|free-workbook-pages)$/.exec(path);
    if (removal && request.method === 'DELETE') {
      if (!/^Bearer sb_secret_mock$/.test(request.headers.authorization ?? '')) return send(response, 403, { statusCode: '403', error: 'Unauthorized', message: 'denied' });
      const { prefixes = [] } = JSON.parse(body || '{}');
      const removed = prefixes.filter((key) => state.publicObjects.delete(`${removal[1]}/${key}`)).map((name) => ({ name, bucket_id: removal[1] }));
      return send(response, 200, removed);
    }
    const read = /^\/storage\/v1\/object\/public\/(free-workbooks|free-workbook-pages)\/(.+)$/.exec(path);
    if (read && (request.method === 'GET' || request.method === 'HEAD')) {
      const object = state.publicObjects.get(`${read[1]}/${decodeURIComponent(read[2])}`);
      state.publicReads.push({ path, found: !!object });
      if (!object) return send(response, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' }, { 'Access-Control-Allow-Origin': '*' });
      const headers = { 'Content-Type': object.type, 'Content-Length': object.body.length, 'Cache-Control': object.cacheControl || 'no-cache', 'Access-Control-Allow-Origin': '*' };
      const download = url.searchParams.get('download');
      if (download !== null) headers['Content-Disposition'] = `attachment; filename="${download || read[2].split('/').pop()}"`;
      response.writeHead(200, headers);
      return response.end(request.method === 'HEAD' ? undefined : object.body);
    }
  }

  // TEST ONLY: this mock is a database before migrations 22 and 23. The site must then use the texts in the code and offer
  // no card payment. Policies and payments with the real functions are in tests/stack/payments-policies.stack.mjs.
  if (state.content && handleContentPublic({ content: state.content, path, query: url.searchParams, body, send, response })) return;
  if (path === '/rest/v1/rpc/mcp_open') return state.shop.mcp ? handleMcpPublic({ mcp: state.shop.mcp, origin: url.origin, body, send, response }) : send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' });
  if (state.sales && handleSalesPublic({ sales: state.sales, shop: state.shop, path, send, response })) return;
  if (/^\/rest\/v1\/rpc\/(content_public|content_schedule|media_public|media_object|external_sale|external_listings|sale_controls|search_settings|site_public)$/.test(path)) return send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' });
  if (/^\/rest\/v1\/rpc\/(policy_page|policy_index|legal_status|card_option|app_page|app_index)$/.test(path)) return send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' });

  // Storefront language publication for everyone (public.storefront_locale_publication(); PostgREST answers GET for a
  // stable function). The storefront calls it with the publishable key only.
  if (path === '/rest/v1/rpc/storefront_locale_publication' && ['GET', 'POST'].includes(request.method)) {
    state.localeReads += 1;
    if (state.localesMode === 'error') return send(response, 500, { code: 'XX000', message: 'TEST ONLY publication read failure' });
    if (state.localesMode === 'missing') return send(response, 404, { code: 'PGRST202', message: 'Could not find the function public.storefront_locale_publication without parameters in the schema cache' });
    if (state.localesMode === 'malformed') return send(response, 200, { en: true });
    return send(response, 200, [...state.locales.values()].sort((a, b) => a.locale.localeCompare(b.locale)).map(({ locale, published }) => ({ locale, published })));
  }

  // Like RLS for anon: published products are readable without a session.
  // TEST ONLY rows (synthetic slugs/prices) are set through /__control.
  const downloadConsent = state.consent;
  if (handlePublic({ shop: state.shop, path, request, url, body, raw, send, response, legacyProducts: state.products, downloadConsent })) return;
  if (path === '/rest/v1/products' && request.method === 'GET' && url.searchParams.get('slug')?.startsWith('eq.') && bearerIsOperator(request) && url.searchParams.get('select') === 'title,description') {
    const found = state.shop.shopProducts.find((p) => `eq.${p.slug}` === url.searchParams.get('slug'));
    return send(response, 200, (request.headers.accept ?? '').includes('vnd.pgrst.object') ? found ?? null : found ? [found] : []);
  }
  if (path === '/rest/v1/products' && request.method === 'GET' && !bearerIsOperator(request)) {
    return send(response, 200, [...state.products, ...state.shop.shopProducts.filter((p) => p.status === 'published').map(({ asset, verified, ...p }) => p)]);
  }
  // Active consent texts are readable by anon and authenticated (grant + policy); filtered by kind.
  if (path === '/rest/v1/consent_documents' && request.method === 'GET') {
    // RLS: drafts are readable by operators only; customers read active and retired versions (filters: kind, status, id).
    const docs = [...(state.consent ? [{ ...consentDoc, status: 'active' }] : []), ...noticeDocs(state.shop)]
      .filter((doc) => doc.status !== 'draft' || bearerIsOperator(request))
      .filter((doc) => ['kind', 'status', 'id'].every((key) => !url.searchParams.get(key) || url.searchParams.get(key) === `eq.${doc[key]}`))
      .map(({ id, kind, title, body, body_sha256, activated_at = null }) => ({ id, kind, title, body, body_sha256, activated_at }));
    const single = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    return send(response, 200, single ? docs[0] ?? null : docs);
  }

  // Secret-key-only attempt counter (service_role in SQL), called with the verified user and session.
  if (path === '/rest/v1/rpc/studio_mfa_attempt') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied for function studio_mfa_attempt' });
    const { p_user: user, p_session: sessionId } = JSON.parse(body || '{}');
    state.rpc.push({ name: 'studio_mfa_attempt', args: { user } });
    if (!state.grant || state.grant.revoked) return send(response, 400, { code: 'P0001', message: 'CN_ADMIN_REQUIRED' });
    const live = state.sessions.get(sessionId);
    if (!live || live.revoked || live.user.id !== user) return send(response, 400, { code: 'P0001', message: 'CN_MFA_SESSION_INVALID' });
    const now = Date.now();
    if (!state.throttle || state.throttle.start <= now - WINDOW_MS) state.throttle = { start: now, attempts: 0 };
    state.throttle.attempts += 1;
    const used = state.throttle.attempts;
    if (used > MAX_ATTEMPTS) {
      audit(user, 'studio_mfa_locked', { attempt: used });
      return send(response, 200, { allowed: false, retry_after: new Date(state.throttle.start + WINDOW_MS).toISOString() });
    }
    audit(user, 'studio_mfa_attempt', { attempt: used });
    return send(response, 200, { allowed: true, attempt: used, remaining: MAX_ATTEMPTS - used });
  }

  // Secret-key-only function (granted to service_role alone in SQL).
  if (path === '/rest/v1/rpc/studio_mfa_register') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied for function studio_mfa_register' });
    const { p_user: user, p_session: sessionId, p_factor: factorId } = JSON.parse(body || '{}');
    state.rpc.push({ name: 'studio_mfa_register', args: { user, factor: factorId } });
    const fail = (code) => send(response, 400, { code: 'P0001', message: code });
    if (!state.grant || state.grant.revoked) return fail('CN_ADMIN_REQUIRED');
    const target = state.sessions.get(sessionId);
    if (!target || target.revoked || target.user.id !== user || target.aal !== 'aal2' || target.factor_id !== factorId) return fail('CN_MFA_SESSION_INVALID');
    const factor = state.factors.get(factorId);
    if (!factor || factor.user_id !== user || factor.status !== 'verified') return fail('CN_MFA_FACTOR_INVALID');
    let fresh = false;
    if (state.revoked.has(factorId)) return fail('CN_MFA_FACTOR_INVALID'); // a revoked approval is never restored
    if (!state.approved.has(factorId)) {
      expireReplacement(user);
      const r = state.replacement;
      const via = r && r.stage === 'removed' && r.session === sessionId && r.expires > Date.now() && Date.parse(factor.created_at) >= r.created ? r : null;
      if (!via && (!state.grant.enroll_until || Date.parse(state.grant.enroll_until) <= Date.now())) return fail('CN_ENROLL_CLOSED');
      if (state.approved.size >= 2) return fail('CN_MFA_FACTOR_LIMIT');
      if (via) {
        via.stage = 'completed'; via.new_factor = factorId; state.replacement = null;
        audit(user, 'studio_mfa_replacement_completed', { replacement: via.id, factor: factorId, replaced: via.target });
      }
      state.approved.add(factorId);
      state.approvedAt.set(factorId, new Date().toISOString());
      fresh = true;
      audit(user, 'studio_mfa_factor_approved', { factor: factorId });
    }
    state.registered.set(sessionId, { factor: factorId, at: Date.now() });
    if (state.throttle) state.throttle.attempts = 0;
    audit(user, 'studio_mfa_verified', { factor: factorId, new_factor: fresh });
    return send(response, 200, null);
  }

  // Secret-key-only (service_role in SQL): binds a replacement to the session freshly verified with the kept factor.
  if (path === '/rest/v1/rpc/studio_replacement_begin') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied for function studio_replacement_begin' });
    const { p_user: user, p_session: sessionId, p_retained: retained, p_target: target } = JSON.parse(body || '{}');
    state.rpc.push({ name: 'studio_replacement_begin', args: { user, retained, target } });
    const fail = (code) => send(response, 400, { code: 'P0001', message: code });
    if (!state.grant || state.grant.revoked) return fail('CN_ADMIN_REQUIRED');
    const live = state.sessions.get(sessionId);
    if (!live || live.revoked || live.user.id !== user || live.aal !== 'aal2' || live.factor_id !== retained) return fail('CN_MFA_SESSION_INVALID');
    if (!state.registered.has(sessionId)) return fail('CN_ADMIN_REQUIRED');
    if (retained === target) return fail('CN_REPLACE_SAME');
    const usable = (id) => state.approved.has(id) && state.factors.get(id)?.status === 'verified' && state.factors.get(id)?.user_id === user;
    if (!usable(retained) || !state.approved.has(target)) return fail('CN_MFA_FACTOR_INVALID');
    expireReplacement(user);
    if (state.replacement) return fail('CN_REPLACE_OPEN');
    const id = randomUUID();
    state.replacement = { id, user, session: sessionId, retained, target, stage: 'verified', created: Date.now(), expires: Date.now() + 15 * 60_000, new_factor: null };
    state.registered.set(sessionId, { factor: retained, at: Date.now() });
    if (state.throttle) state.throttle.attempts = 0;
    audit(user, 'studio_mfa_replacement_started', { replacement: id, retained, target });
    return send(response, 200, id);
  }

  if (path.startsWith('/rest/v1/')) {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 401, { message: 'JWT invalid' });
    const operator = isAdmin(session);
    const closed = closureOf(state.compliance, session.user.id);
    if (path === '/rest/v1/rpc/studio_access' && closed) return send(response, 200, { granted: false });
    if (handleCompliance({ compliance: state.compliance, shop: state.shop, sessions: state.sessions, grant: state.grant, path, body, send, response, session, operator, audit })) {
      if (path.startsWith('/rest/v1/rpc/')) state.rpc.push({ name: path.slice('/rest/v1/rpc/'.length), args: JSON.parse(body || '{}') });
      return;
    }
    if (state.content && handleContentStudio({ content: state.content, session, operator, path, body, send, response, audit })) return;
    if (state.sales && handleSalesSession({ sales: state.sales, shop: state.shop, session, operator, path, body, send, response, audit })) return;
    const mcpName = /^\/rest\/v1\/rpc\/(studio_mcp\w*)$/.exec(path)?.[1];
    if (mcpName) return state.shop.mcp ? handleMcpStudio({ mcp: state.shop.mcp, origin: url.origin, name: mcpName, body, operator, send, response, audit: (kind, detail) => audit(session.user.id, kind, detail) }) : send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' });
    if (path === '/rest/v1/rpc/is_admin') return send(response, 200, operator);
    if (handleSession({ shop: state.shop, path, request, url, body, send, response, session, operator, downloadConsent: state.consent,
      legacyProducts: state.products, holidays: state.compliance.holidays, audit, record: (name, args) => state.rpc.push({ name, args }) })) return;
    if (path === '/rest/v1/rpc/studio_access') {
      state.rpc.push({ name: 'studio_access', args: {} });
      if (state.accessError) return send(response, 500, { code: 'XX000', message: 'TEST ONLY access failure' });
      if (!state.grant || state.grant.revoked) return send(response, 200, { granted: false });
      const userId = session.user.id;
      const approved = [...state.approved].filter((id) => state.factors.get(id)?.status === 'verified');
      const unapproved = [...state.factors.values()].filter((factor) => factor.user_id === userId && factor.status === 'verified' && !state.approved.has(factor.id)).length;
      const t = state.throttle;
      const locked = t && t.attempts >= MAX_ATTEMPTS && t.start > Date.now() - WINDOW_MS ? new Date(t.start + WINDOW_MS).toISOString() : null;
      if (!operator && session.claims.aal === 'aal2' && !state.audit.some((row) => row.kind === 'studio_unregistered_aal2' && row.detail.session === session.id)) {
        audit(userId, 'studio_unregistered_aal2', { session: session.id });
      }
      const factors = approved.map((id) => ({ id, label: state.labels.get(id) ?? (state.factors.get(id).friendly_name || '인증 앱'),
        approved_at: state.approvedAt.get(id) }));
      if (operator) expireReplacement(userId);
      const r = state.replacement;
      const revokedFactors = [...state.revoked].filter(([id]) => state.factors.has(id))
        .map(([id, at]) => ({ id, label: state.labels.get(id) ?? (state.factors.get(id).friendly_name || '인증 앱'), revoked_at: at }));
      return send(response, 200, { granted: true, admin: operator, factors,
        enroll_open: !!state.grant.enroll_until && Date.parse(state.grant.enroll_until) > Date.now(),
        enroll_until: state.grant.enroll_until, approved_factors: approved, unapproved_factors: unapproved, locked_until: locked,
        revoked_factors: revokedFactors,
        replacement: r ? { id: r.id, stage: r.stage, retained: r.retained, target: r.target, expires_at: new Date(r.expires).toISOString(),
          this_session: r.session === session.id, can_enroll: r.stage === 'removed' && r.session === session.id && r.expires > Date.now() } : null });
    }

    // Replacement steps (authenticated, re-checked like SQL): the operator's own open row, in the session
    // that started it, still upgraded with the kept factor. Revoke and removed are idempotent.
    const replacementRpc = /^\/rest\/v1\/rpc\/(studio_replacement_(?:revoke|removed|cancel)|studio_revoked_factor_removed)$/.exec(path);
    if (replacementRpc) {
      const name = replacementRpc[1];
      const args = JSON.parse(body || '{}');
      state.rpc.push({ name, args });
      const fail = (code) => send(response, 400, { code: 'P0001', message: code });
      if (!operator) return fail('CN_ADMIN_REQUIRED');
      const userId = session.user.id;
      if (name === 'studio_revoked_factor_removed') {
        if (!state.revoked.has(args.p_factor) || state.factors.has(args.p_factor)) return fail('CN_REPLACE_FACTOR_PRESENT');
        audit(userId, 'studio_mfa_factor_unenrolled', { factor: args.p_factor });
        return send(response, 200, null);
      }
      const r = state.replacement;
      if (!r || r.id !== args.p_id || r.user !== userId) return name === 'studio_replacement_cancel' ? send(response, 200, null) : fail('CN_REPLACE_NOT_FOUND');
      if (r.session !== session.id || session.factor_id !== r.retained) return fail('CN_REPLACE_SESSION');
      if (name === 'studio_replacement_cancel') {
        audit(userId, 'studio_mfa_replacement_cancelled', { replacement: r.id, stage: r.stage });
        state.replacement = null;
        return send(response, 200, null);
      }
      if (name === 'studio_replacement_revoke') {
        if (r.stage === 'revoked' || r.stage === 'removed') return send(response, 200, r.stage);
        if (r.expires <= Date.now()) { expireReplacement(userId); return fail('CN_REPLACE_EXPIRED'); }
        if (!state.approved.has(r.retained) || state.factors.get(r.retained)?.status !== 'verified') return fail('CN_MFA_FACTOR_INVALID');
        state.approved.delete(r.target);
        state.revoked.set(r.target, new Date().toISOString());
        for (const [id, entry] of [...state.registered]) if (entry.factor === r.target) state.registered.delete(id);
        audit(userId, 'studio_mfa_factor_revoked', { replacement: r.id, factor: r.target });
        if (state.factors.has(r.target)) r.stage = 'revoked';
        else { r.stage = 'removed'; audit(userId, 'studio_mfa_factor_unenrolled', { replacement: r.id, factor: r.target }); }
        return send(response, 200, r.stage);
      }
      // studio_replacement_removed
      if (r.stage === 'removed') return send(response, 200, null);
      if (r.stage !== 'revoked') return fail('CN_REPLACE_CLOSED');
      if (state.factors.has(r.target)) return fail('CN_REPLACE_FACTOR_PRESENT');
      r.stage = 'removed';
      audit(userId, 'studio_mfa_factor_unenrolled', { replacement: r.id, factor: r.target });
      return send(response, 200, null);
    }

    if (path === '/rest/v1/rpc/studio_factor_rename') {
      const { p_factor: factorId, p_label: raw } = JSON.parse(body || '{}');
      state.rpc.push({ name: 'studio_factor_rename', args: { factor: factorId } });
      const fail = (code) => send(response, 400, { code: 'P0001', message: code });
      if (!operator) return fail('CN_ADMIN_REQUIRED');
      const label = String(raw ?? '').trim();
      if (!label || [...label].length > 40 || /\p{Cc}/u.test(label)) return fail('CN_LABEL_INVALID');
      const factor = state.factors.get(factorId);
      if (!factor || factor.user_id !== session.user.id || factor.status !== 'verified' || !state.approved.has(factorId)) return fail('CN_MFA_FACTOR_INVALID');
      const display = (id) => state.labels.get(id) ?? (state.factors.get(id)?.friendly_name || '인증 앱');
      if ([...state.approved].some((id) => id !== factorId && display(id).toLowerCase() === label.toLowerCase())) return fail('CN_LABEL_TAKEN');
      state.labels.set(factorId, label);
      audit(session.user.id, 'studio_mfa_factor_renamed', { factor: factorId });
      return send(response, 200, null);
    }
    // Dashboard aggregates (public.studio_metrics): operator only, like the SQL; empty synthetic shape.
    if (path === '/rest/v1/rpc/studio_metrics') {
      const args = JSON.parse(body || '{}');
      state.rpc.push({ name: 'studio_metrics', args });
      if (!operator) return send(response, 400, { code: 'P0001', message: 'CN_ADMIN_REQUIRED' });
      if (state.metricsFail) return send(response, 404, { code: 'PGRST202', message: 'Could not find the function public.studio_metrics' });
      const days = [];
      for (let day = args.p_from; day <= args.p_to; day = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) days.push(day);
      // TEST ONLY: `metricsPatch` (set through /__control) merges synthetic large figures into the top-level sections,
      // for layout checks with realistic-length amounts. Absent by default, so every existing test sees the empty shape.
      const patch = state.metricsPatch ?? {};
      const refundQueue = state.shop.shopOrders.filter((o) => o.status === 'refund_requested' && (!args.p_product || state.shop.shopProducts.find((p) => p.slug === args.p_product)?.id === o.product_id));
      const merged = (result) => Object.fromEntries(Object.entries(result).map(([key, value]) =>
        [key, patch[key] && value && typeof value === 'object' && !Array.isArray(value) ? { ...value, ...patch[key] } : value]));
      return send(response, 200, merged({
        version: 1, timezone: 'Asia/Seoul', generated_at: new Date().toISOString(),
        range: { from: args.p_from, to: args.p_to, start: `${args.p_from}T00:00:00+09:00`, end: null, product: args.p_product ?? null },
        // Refund queue from the same synthetic orders as the refund list and cards (status refund_requested ⇔ one active request).
        queue: { awaiting_payment: 0, awaiting_oldest: null, refund_requested: refundQueue.length,
          refund_oldest: refundQueue.map((o) => o.refund_requested_at ?? o.paid_at ?? o.created_at).sort()[0] ?? null, download_unresolved: 0, download_oldest: null },
        payments: { count: 0, amount_krw: 0, now_refund_requested: 0, wait_median_seconds: null, wait_max_seconds: null, daily: days.map((day) => ({ day, count: 0, amount_krw: 0 })) },
        orders: { created: 0, awaiting_payment: 0, paid: 0, cancelled: 0, refund_requested: refundQueue.length, paid_rate: null },
        downloads: { total: 0, verified: 0, verified_orders: 0, failed: 0, ambiguous: 0, expired_unstarted: 0, expired_transfer: 0, pending: 0, success_rate: null,
          daily: days.map((day) => ({ day, verified: 0, unverified: 0, pending: 0 })) },
        notices: { purchase: (({ id, activated_at } = activePurchaseDoc(state.shop) ?? {}) => id ? { id, activated_at } : null)(),
          download: state.consent ? { id: consentDoc.id, activated_at: new Date().toISOString() } : null },
        products: state.shop.shopProducts.map((p) => ({ slug: p.slug, title: p.title, status: p.status, price_krw: p.price_krw, has_asset: !!p.asset,
          asset_version_id: p.asset?.id ?? null, asset_check: p.asset && (p.verified || state.shop.verifications.some((v) => v.asset_version_id === p.asset.id)) ? { ok: p.verified, checked_at: new Date().toISOString() } : null,
          orders_created: state.shop.shopOrders.filter((o) => o.product_id === p.id).length, confirmed_count: state.shop.shopOrders.filter((o) => o.product_id === p.id && o.status === 'paid').length,
          confirmed_krw: state.shop.shopOrders.filter((o) => o.product_id === p.id && o.status === 'paid').reduce((sum, o) => sum + o.price_krw, 0), verified_downloads: 0 })),
        recent_orders: [],
      }));
    }
    // Who downloaded and how often (public.studio_download_attempts / studio_download_customers, migration 15): operator
    // only, same filters and counting as the SQL, over the synthetic state.downloadAttempts (TEST ONLY identities).
    if (['/rest/v1/rpc/studio_download_attempts', '/rest/v1/rpc/studio_download_customers', '/rest/v1/rpc/studio_download_activity'].includes(path)) {
      const args = JSON.parse(body || '{}');
      const name = path.slice('/rest/v1/rpc/'.length);
      state.rpc.push({ name, args });
      if (state.downloadsMissing) return send(response, 404, { code: 'PGRST202', message: `Could not find the function public.${name}` });
      if (!operator) return send(response, 400, { code: '42501', message: 'CN_ADMIN_REQUIRED' });
      const start = Date.parse(`${args.p_from}T00:00:00+09:00`);
      const end = Date.parse(`${args.p_to}T00:00:00+09:00`) + 86_400_000;
      const needle = String(args.p_search ?? '').trim().toLowerCase();
      const now = Date.now();
      const result = (a) => (a.state === 'receipt_verified' ? 'verified'
        : ['issued', 'transferring'].includes(a.state) && Date.parse(a.expires_at) > now ? 'pending' : 'unverified');
      const scope = (customer) => state.downloadAttempts.filter((a) => Date.parse(a.created_at) >= start && Date.parse(a.created_at) < end
        && (!args.p_product || a.product === args.p_product) && (!customer || a.customer.id === customer)
        && (!args.p_result || result(a) === args.p_result)
        && (!needle || [a.order_number, a.customer.name, a.customer.email].some((v) => v?.toLowerCase().includes(needle))));
      if (name === 'studio_download_activity') {
        const scoped = scope(args.p_customer);
        const events = [];
        for (const a of scoped) {
          const { product, ...base } = a;
          const row = { attempt_id: a.id, order_number: a.order_number, title: a.title, state: a.state, expires_at: a.expires_at, customer: a.customer };
          events.push({ ...row, kind: 'request', rank: 1, id: a.id, at: a.created_at });
          if (a.state === 'receipt_verified' && a.received_at) events.push({ ...row, kind: 'receipt', rank: 2, id: a.id, at: a.received_at });
          for (const e of state.downloadSaves.filter((x) => x.attempt_id === a.id)) events.push({ ...row, kind: 'save', rank: 3, id: e.id, at: e.reported_at });
          void base;
        }
        const dir = args.p_ascending === false ? -1 : 1;
        events.sort((x, y) => dir * (x.at.localeCompare(y.at) || x.rank - y.rank || x.id.localeCompare(y.id)));
        const count = (kind) => events.filter((e) => e.kind === kind).length;
        return send(response, 200, { total: events.length, counts: { events: events.length, requests: count('request'), receipts: count('receipt'), saves: count('save') },
          saves_since: state.downloadSaves.map((e) => e.reported_at).sort()[0] ?? null,
          rows: events.slice(args.p_offset, args.p_offset + args.p_limit).map(({ rank, ...e }) => e) });
      }
      if (name === 'studio_download_attempts') {
        const rows = scope(args.p_customer).sort((x, y) => (args.p_ascending ? 1 : -1) * (x.created_at.localeCompare(y.created_at) || x.id.localeCompare(y.id)));
        return send(response, 200, { total: rows.length, rows: rows.slice(args.p_offset, args.p_offset + args.p_limit)
          .map(({ product, ...row }) => row) });
      }
      const rows = scope(null);
      const groups = new Map();
      for (const a of rows) groups.set(a.customer.id, [...(groups.get(a.customer.id) ?? []), a]);
      const customers = [...groups.values()].map((mine) => ({ ...mine[0].customer, orders: new Set(mine.map((a) => a.order_number)).size, attempts: mine.length,
        verified: mine.filter((a) => a.state === 'receipt_verified').length,
        last_received_at: mine.map((a) => a.received_at).filter(Boolean).sort().at(-1) ?? null, last_attempt_at: mine.map((a) => a.created_at).sort().at(-1) }))
        .sort((x, y) => y.last_attempt_at.localeCompare(x.last_attempt_at) || x.id.localeCompare(y.id));
      return send(response, 200, { total: customers.length, rows: customers.slice(args.p_offset, args.p_offset + args.p_limit), totals: {
        customers: customers.length, orders: new Set(rows.map((a) => a.order_number)).size, attempts: rows.length, verified: rows.filter((a) => a.state === 'receipt_verified').length } });
    }
    if (path === '/rest/v1/audit_events' && request.method === 'GET') {
      // PostgREST shape: ?kind=eq.…, ?order=id.desc|asc, ?offset=&limit=, and with Prefer: count=exact a Content-Range total.
      const kind = url.searchParams.get('kind')?.replace(/^eq\./, '');
      const rows = operator ? state.audit.filter((row) => !kind || row.kind === kind) : [];
      if (!/\bid\.asc\b/.test(url.searchParams.get('order') ?? '')) rows.reverse();
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 200);
      const page = rows.slice(offset, offset + limit);
      const range = page.length ? `${offset}-${offset + page.length - 1}/${rows.length}` : `*/${rows.length}`;
      return send(response, 200, page, { 'Content-Range': range });
    }
    // Studio → 설정 → 언어 관리 (migration 17): same contract as public.studio_storefront_locales() and
    // public.studio_storefront_locale_set(text, boolean, integer); the PGlite/PostgreSQL tests own the SQL.
    if (path === '/rest/v1/rpc/studio_storefront_locales' || path === '/rest/v1/rpc/studio_storefront_locale_set') {
      const args = JSON.parse(body || '{}');
      const name = path.slice('/rest/v1/rpc/'.length);
      state.rpc.push({ name, args });
      const fail = (code) => send(response, 400, { code: 'P0001', message: code });
      if (state.localesMode === 'missing') return send(response, 404, { code: 'PGRST202', message: `Could not find the function public.${name}` });
      if (!operator) return send(response, 403, { code: '42501', message: 'CN_ADMIN_REQUIRED' });
      const user = session.user;
      const by = (row) => row.updated_by && { id: row.updated_by.id, name: row.updated_by.name, email: row.updated_by.email };
      if (name === 'studio_storefront_locales') {
        return send(response, 200, [...state.locales.values()].sort((a, b) => a.locale.localeCompare(b.locale))
          .map((row) => ({ locale: row.locale, published: row.published, revision: row.revision, updated_at: row.updated_at, updated_by: by(row) })));
      }
      const { p_locale: locale, p_published: published, p_revision: revision } = args;
      if (typeof locale !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(locale) || typeof published !== 'boolean' || !Number.isInteger(revision) || revision < 0) return fail('CN_LOCALE_INVALID');
      if (locale === 'ko') return fail('CN_LOCALE_DEFAULT');
      const current = state.locales.get(locale) ?? { locale, published: false, revision: 0, updated_at: new Date().toISOString(), updated_by: null };
      if (revision !== current.revision) return fail('CN_LOCALE_STALE');
      if (current.published === published) return send(response, 200, { locale, published, revision: current.revision, changed: false });
      const next = { locale, published, revision: current.revision + 1, updated_at: new Date().toISOString(),
        updated_by: { id: user.id, name: user.user_metadata?.full_name ?? null, email: user.email ?? null } };
      state.locales.set(locale, next);
      audit(user.id, published ? 'locale_published' : 'locale_unpublished', { locale, before: current.published, after: published, revision: next.revision });
      return send(response, 200, { locale, published, revision: next.revision, changed: true });
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      const args = JSON.parse(body || '{}');
      const name = path.slice('/rest/v1/rpc/'.length);
      state.rpc.push({ name, args });
      // Operator functions re-check is_admin() in SQL (CN_ADMIN_REQUIRED); mirror that here.
      if (['confirm_payment', 'set_product_status', 'record_asset_verification'].includes(name)) {
        return operator ? send(response, 200, null) : send(response, 400, { code: 'P0001', message: 'CN_ADMIN_REQUIRED' });
      }
      if (name === 'issue_download') {
        if (args.p_consent_document !== consentDoc.id) return send(response, 400, { message: 'CN_CONSENT_INVALID' });
        return send(response, 200, '7f1e2d3c-4b5a-4968-8776-655443322110');
      }
      if (name === 'begin_download') return send(response, 200, [{ object_path: 'test/synthetic.pdf', byte_length: pdf.length, sha256: pdfSha, expires_at: new Date(Date.now() + 300_000).toISOString() }]);
      if (name === 'finish_download') return send(response, 200, args.p_bytes === pdf.length && args.p_digest === pdfSha && !args.p_failed);
      // PDF 저장 click report (public.record_download_save): the mock's one issued attempt only; a retried event id once.
      if (name === 'record_download_save') {
        if (state.saveFail) return send(response, 500, { code: 'XX000', message: 'TEST ONLY save report failure' });
        if (args.p_attempt !== '7f1e2d3c-4b5a-4968-8776-655443322110') return send(response, 400, { code: 'P0001', message: 'CN_ATTEMPT_NOT_FOUND' });
        if (!state.downloadSaves.some((e) => e.attempt_id === args.p_attempt && e.client_event === args.p_event)) {
          state.downloadSaves.push({ id: randomUUID(), attempt_id: args.p_attempt, client_event: args.p_event, reported_at: new Date().toISOString() });
        }
        return send(response, 200, true);
      }
      return send(response, 404, { code: 'PGRST202', message: 'Could not find the function (TEST ONLY)' });
    }
    if (path === '/rest/v1/orders' && state.withOrder) return send(response, 200, [order()]);
    return send(response, 200, []);
  }

  send(response, 404, { error: 'not found' });
});
server.on('connect', (request, socket) => { state.refused.push(request.url); socket.on('error', () => {}); socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n'); });
server.listen(port, '127.0.0.1');

// Like private.studio_replacements_expire: an open row past its deadline closes, except one whose old
// factor was already revoked (stage 'revoked' stays until the provider removal is confirmed).
function expireReplacement(user) {
  const r = state.replacement;
  if (r && r.user === user && (r.stage === 'verified' || r.stage === 'removed') && r.expires <= Date.now()) {
    audit(user, 'studio_mfa_replacement_expired', { replacement: r.id, stage: r.stage });
    state.replacement = null;
  }
}

function userWithFactors(user) {
  const factors = [...state.factors.values()].filter((factor) => factor.user_id === user.id)
    .map(({ secret, ...factor }) => factor);
  return { ...user, factors };
}

// Same rule as public.is_admin(): grant, aal2 token and aal2 session upgraded with an approved
// verified factor, registered by the app within 12 hours.
/** Whether this request's bearer token is a full operator session (products GET then goes to the session handler). */
function bearerIsOperator(request) {
  const session = bearer(request);
  return !!session && !session.revoked && isAdmin(session);
}

function isAdmin(session) {
  if (!state.grant || state.grant.revoked || session.claims?.aal !== 'aal2' || session.aal !== 'aal2') return false;
  const registration = state.registered.get(session.id);
  return !!registration && registration.factor === session.factor_id && registration.at > Date.now() - 12 * 3600 * 1000
    && state.approved.has(session.factor_id) && state.factors.get(session.factor_id)?.status === 'verified';
}
