// Visitor analytics (DEC-050): the deny-by-default tracker filter, configuration parsing and the
// server-side Umami reader (ranges, parsing, failures, secret handling). Browser coverage: ANALYTICS-01.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRange } from '../lib/admin/range.ts';
import { countablePath, readerConfigFrom, sanitizeAnalyticsPayload, trackingConfigFrom } from '../lib/analytics/policy.ts';
import { fetchVisitorAnalytics, share, umamiWindow } from '../lib/analytics/umami.ts';
import { visitorFixture } from '../lib/demo/visitor-fixtures.ts';
import { issues } from '../lib/catalog.ts';

const site = 'https://coconenne.net';
const website = '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f';
const base = { website, hostname: 'coconenne.net', screen: '1440x900', language: 'ko-KR', title: '내 서재 · 주문 CN-261211-ABCD', tag: 'x', id: 'user-123' };

test('Countable pages: only the public catalog pages; everything private is excluded', () => {
  for (const path of ['/', '/books', '/free-workbook', '/fonts/fumiune', ...issues.map((issue) => `/books/${issue.slug}`)]) {
    assert.equal(countablePath(path), path, path);
  }
  assert.equal(countablePath('/books/'), '/books');
  assert.equal(countablePath('/books?email=a@b.c'), '/books');
  for (const path of ['/studio', '/studio/analytics', '/studio/mfa', '/admin', '/demo/studio/populated', '/demo/books', '/login', '/auth/callback', '/auth/logout',
    '/library', '/library/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c/history', '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c', '/api/downloads', '/samples',
    '/books/bimoji-monthly-13', '/books/not-real', '//evil.example/books', 'books', '']) {
    assert.equal(countablePath(path), null, path);
  }
});

test('Payload filter: rebuilt from an allowlist; queries, titles, ids, emails, tokens and form values never pass', () => {
  const page = sanitizeAnalyticsPayload('event', { ...base, url: `${site}/books?email=reader@example.test&token=eyJabc.def.ghi#order=1`, referrer: 'https://www.google.com/search?q=reader%40example.test' }, site);
  assert.deepEqual(page, { website, hostname: 'coconenne.net', url: `${site}/books`, screen: '1440x900', language: 'ko-KR', referrer: 'https://www.google.com' });
  // Private pages and other sites are cancelled outright.
  for (const url of [`${site}/library`, `${site}/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c`, `${site}/studio/analytics`, `${site}/login?next=%2Flibrary`, 'https://other.example/books', '/demo/studio']) {
    assert.equal(sanitizeAnalyticsPayload('event', { ...base, url }, site), null, url);
  }
  // Same-site referrers (possibly private pages) are dropped; odd schemes too.
  assert.equal(sanitizeAnalyticsPayload('event', { ...base, url: `${site}/`, referrer: `${site}/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c` }, site)?.referrer, undefined);
  assert.equal(sanitizeAnalyticsPayload('event', { ...base, url: `${site}/`, referrer: 'javascript:alert(1)' }, site)?.referrer, undefined);
  // Only "event" payloads: identify (user identification), performance and error capture are cancelled.
  for (const type of ['identify', 'performance', 'error', undefined]) assert.equal(sanitizeAnalyticsPayload(type, { ...base, url: `${site}/` }, site), null);
  // Custom events: only the allowlisted name, only the allowed placement value.
  assert.deepEqual(sanitizeAnalyticsPayload('event', { ...base, url: `${site}/free-workbook`, name: 'free_pdf_click', data: { placement: 'top', email: 'reader@example.test', order: 'CN-1' } }, site),
    { website, hostname: 'coconenne.net', url: `${site}/free-workbook`, screen: '1440x900', language: 'ko-KR', name: 'free_pdf_click', data: { placement: 'top' } });
  assert.equal(sanitizeAnalyticsPayload('event', { ...base, url: `${site}/free-workbook`, name: 'free_pdf_click', data: { placement: 'reader@example.test' } }, site)?.data, undefined);
  for (const name of ['download_completed', 'signup', 'reader@example.test']) assert.equal(sanitizeAnalyticsPayload('event', { ...base, url: `${site}/`, name }, site), null, name);
  // A malformed website id or language never passes through.
  assert.equal(sanitizeAnalyticsPayload('event', { ...base, website: 'not-a-uuid', url: `${site}/` }, site), null);
  assert.equal(sanitizeAnalyticsPayload('event', { ...base, language: 'reader@example.test', url: `${site}/` }, site)?.language, undefined);
  const serialized = JSON.stringify(page);
  for (const secret of ['reader', 'eyJ', 'token', 'order', 'CN-261211', 'user-123', '내 서재']) assert.ok(!serialized.includes(secret), secret);
});

test('Configuration: collection and reading are off unless explicitly and validly configured', () => {
  assert.equal(trackingConfigFrom({}), null);
  const env = { COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_SCRIPT_URL: 'https://cloud.umami.is/script.js', UMAMI_WEBSITE_ID: website };
  assert.deepEqual(trackingConfigFrom(env), { scriptUrl: 'https://cloud.umami.is/script.js', websiteId: website, hostUrl: null });
  assert.equal(trackingConfigFrom({ ...env, COCONENNE_ANALYTICS_TRACKING: 'true' }), null);
  assert.equal(trackingConfigFrom({ ...env, UMAMI_SCRIPT_URL: 'http://cdn.example/script.js' }), null);
  assert.equal(trackingConfigFrom({ ...env, UMAMI_WEBSITE_ID: 'abc' }), null);
  assert.equal(trackingConfigFrom({ ...env, UMAMI_HOST_URL: 'ftp://x' }), null);
  assert.equal(trackingConfigFrom({ ...env, UMAMI_SCRIPT_URL: 'http://127.0.0.1:54329/umami/script.js', UMAMI_HOST_URL: 'http://127.0.0.1:54329/umami/' })?.hostUrl, 'http://127.0.0.1:54329/umami');
  assert.equal(readerConfigFrom({}), null);
  assert.equal(readerConfigFrom({ UMAMI_API_URL: 'https://api.umami.is/v1', UMAMI_API_KEY: 'short', UMAMI_WEBSITE_ID: website }), null);
  assert.equal(readerConfigFrom({ UMAMI_API_URL: 'https://user:pw@api.umami.is/v1', UMAMI_API_KEY: 'api_key_123456', UMAMI_WEBSITE_ID: website }), null);
  assert.deepEqual(readerConfigFrom({ UMAMI_API_URL: 'https://api.umami.is/v1/', UMAMI_API_KEY: 'api_key_123456', UMAMI_WEBSITE_ID: website }),
    { apiUrl: 'https://api.umami.is/v1', apiKey: 'api_key_123456', websiteId: website });
});

const config = { apiUrl: 'https://api.umami.is/v1', apiKey: 'api_key_SECRET_123', websiteId: website };
const range = parseRange({ from: '2026-12-01', to: '2026-12-03' });
const replies = (overrides: Record<string, unknown> = {}) => ({
  stats: { pageviews: 120, visitors: 50, visits: 64, bounces: 20, totaltime: 999 },
  pageviews: { pageviews: [{ x: '2026-12-01 00:00:00', y: 70 }, { x: '2026-12-03 00:00:00', y: 50 }], sessions: [{ x: '2026-12-01 00:00:00', y: 30 }] },
  country: [{ x: 'KR', y: 30 }, { x: 'JP', y: 12 }, { x: null, y: 3 }],
  referrer: [{ x: 'www.google.com', y: 9 }],
  path: [{ x: '/', y: 60 }, { x: '/books', y: 40 }],
  device: [{ x: 'mobile', y: 31 }],
  event: [{ x: 'free_pdf_click', y: 7 }, { x: 'other', y: 2 }],
  ...overrides,
});
function fakeFetch(body = replies(), status = 200, calls: { url: string; auth: string | null }[] = []) {
  return async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    calls.push({ url: input, auth: new Headers(init?.headers).get('authorization') });
    const key = url.pathname.endsWith('/metrics') ? url.searchParams.get('type')! : url.pathname.split('/').at(-1)!;
    return new Response(JSON.stringify((body as Record<string, unknown>)[key]), { status, headers: { 'content-type': 'application/json' } });
  };
}

test('Umami reader: Seoul day window, bearer key, parsed totals and zero-filled days', async () => {
  assert.deepEqual(umamiWindow(range), { startAt: Date.parse('2026-11-30T15:00:00Z'), endAt: Date.parse('2026-12-03T15:00:00Z') - 1, timezone: 'Asia/Seoul' });
  const calls: { url: string; auth: string | null }[] = [];
  const result = await fetchVisitorAnalytics(config, range, fakeFetch(replies(), 200, calls));
  assert.ok(result.ok);
  assert.equal(result.data.visitors, 50);
  assert.equal(result.data.pageviews, 120);
  assert.deepEqual(result.data.daily.map((day) => [day.day, day.pageviews, day.visitors]), [['2026-12-01', 70, 30], ['2026-12-02', 0, 0], ['2026-12-03', 50, 0]]);
  assert.deepEqual(result.data.countries, [{ key: 'KR', count: 30 }, { key: 'JP', count: 12 }, { key: '', count: 3 }]);
  assert.equal(result.data.freePdfClicks, 7);
  assert.equal(calls.length, 7);
  for (const call of calls) {
    assert.equal(call.auth, 'Bearer api_key_SECRET_123');
    const url = new URL(call.url);
    assert.ok(url.pathname.startsWith(`/v1/websites/${website}/`));
    assert.equal(url.searchParams.get('startAt'), String(Date.parse('2026-11-30T15:00:00Z')));
    assert.equal(url.searchParams.get('timezone'), 'Asia/Seoul');
    assert.ok(!url.search.includes('SECRET'));
  }
  assert.equal(share(30, 50), 0.6);
  assert.equal(share(3, 0), null);
});

test('Umami reader: missing configuration and every failure become a code without the key', async () => {
  assert.deepEqual(await fetchVisitorAnalytics(null, range, fakeFetch()), { ok: false, code: 'not_configured' });
  const cases: [Parameters<typeof fakeFetch>[0], number, string][] = [
    [replies(), 401, 'unauthorized'], [replies(), 404, 'not_found'], [replies(), 429, 'rate_limited'], [replies(), 502, 'upstream'],
    [replies({ stats: { pageviews: 'many' } }), 200, 'invalid_response'], [replies({ country: { x: 'KR' } }), 200, 'invalid_response'],
    [replies({ pageviews: { pageviews: 'x' } }), 200, 'invalid_response'],
  ];
  for (const [body, status, code] of cases) {
    const result = await fetchVisitorAnalytics(config, range, fakeFetch(body, status));
    assert.deepEqual(result, { ok: false, code }, code);
    assert.ok(!JSON.stringify(result).includes('SECRET'));
  }
  const timeout = await fetchVisitorAnalytics(config, range, async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); });
  assert.deepEqual(timeout, { ok: false, code: 'timeout' });
  const network = await fetchVisitorAnalytics(config, range, async () => { throw new TypeError(`fetch failed for ${config.apiKey}`); });
  assert.deepEqual(network, { ok: false, code: 'network' });
});

test('Synthetic visitor fixture: consistent totals; empty is zero; error and not-configured fail cleanly', () => {
  const thirty = parseRange({ range: '30d' }, new Date('2026-12-11T03:00:00Z'));
  const populated = visitorFixture('populated', thirty);
  assert.ok(populated.ok);
  assert.equal(populated.data.daily.length, 30);
  assert.equal(populated.data.daily.reduce((sum, day) => sum + day.pageviews, 0), populated.data.pageviews);
  for (const list of [populated.data.countries, populated.data.devices, populated.data.referrers]) {
    assert.ok(list.reduce((sum, row) => sum + row.count, 0) <= populated.data.visitors);
  }
  assert.ok(populated.data.pages.reduce((sum, row) => sum + row.count, 0) <= populated.data.pageviews);
  const empty = visitorFixture('empty', thirty);
  assert.ok(empty.ok && empty.data.pageviews === 0 && empty.data.countries.length === 0);
  assert.deepEqual(visitorFixture('error', thirty), { ok: false, code: 'timeout' });
  assert.deepEqual(visitorFixture('off', thirty), { ok: false, code: 'not_configured' });
});

test('Hobby mode: status without secrets, dashboard link only to a private https dashboard (DEC-051)', async () => {
  const { analyticsStatusFrom, dashboardUrlFrom } = await import('../lib/analytics/policy.ts');
  assert.equal(analyticsStatusFrom({}).mode, 'dashboard');
  assert.equal(analyticsStatusFrom({}).collecting, false);
  const hobby = analyticsStatusFrom({ UMAMI_WEBSITE_ID: website, UMAMI_SCRIPT_URL: 'https://cloud.umami.is/script.js', UMAMI_DASHBOARD_URL: `https://cloud.umami.is/analytics/us/websites/${website}` });
  assert.deepEqual({ mode: hobby.mode, collecting: hobby.collecting, websiteId: hobby.websiteId, scriptUrl: hobby.scriptUrl, dashboard: hobby.dashboard },
    { mode: 'dashboard', collecting: false, websiteId: 'set', scriptUrl: 'set', dashboard: 'set' });
  assert.equal(analyticsStatusFrom({ COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_WEBSITE_ID: website, UMAMI_SCRIPT_URL: 'https://cloud.umami.is/script.js' }).collecting, true);
  assert.equal(analyticsStatusFrom({ UMAMI_WEBSITE_ID: 'nope' }).websiteId, 'invalid');
  const api = analyticsStatusFrom({ UMAMI_API_URL: 'https://api.umami.is/v1', UMAMI_API_KEY: 'api_key_SECRET_123', UMAMI_WEBSITE_ID: website });
  assert.equal(api.mode, 'api');
  assert.ok(!JSON.stringify(api).includes('SECRET'));
  for (const bad of ['http://cloud.umami.is/', 'https://user:pw@cloud.umami.is/', 'https://cloud.umami.is/share/abc123/coconenne', 'https://cloud.umami.is/x?token=1', 'javascript:alert(1)', 'http://127.0.0.1:3000/']) {
    assert.equal(dashboardUrlFrom({ UMAMI_DASHBOARD_URL: bad }), null, bad);
  }
  assert.equal(analyticsStatusFrom({ UMAMI_DASHBOARD_URL: 'https://cloud.umami.is/share/abc' }).dashboard, 'invalid');
});

test('Country rows: fixed scale of all visitors; listed countries only, nothing derived by subtraction', async () => {
  const { countryRows } = await import('../lib/analytics/countries.ts');
  const rows = countryRows([{ key: 'KR', count: 60 }, { key: 'JP', count: 20 }, { key: 'US', count: 8 }, { key: 'XX1', count: 3 }, { key: '', count: 4 }], 100, 2);
  assert.deepEqual(rows.map((row) => [row.name, row.value, row.extra]), [['대한민국', 60, '60.0%'], ['일본', 20, '20.0%']]);
  assert.ok(countryRows([{ key: 'KR', count: 60 }], 100, 5).every((row) => !['알 수 없음', '그 밖의 국가'].includes(row.name)));
});
