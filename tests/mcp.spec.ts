// The telephone assistant's lookups in a real server: Studio → 설정 → AI 고객상담 and /api/mcp/coco with the official client (docs/MCP.md).
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, test, type Browser } from './support/browser-test';
import { seedDiaries } from './support/diary-fixture.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3282', mock = 'http://127.0.0.1:54329', endpoint = `${app}/api/mcp/coco`;
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const state = async () => (await fetch(`${mock}/__state`)).json();
const fresh = () => ({ settings: [], keys: [], days: [], refusals: [], policies: [], check: null, down: false });

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset' });
  await seedDiaries(mock);
  await control({ locales: { en: true, ja: true }, sales: { offers: [] }, shop: { mcp: fresh(), sellerPending: ['support_hours'], seller: { business_name: '합성상점', support_email: 'help@example.test', support_phone: '0508-0000-0001' } } });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', grant: null, resetMfa: true, expireSessions: true, sales: 'reset' }); });

async function operator(browser: Browser) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1200, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=/studio');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.origin === app && !url.pathname.startsWith('/auth/'));
  await page.waitForLoadState('networkidle');
  await page.getByLabel('인증 앱 이름').fill('assistant test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}
async function caller(key: string) {
  const client = new Client({ name: 'browser-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint), { requestInit: { headers: { Authorization: `Bearer ${key}`, 'X-KAT-Customer-Number': '+82000000000' } } }));
  return { client, ask: async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })).structuredContent as Record<string, unknown> };
}
const five = { siteLanguage: 'ja', query: '5年の日付なしダイアリー', fileLanguage: 'ko' };

test('MCP-WEB-01: the operator switches it on, makes a key that is shown once, and the assistant reads what the site sells; off and revoked stop at once', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser), sent: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST') sent.push(request.postData() ?? ''); });
  await page.goto('/studio/settings/site'); await page.getByRole('link', { name: 'AI 고객상담' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'AI 고객상담' })).toBeVisible();
  await expect(page.locator('[data-mcp-state]')).toHaveAttribute('data-mcp-state', 'off');
  await expect(page.getByText('아직 비교하지 않았습니다')).toBeVisible(); await expect(page.getByText('기록 없음')).toBeVisible();

  const keys = page.locator('[data-mcp-key-form]');
  await expect(async () => { await keys.getByLabel('키 이름').fill('시험 연결'); await keys.getByLabel('쓸 수 있는 기간').selectOption('14'); await keys.getByRole('button', { name: '새 연결 키 만들기' }).click(); await expect(page.locator('[data-mcp-new-key]')).toBeVisible({ timeout: 3000 }); }).toPass({ timeout: 15_000 });
  await expect(page.locator('[data-mcp-key]')).toHaveText('•'.repeat(24));
  await page.getByRole('button', { name: '보기', exact: true }).click();
  const key = (await page.locator('[data-mcp-key]').innerText()).trim(); expect(key).toMatch(/^coco_[A-Za-z0-9_-]{43}$/);
  expect(sent.some((body) => body.includes(key)), 'the key never leaves the browser').toBe(false);
  expect(JSON.stringify(await state())).not.toContain(key);
  await page.getByRole('button', { name: '옮겨 적었습니다. 닫기' }).click(); await page.reload();
  expect(await page.content()).not.toContain(key); await expect(page.locator('[data-mcp-key-row=active]')).toHaveCount(1); await expect(page.locator('[data-mcp-key-row=active]')).toContainText('만료');

  const { client, ask } = await caller(key);
  expect((await client.listTools()).tools).toHaveLength(7);
  expect(await ask('get_product_price', five)).toMatchObject({ status: 'unavailable', reason: 'switched_off' });
  const form = page.locator('[data-mcp-form]'), save = async () => { await form.getByLabel('바뀔 내용을 확인했습니다').check(); await form.getByRole('button', { name: '조회 설정 저장' }).click(); await expect(page.getByRole('status').filter({ hasText: '다음 질문부터' })).toBeVisible(); };
  for (const toggle of await form.getByRole('switch').all()) await toggle.click();
  await expect(page.locator('[data-mcp-changes] li')).toHaveCount(6); await save();
  await expect(page.locator('[data-mcp-state]')).toHaveAttribute('data-mcp-state', 'on');
  expect(await ask('get_product_price', five)).toMatchObject({ status: 'ok', priceMinor: 2099, currency: 'USD', displayPrice: '$20.99' });
  expect(await ask('get_support_info', { siteLanguage: 'ko' })).toMatchObject({ email: 'help@example.test', generalInquiriesPhone: '0508-0000-0001' });

  // Selling switched off for Japanese pages: gone for the visitor and for the assistant alike.
  await control({ sales: { controls: [{ id: 1, data: { all: true, ko: true, en: true, ja: false, free: true, outside_free: true, notice_ko: null, notice_en: null, notice_ja: null }, note: null, restored_from: null, at: new Date().toISOString() }] } });
  const paused = await ask('get_product_price', five); expect(paused).toMatchObject({ status: 'unavailable', reason: 'language_sales_off' }); expect(JSON.stringify(paused)).not.toContain('gumroad.com');
  expect(await ask('get_product_price', { ...five, siteLanguage: 'ko' })).toMatchObject({ status: 'ok', priceMinor: 2099 });

  await page.goto('/studio/settings/assistant'); await page.waitForLoadState('networkidle');
  await form.getByRole('switch').nth(2).click(); await save();
  expect(await ask('get_product_price', { ...five, siteLanguage: 'ko' })).toMatchObject({ status: 'unavailable', reason: 'switched_off' }); expect(await ask('get_support_info', { siteLanguage: 'ko' })).toMatchObject({ status: 'ok' });
  const row = page.locator('[data-mcp-key-row=active]'); await row.getByLabel('이 키를 바로 못 쓰게 합니다').check(); await row.getByRole('button', { name: '폐기' }).click();
  await expect(page.getByRole('status').filter({ hasText: '키를 폐기했습니다' })).toBeVisible();
  await expect(ask('get_support_info', { siteLanguage: 'ko' })).rejects.toThrow(/401|Unauthorized/i);
  // The site itself knows nothing of all this.
  for (const path of ['/', '/en', '/ja', '/about']) { expect((await visitor.goto(app + path))!.status()).toBe(200); expect(await visitor.content()).not.toMatch(/mcp|coco_/i); }
  await context.close();
});

test('MCP-WEB-02: the preview shows the answer before anything is switched on; a check that cannot be made says so', async ({ browser }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/settings/assistant'); await page.waitForLoadState('networkidle');
  await page.getByLabel(/고객이 말한 상품/).fill('5년 만년형 다이어리 영어판'); await page.getByRole('button', { name: '답변 보기' }).click();
  await expect(page.locator('[data-mcp-answer]')).toContainText('"priceMinor": 2099'); await expect(page.locator('[data-mcp-mock]')).toContainText('모두 켰을 때');
  await expect(page.locator('[data-mcp-counts]')).toContainText('홈페이지 상품 91개'); await expect(page.locator('[data-mcp-counts]')).toContainText('판매처 상품 페이지 11개'); await expect(page.locator('[data-mcp-answers]')).toHaveAttribute('data-mcp-answers', '0');
  await page.getByLabel('어떤 설정으로').selectOption('now'); await page.getByRole('button', { name: '답변 보기' }).click();
  await expect(page.locator('[data-mcp-mock]')).toContainText('지금 저장된 설정'); await expect(page.locator('[data-mcp-answer]')).toContainText('"reason": "switched_off"');
  await page.getByRole('button', { name: '지금 비교하기' }).click();
  await expect(page.locator('[data-mcp-check]')).toContainText('확인 못 함 70개');
  for (const width of [1440, 768, 390, 320]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0); }
  await context.close();
});

test('MCP-WEB-03: closed without a key, to browsers and other methods; an outage of the lookups leaves the site alone', async ({ request, page }) => {
  const body = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, headers = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, key = `coco_${'T'.repeat(43)}`;
  for (const authorization of [undefined, 'Bearer x', `Bearer ${key}`]) { const answer = await request.post(endpoint, { data: body, headers: { ...headers, ...(authorization && { Authorization: authorization }) } }); expect(answer.status()).toBe(401); expect(await answer.text()).not.toMatch(/get_product_price|coco_/); expect(answer.headers()['cache-control']).toContain('no-store'); }
  expect((await request.get(endpoint)).status()).toBe(401); expect((await request.get(endpoint, { headers: { Authorization: `Bearer ${key}` } })).status()).toBe(405);
  expect((await request.post(endpoint, { data: body, headers: { ...headers, Authorization: `Bearer ${key}`, Origin: 'https://evil.example' } })).status()).toBe(403);
  await control({ shop: { mcp: { ...fresh(), down: true } } });
  const { ask } = await caller(key); expect(await ask('get_product_price', five)).toMatchObject({ status: 'temporarily_unavailable', reason: 'database_unreachable', suggestedAnswer: expect.stringContaining('最新の情報') });
  expect((await page.goto(`${app}/ja`))!.status()).toBe(200);
});

test('MCP-WEB-04: a product registered in Studio is looked up as soon as it is public; figures say what they count; a wrong store price is told', async ({ browser }) => {
  const shared = { shared: { category: 'conversation', learning: 'ko', explanation: 'en' }, ko: {}, en: { title: 'Synthetic kitchen Korean', summary: 'One approved line.' }, ja: {} }, edition = { shared: { pages: 72, paper: 'A4', price_minor: 450, currency: 'USD', sale_url: 'https://coconennestudio.gumroad.com/l/synthetic', sale_state: 'on_sale', sale_ok: true }, ko: {}, en: {}, ja: {} };
  const live = (kind: string, key: string, content: object) => ({ id: `${kind}-${key}`, kind, key, state: 'published', version: 1, revision: 1, publish_at: '2027-01-01T00:00:00Z', content }), item = (kind: string, key: string, shown: string) => ({ kind, key, builtin: false, shown, sort: null, on_home: false, on_list: true, revision: 1 });
  const put = (shown: string) => control({ content: { items: [item('item', 'synthetic-kitchen', shown), item('pdf', 'synthetic-kitchen--en', 'shown')], versions: [live('item', 'synthetic-kitchen', shared), live('pdf', 'synthetic-kitchen--en', edition)], media: [], objects: {} } });
  const on = { enabled: true, products: true, prices: true, sale: true, policies: true, support: true }, key = `coco_${'S'.repeat(43)}`, hash = createHash('sha256').update(key).digest('hex'), at = new Date().toISOString();
  const keys = [{ id: 1, hash, label: '합성 키', at, last_used_at: null, revoked_at: null, expires_at: null }, { id: 2, hash: 'a'.repeat(64), label: '끝난 키', at, last_used_at: null, revoked_at: null, expires_at: '2026-01-01T00:00:00Z' }, { id: 3, hash: 'b'.repeat(64), label: '없앤 키', at, last_used_at: null, revoked_at: at, expires_at: null }];
  await control({ shop: { mcp: { ...fresh(), keys, settings: [{ id: 1, data: on, note: null, restored_from: null, at }], check: { at, rows: [{ listing: 'diary-ko', option: '60-undated', site: 2099, store: 2499, result: 'different' }] } } } });
  await put('shown'); const { ask } = await caller(key), one = { siteLanguage: 'en', productId: 'synthetic-kitchen' };
  expect(await ask('get_product_price', one)).toMatchObject({ status: 'ok', priceMinor: 450 }); expect(await ask('get_product_details', one)).toMatchObject({ status: 'ok', description: 'One approved line.' });
  const { context, page } = await operator(browser); await page.goto('/studio/settings/assistant');
  await expect(page.locator('[data-mcp-wrong]')).toContainText('1개'); await expect(page.locator('[data-mcp-counts]')).toContainText('Studio에서 등록한 상품 1개');
  for (const [state, name] of [['active', '사용 중'], ['expired', '만료됨'], ['revoked', '폐기함']]) await expect(page.locator(`[data-mcp-key-row=${state}]`)).toContainText(name);
  await expect(page.getByText('상담 전화 건수가 아닙니다')).toBeVisible(); await page.getByText('종류별 요청 수와 결과').click(); await expect(page.locator('[data-mcp-outcomes]')).toContainText('미수집');
  for (const width of [1440, 768, 390, 320]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0); }
  await put('hidden'); expect(await ask('get_product_price', one)).toMatchObject({ status: 'not_found' });
  await control({ shop: { mcp: fresh() }, content: 'reset' }); await context.close();
});
