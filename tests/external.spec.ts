// The site as it runs by default: products are sold on outside platforms and visitors never sign in. 3282 has the mock database,
// 3283 none (an open hosting test). Own-shop behaviour is tested in the other files, as COCONENNE_SALES_MODE=commerce.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { seedDiaries } from './support/diary-fixture.mjs';
import { mockOffer } from './support/mock-sales.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3282', bare = 'http://127.0.0.1:3283', earlier = 'http://127.0.0.1:3284', mock = 'http://127.0.0.1:54329', shopUrl = 'https://example-shop.gumroad.com/l/sample';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const state = async () => (await fetch(`${mock}/__state`)).json();
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const widths = [1440, 1024, 768, 390, 320];
const paidWorkbook = '/books/bimoji-monthly-01';
// The buy button of the page's own product: not the free diary sample, not several months at once.
const buy = '[data-offer-state] [data-offer=true]';
const listing = (slug: string, option: string) => `https://chrisholic.gumroad.com/l/${slug}?variant=${encodeURIComponent(option).replace(/[()]/g, (mark) => `%${mark.charCodeAt(0).toString(16)}`)}`;

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset', content: 'reset' });
  await seedDiaries(mock);
  await control({ locales: { en: true }, sales: { offers: [mockOffer('diary-000001', { url: `${shopUrl}?variant=Sage`, price_mode: 'exact', price_minor: 990, currency: 'USD' }), mockOffer('diary-000002', { state: 'stopped' }),
    mockOffer('diary-000003', { link_state: 'problem' }), mockOffer('diary-000004', { link_state: 'unchecked' }), mockOffer('diary-000005', { locale: 'ko', button_label: '판매처로 가기' })] } });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset', content: 'reset' }); });

async function signIn(browser: Browser, next: string, base = app) {
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1200, height: 900 } }), page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.origin === base && !url.pathname.startsWith('/auth/'));
  await page.waitForLoadState('networkidle');
  return { context, page };
}
async function operator(browser: Browser) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const { context, page } = await signIn(browser, '/studio');
  await page.getByLabel('인증 앱 이름').fill('external test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}

test('EXT-WEB-01: every public page opens without an account and none asks for one or names one', async ({ page }) => {
  for (const path of ['/', '/apps/mellow', '/projects', '/about', '/books', paidWorkbook, '/free-workbook', '/diaries', '/products/diary-000001', '/en', '/en/books', '/en/diaries', '/en/products/diary-000001', '/en/free-workbook', '/en/books/korean-handwriting-01']) {
    const response = await page.goto(`${app}${path}`);
    expect(response!.status(), path).toBe(200);
    await expect(page.locator('a[href*="/login"], a[href*="/account"], a[href*="/orders"], a[href*="/checkout"]'), path).toHaveCount(0);
    await expect(page.locator('header a[href*="/library"], header a[href*="/studio"], footer a[href*="/library"], footer a[href*="/studio"]'), path).toHaveCount(0);
    await expect(page.locator('footer [data-earlier-orders]'), path).toHaveCount(0);
    expect(await page.content(), path).not.toMatch(/\/studio|이전 구매/);
    expect(await page.locator('main').innerText(), path).not.toMatch(/계좌이체|입금 계좌|내 서재|주문하기|장바구니|bank transfer|My library|Not (yet )?on sale/i);
    expect(await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /paddle/i.test(name))), path).toEqual([]);
    expect(response!.headers()['x-robots-tag'] ?? '' + await page.locator('meta[name=robots]').getAttribute('content')).toContain('noindex');
  }
});

test('EXT-WEB-02: a checked link becomes a safe outside button with its price and notes; nothing about the visitor goes along', async ({ page }) => {
  await page.goto(`${app}/products/diary-000001`);
  const button = page.locator(buy);
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText('Gumroad에서 구매하기 ↗ (새 탭에서 열림)');
  expect(await button.evaluate((a: HTMLAnchorElement) => [a.href, a.target, a.rel, a.referrerPolicy])).toEqual([`${shopUrl}?variant=Sage`, '_blank', 'noopener noreferrer', 'no-referrer']);
  await expect(page.locator('[data-offer-price]')).toHaveText('$9.90');
  await expect(page.locator('[data-offer-note]')).toHaveText('coconenne이 만든 디지털 콘텐츠입니다. 구매와 결제, 파일 전달, 결제 관련 환불은 외부 판매 플랫폼인 Gumroad에서 진행됩니다. 구매하기 전에 Gumroad의 판매 조건과 환불 정책을 확인해 주세요.');
  await page.context().route('https://example-shop.gumroad.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: `<p id=ref>${route.request().headers().referer ?? 'none'}</p>` }));
  const [popup] = await Promise.all([page.context().waitForEvent('page'), button.click()]);
  await popup.waitForLoadState();
  expect(popup.url()).toBe(`${shopUrl}?variant=Sage`);
  await expect(popup.locator('#ref')).toHaveText('none');
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  await page.goto(`${app}/en/products/diary-000001`);
  await expect(page.locator(buy)).toHaveText('Buy on Gumroad ↗ (opens in a new tab)');
  await expect(page.locator('[data-offer-note]')).toHaveText('This digital product is made by coconenne. Gumroad, an outside store, handles the purchase, payment, file delivery and payment refunds. Please check its terms and refund policy before you buy.');
});

test('EXT-WEB-03: without a usable link there is no button: unchecked, broken, stopped; a product Studio never touched uses the owner’s listing', async ({ page }) => {
  const cases: [string, string, string][] = [['/products/diary-000003', 'preparing', '판매 준비 중'], ['/products/diary-000004', 'preparing', '판매 준비 중'], ['/products/diary-000002', 'stopped', '일시 판매 중단']];
  for (const [path, offer, text] of cases) {
    await page.goto(`${app}${path}`);
    await expect(page.locator(`[data-offer-state="${offer}"] h2`), path).toHaveText(text);
    await expect(page.locator(buy), path).toHaveCount(0);
    expect(await page.content(), path).not.toMatch(/gumroad\.com\/l\/(sample|bxgvye|juwpdo)/);
  }
  await page.goto(`${app}/products/diary-000005`);
  await expect(page.locator(buy)).toContainText('판매처로 가기');
  // Studio's link was for Korean pages only: English ones use the listing of the English edition.
  await page.goto(`${app}/en/products/diary-000005`);
  await expect(page.locator(buy).first()).toHaveAttribute('href', /chrisholic\.gumroad\.com\/l\/juwpdo/);
  await page.goto(`${app}/products/diary-000006`);
  await expect(page.locator(buy).first()).toHaveAttribute('href', /chrisholic\.gumroad\.com\/l\/bxgvye/);
  // This workbook has no published row in the database: the owner's checked listing answers.
  await page.goto(`${app}${paidWorkbook}`);
  await expect(page.locator(buy)).toHaveAttribute('href', /chrisholic\.gumroad\.com\/l\/bimoji-japanese-handwriting\?variant=1/);
});

test('EXT-WEB-04: the free workbook downloads directly, signed out', async ({ page }) => {
  await page.goto(`${app}/free-workbook`);
  const href = await page.locator('main a[href$="test-free-workbook.pdf"]').first().getAttribute('href');
  const file = await page.request.get(href!);
  expect(file.status()).toBe(200);
  expect((await file.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('EXT-WEB-05: own orders and card payments are closed on the server too; the payment webhook is not there', async ({ browser, page }) => {
  await page.goto(`${app}/checkout/diary-000001`);
  await expect(page).toHaveURL(`${app}/products/diary-000001`);
  for (const path of ['/api/webhooks/paddle']) expect((await page.request.post(`${app}${path}`, { data: '{}', headers: { 'paddle-signature': 'ts=1;h1=x' } })).status()).toBe(404);
  const { context, page: operatorPage } = await operator(browser);
  await operatorPage.goto('/checkout/diary-000001');
  await expect(operatorPage).toHaveURL(`${app}/products/diary-000001`);
  await expect(operatorPage.locator('main form')).toHaveCount(0);
  await context.close();
  expect((await state()).rpc.filter((call: { name: string }) => /place_|card_/.test(call.name))).toEqual([]);
});

test('EXT-WEB-06: an account that is no operator is turned away and signed out, also at an address of members; nothing stays in the browser', async ({ browser }) => {
  const { context, page } = await signIn(browser, '/studio');
  await expect(page).toHaveURL(/\/login\?error=no_access&next=%2Fstudio/);
  await expect(page.getByRole('alert').filter({ hasText: '이 Google 계정에는 운영자 권한이 없어' })).toBeVisible();
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith('sb-') && cookie.value)).toEqual([]);
  await page.goto('/studio');
  await expect(page).toHaveURL(/\/login\?next=%2Fstudio/);
  await context.close();
});

test('EXT-WEB-06b: when the operator check itself fails nobody is let in, and the page does not blame the account', async ({ browser }) => {
  await control({ accessError: true });
  try {
    const { context, page } = await signIn(browser, '/studio');
    await expect(page).toHaveURL(/\/login\?error=check_failed&next=%2Fstudio/);
    await expect(page.getByRole('alert').filter({ hasText: '계정을 확인하지 못해 로그인하지 않았습니다' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeVisible();
    expect((await context.cookies()).filter((cookie) => cookie.name.startsWith('sb-') && cookie.value)).toEqual([]);
    await context.close();
  } finally { await control({ accessError: false }); }
});

test('EXT-WEB-07: switched back on, an earlier buyer has the library, the order, the refund request and account closure', async ({ browser }) => {
  await control({ shop: { seed: 'two', seedRefunds: true } });
  const seed = (await state()).shop.refundSeed as Record<string, string>;
  await control({ sales: {}, compliance: { closureSwitch: true } });
  const { context, page } = await signIn(browser, '/library', earlier);
  await expect(page).toHaveURL(`${earlier}/library`);
  await expect(page.locator('[data-library-order]')).toHaveCount(7);
  await page.goto(`/orders/${seed.paid_open}`);
  await page.locator('[data-refund-form]').getByRole('checkbox').check();
  await page.getByRole('button', { name: '환불 요청하기' }).click();
  await expect(page.locator('[data-refund-status="requested"]')).toBeVisible();
  await page.goto('/account');
  await expect(page.getByRole('link', { name: '회원 탈퇴 안내 보기' })).toBeVisible();
  await page.getByRole('button', { name: /계정 메뉴/ }).click();
  await expect(page.getByRole('menuitem', { name: '내 서재' })).toBeVisible();
  await context.close();
});

test('EXT-WEB-08: Studio still needs the second factor; an operator links a product, checks it, and visitors then see the button', async ({ browser, page: visitor }) => {
  await visitor.goto(`${app}/studio/links`);
  await expect(visitor).toHaveURL(/\/login\?next=%2Fstudio%2Flinks/);
  await expect(visitor.locator('h1')).toHaveText('운영자 로그인');
  await control({ content: 'empty' }); // the functions of migration 25 exist: without them the figure is “확인 안 됨”
  const { context, page } = await operator(browser);
  await expect(page.locator('h1')).toHaveText('대시보드');
  await expect(page.locator('[data-stat="판매 중인 상품"]')).toContainText(/교재 [1-9]\d* ·/);
  const menu = page.locator('aside').getByRole('navigation', { name: '운영 메뉴' });
  await expect(menu.getByRole('link', { name: '판매 링크' })).toBeVisible();
  await expect(menu.getByRole('link', { name: /결제 관리|매출/ })).toHaveCount(0);
  await page.goto('/studio/links?edit=diary-000006');
  const form = page.locator('[data-offer-form]'), preview = page.locator('[data-offer-preview]');
  await expect(preview).toHaveAttribute('data-offer-preview', 'preparing');
  await form.getByLabel('판매 주소').fill('https://example.test/l/sample');
  await expect(form).toContainText('이 판매처의 주소가 아닙니다');
  await form.getByLabel('판매 주소').fill(shopUrl);
  await expect(preview).toHaveAttribute('data-offer-preview', 'on_sale');
  await expect(preview.locator('[data-offer]')).toContainText('Gumroad에서 구매하기');
  await form.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('[data-offer-edit]')).toContainText('링크 확인 전');
  await visitor.goto(`${app}/products/diary-000006`);
  await expect(visitor.locator(buy)).toHaveCount(0);
  await page.getByRole('button', { name: '직접 열어 확인했습니다' }).click();
  await expect(page.getByRole('status').filter({ hasText: '주소가 열리는 것을 확인했습니다' })).toBeVisible();
  await visitor.goto(`${app}/products/diary-000006`);
  await expect(visitor.locator(buy)).toHaveAttribute('href', shopUrl);
  await context.close();
});

test('EXT-WEB-CONTROLS: Studio switches selling off for one language, for all and for the free files, says what changes first, and puts an earlier setting back; the own shop stays shut', async ({ browser, page: visitor }) => {
  test.setTimeout(120_000);
  const { context, page } = await operator(browser), form = page.locator('[data-sale-form]'), toggle = (name: string) => page.locator(`[data-sale-control="${name}"] input`);
  const save = async () => { await form.getByLabel('바뀔 내용을 확인했습니다').check(); await form.getByRole('button', { name: '저장' }).click(); await expect(page.locator('[data-sale-controls]').getByRole('status').filter({ hasText: '저장했습니다' })).toBeVisible(); await expect(page.locator('[data-sale-changes]')).toHaveCount(0); };
  const shows = async (path: string, count: number, note?: string) => { await visitor.goto(`${app}${path}`); if (count) await expect(visitor.locator(buy).first(), path).toBeVisible(); else await expect(visitor.locator(buy), path).toHaveCount(0); if (note) await expect(visitor.locator('[data-offer-state="stopped"]'), path).toContainText(note); };
  await page.goto('/studio/links');
  await expect(page.locator('[data-sale-control]')).toHaveCount(6);
  await expect(page.locator('[data-sale-changes]')).toHaveCount(0);
  // English only.
  await toggle('en').uncheck();
  await expect(page.locator('[data-sale-changes]')).toContainText('영어 화면의 구매 버튼: 끄기');
  await form.getByRole('button', { name: '저장' }).click();
  expect((await state()).sales.controls, 'not without the confirmation').toHaveLength(0);
  await save();
  await shows('/en/products/diary-000001', 0, 'Sales are paused for now');
  await shows(`/en${paidWorkbook}`, 0);
  await shows('/products/diary-000001', 1); await shows(paidWorkbook, 1);
  // Everything, with a notice, while the page is open in another tab.
  await toggle('all').uncheck();
  await page.getByText('판매를 멈춘 동안 보일 안내 문구').click();
  await form.locator('input[name="notice_ko"]').fill('점검 중입니다.');
  await save();
  await shows(paidWorkbook, 0, '점검 중입니다.'); await shows('/products/diary-000001', 0, '점검 중입니다.');
  expect(await visitor.content()).not.toMatch(/gumroad\.com\/l\/(sample|bxgvye|juwpdo)/);
  await visitor.goto(`${app}/diaries`);
  await expect(visitor.locator('[data-diary-sample] [data-offer=true]').first()).toBeVisible();
  // The free ones have switches of their own.
  await toggle('outside_free').uncheck(); await toggle('free').uncheck(); await save();
  await visitor.reload();
  await expect(visitor.locator('[data-diary-sample]')).toHaveCount(0);
  await visitor.goto(`${app}/free-workbook`);
  await expect(visitor.locator('main a[href$=".pdf"], main a[href*="download"]')).toHaveCount(0);
  // Back to the first setting: only English off.
  await page.locator('[data-sale-history] summary').click();
  await page.locator('[data-sale-row="1"]').getByLabel('이때의 설정을 다시 씁니다').check();
  await page.locator('[data-sale-row="1"]').getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('[data-sale-controls="4"]')).toBeVisible();
  await expect(toggle('all')).toBeChecked(); await expect(toggle('en')).not.toBeChecked();
  await shows(paidWorkbook, 1); await shows(`/en${paidWorkbook}`, 0);
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), String(width)).toBeLessThanOrEqual(0); }
  // This site's own orders and membership cannot be opened from Studio.
  await page.goto('/studio/settings/site');
  await expect(page.locator('[data-site-switch="own_orders"], [data-site-switch="new_members"]').getByRole('button', { name: '열기' })).toHaveCount(0);
  expect((await state()).sales.switches).toEqual({ own_orders: false, new_members: false });
  await context.close();
});

test('EXT-WEB-FRESH: a page left open loses a withdrawn buy button when the visitor comes back to it, and asks nothing before', async ({ page }) => {
  await page.clock.install();
  await page.goto(`${app}${paidWorkbook}`);
  await expect(page.locator(buy)).toBeVisible();
  const all = { all: true, ko: true, en: true, ja: true, free: true, outside_free: true, notice_ko: null, notice_en: null, notice_ja: null };
  await control({ sales: { controls: [{ id: 1, data: { ...all, ko: false }, note: null, restored_from: null, at: new Date().toISOString() }] } });
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await back();
  await page.waitForTimeout(500);
  await expect(page.locator(buy), 'a short look away asks nothing').toBeVisible();
  await page.clock.fastForward(6 * 60_000);
  await back();
  await expect(page.locator(buy)).toHaveCount(0);
  await expect(page.locator('[data-offer-state="stopped"]')).toBeVisible();
});

test('EXT-WEB-09: the colours of a diary edition are linked in one step, each to its own version', async ({ browser }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/links');
  await page.getByRole('link', { name: '색상 한 번에 연결' }).last().click();
  const form = page.locator('[data-edition-edit] [data-offer-form]');
  await form.getByLabel(/판매처 상품 주소/).fill(shopUrl);
  await form.getByRole('button', { name: /5개 색상에 저장/ }).click();
  await expect(page.getByRole('status').filter({ hasText: '5개를 저장했습니다' })).toBeVisible();
  const rows = (await state()).sales.offers.filter((row: { url: string }) => row.url.startsWith(`${shopUrl}?variant=%`));
  expect(new Set(rows.map((row: { url: string }) => row.url)).size).toBe(5);
  await page.goto('/studio/settings/site');
  await expect(page.locator('[data-site-switch="own_orders"]')).toContainText('막혀 있음');
  await page.getByLabel('호스팅 회사 이름').fill('Example Hosting');
  await page.locator('section').filter({ hasText: '호스팅 서비스 제공자' }).getByRole('button', { name: '저장' }).click();
  await expect(page.locator('footer')).toContainText('호스팅 서비스 제공자 Example Hosting');
  for (const path of ['/studio', '/studio/links', '/studio/links?edit=diary-000001', '/studio/settings/site']) { await page.goto(path); for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), `${path} ${width}`).toBeLessThanOrEqual(0); } }
  await context.close();
});

test('EXT-WEB-10: no sideways scrolling at any width, and the menu works on a phone', async ({ page }) => {
  for (const path of ['/', '/diaries', '/products/diary-000001', '/products/diary-000002', '/en/products/diary-000001', '/en/books/korean-handwriting-07', '/login?next=%2Fstudio']) { await page.goto(`${app}${path}`); for (const width of widths) { await page.setViewportSize({ width, height: 844 }); expect(await overflow(page), `${path} ${width}`).toBeLessThanOrEqual(0); } }
});

test('EXT-WEB-11: a hosting test without a database: 55 diaries on the owner’s listing, English open, Japanese, drafts, demo and Studio closed, never indexed', async ({ page }) => {
  await page.goto(`${bare}/diaries`);
  await expect(page.locator('main')).toContainText('$5.99');
  for (const slug of ['diary-000001', 'diary-000055']) { expect((await page.goto(`${bare}/products/${slug}`))!.status(), slug).toBe(200); await expect(page.locator('[data-offer-state="on_sale"]')).toHaveCount(1); }
  expect((await page.goto(`${bare}/en`))!.status()).toBe(200);
  for (const path of ['/ja', '/terms', '/privacy', '/refund', '/license', '/en/privacy', '/demo/studio/populated', '/demo/login']) expect((await page.goto(`${bare}${path}`))!.status(), path).toBe(404);
  await page.goto(`${bare}/studio`);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0);
  await page.goto(bare);
  expect(await page.locator('meta[name=robots]').getAttribute('content')).toContain('noindex');
  expect(await (await page.request.get(`${bare}/robots.txt`)).text()).toMatch(/Disallow: \//);
  expect((await page.request.post(`${bare}/`, { data: 'x' })).status()).toBe(403);
  expect(await page.content()).not.toMatch(/\/Users\/|\/Volumes\//);
  await expect(page.locator('footer')).toContainText('Netlify, Inc.');
});

test('EXT-WEB-14: what members had is gone on the server: pages in every language, sign-in, actions, files and hooks; also for the signed-in operator', async ({ browser, page }) => {
  const order = '00000000-0000-4000-8000-000000000009';
  const closed = ['/library', `/library/${order}/history`, `/orders/${order}`, '/account', '/account/refunds', '/account/close', '/account/closed', '/login', '/login?next=%2Flibrary', '/login?next=%2Faccount', '/login?next=https%3A%2F%2Fexample.test%2Fstudio'];
  const { context, page: operatorPage } = await operator(browser);
  for (const path of [...closed, '/en/library', '/en/account', '/en/login', `/en/orders/${order}`, '/en/checkout/diary-000001']) {
    expect((await page.request.get(`${app}${path}`, { maxRedirects: 0 })).status(), path).toBe(404);
    expect((await operatorPage.request.get(`${app}${path}`, { maxRedirects: 0 })).status(), `operator ${path}`).toBe(404);
  }
  for (const path of ['orders', `orders/${order}`, 'refunds', 'downloads', 'payments', 'sales', 'settings/payment-accounts', 'settings/payments', 'settings/notices', 'settings/holidays', 'settings/privacy']) {
    expect((await operatorPage.request.get(`${app}/studio/${path}`, { maxRedirects: 0 })).status(), path).toBe(404);
    expect((await page.request.get(`${app}/studio/${path}`, { maxRedirects: 0 })).status(), `signed out ${path}`).toBe(307);
  }
  for (const path of ['/api/downloads', '/api/webhooks/paddle', '/api/studio/payments']) expect((await page.request.post(`${app}${path}`, { data: '{}' })).status(), path).toBeGreaterThanOrEqual(400);
  await operatorPage.goto('/studio');
  const menu = operatorPage.locator('aside').getByRole('navigation', { name: '운영 메뉴' });
  await expect(menu.getByRole('link')).not.toHaveCount(0);
  expect(await menu.innerText()).not.toMatch(/주문|환불|다운로드|결제|매출|회원/);
  await operatorPage.goto('/studio/settings/readiness');
  expect(await operatorPage.locator('main').innerText()).not.toMatch(/회원 탈퇴|처리할 환불|계좌이체/);
  for (const link of await menu.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href')!))) expect((await operatorPage.request.get(`${app}${link}`)).status(), link).toBe(200);
  await context.close();
  expect((await state()).rpc.filter((call: { name: string }) => /place_|card_|refund_request|report_transfer/.test(call.name) && call.name !== 'studio_card_settings')).toEqual([]);
});

test('EXT-WEB-15: without Studio’s own links the owner’s Gumroad listings open at the right month and the right diary length', async ({ page }) => {
  const at = async (path: string) => { expect((await page.goto(`${bare}${path}`))!.status(), path).toBe(200); return page.locator(buy); };
  for (const month of [1, 7, 12]) {
    const two = String(month).padStart(2, '0'), name = ['January', 'July', 'December'][[1, 7, 12].indexOf(month)];
    await expect(await at(`/books/bimoji-monthly-${two}`)).toHaveAttribute('href', `https://chrisholic.gumroad.com/l/bimoji-japanese-handwriting?variant=${encodeURIComponent(`${month}월호`)}`);
    await expect(page.locator('[data-offer-price=one]')).toHaveText('$3.99');
    await expect(await at(`/en/books/korean-handwriting-${two}`)).toHaveAttribute('href', `https://chrisholic.gumroad.com/l/korean-handwriting-365-en?variant=${name}`);
  }
  await page.goto(`${bare}/books`);
  await expect(page.locator('main a[href^="/books/bimoji-monthly-"]').filter({ hasText: '$3.99' })).toHaveCount(12);
  await page.goto(`${bare}/en/books`);
  await expect(page.locator('main a[href*="/books/korean-handwriting-"]').filter({ hasText: '$3.99' })).toHaveCount(12);
  await expect(await at('/free-workbook')).toHaveCount(0);
  // The five colours of one length are one purchase: the same address, and the page says so.
  const hrefs = new Set<string>();
  for (const slug of ['diary-000001', 'diary-000002', 'diary-000003', 'diary-000004', 'diary-000005']) { hrefs.add((await (await at(`/products/${slug}`)).first().getAttribute('href'))!); await expect(page.locator('[data-offer-colours]')).toHaveText('한 번 구매하면 다섯 가지 색상을 모두 받습니다.'); }
  expect([...hrefs]).toEqual([listing('bxgvye', '1년 날짜형 2027 (5가지 색상)')]);
  for (const [path, text] of [['/', '판매 중'], ['/en', 'On sale']]) { await page.goto(`${bare}${path}`); await expect(page.locator('[data-shelf=diaries]'), path).toHaveText(text); }
});

test('EXT-WEB-12: the approved home page keeps its three-cover shelf tile whole and centred', async ({ page }) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(bare);
    const fan = page.locator('main [role="img"]').filter({ has: page.locator('img:nth-child(3)') }).first();
    await fan.scrollIntoViewIfNeeded();
    const [left, right] = await fan.evaluate((node) => {
      const tile = node.parentElement!.getBoundingClientRect(), covers = [...node.children].map((cover) => cover.getBoundingClientRect());
      return [covers[0].left - tile.left, tile.right - covers[2].right];
    });
    expect(Math.abs(left - right), `centred at ${width}`).toBeLessThanOrEqual(3);
    expect(left, `whole at ${width}`).toBeGreaterThanOrEqual(-6);
  }
});

test('EXT-WEB-13: the line break a free Netlify deploy writes into <head> does not make React redraw the page; the comment and badge tag stay', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let changed = false;
  await page.route(`${bare}/about`, async (route) => {
    const response = await route.fetch(), html = await response.text();
    const body = html.replace('<meta charSet="utf-8"/>', '<meta charSet="utf-8"/>\n<!-- hosting comment -->').replace('</html>', '</html><script data-hosting-badge></script>');
    changed = body !== html && body.includes('<!-- hosting comment -->');
    await route.fulfill({ response, body });
  });
  await page.goto(`${bare}/about`);
  await page.waitForLoadState('networkidle');
  expect(changed).toBe(true);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.head.innerHTML.includes('hosting comment'))).toBe(true);
  await expect(page.locator('[data-hosting-badge]')).toHaveCount(1);
});

test('EXT-WEB-LAYOUT: button labels sit in the middle; a sentence that quotes a Korean label stays one running sentence', async ({ page }) => {
  await control({ locales: { en: true, ja: true } });
  for (const width of [390, 1440]) for (const prefix of ['', '/en', '/ja']) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${app}${prefix}/products/diary-000001`);
    const offset = await page.locator('[data-offer-state] a[data-offer]').evaluateAll((all) => all.flatMap((a) => {
      const label = a.querySelector('.mantine-Button-label'); if (!label) return [];
      const box = a.getBoundingClientRect(), text = label.getBoundingClientRect();
      return [Math.abs((box.top + box.bottom) / 2 - (text.top + text.bottom) / 2)];
    }));
    expect(offset.length, `${prefix} ${width}`).toBeGreaterThan(0);
    expect(Math.max(...offset), `${prefix} ${width}`).toBeLessThanOrEqual(2);
    if (prefix) expect(await page.locator('[data-diary-contents] span[lang=ko]').evaluateAll((all) => all.every((span) => getComputedStyle(span).display === 'inline'))).toBe(true);
  }
  await control({ locales: 'reset' }); await control({ locales: { en: true } });
});

// The English edition's pictures are not in the repository (DEC-125): this runs where the build has them.
test('EXT-WEB-EDITIONS: the inside pages follow the chosen edition in every language; colour, page and scroll position stay', async ({ page }) => {
  await control({ locales: { en: true, ja: true } });
  const choice = page.locator('[data-edition-choice]'), one = (code: string) => page.locator(`[data-edition-option=${code}]`), figures = page.locator('[data-figures] img');
  // A made picture is named after its content (lib/shop/pictures.json); the list says which file it was made from.
  const made = new Map(Object.entries(JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as Record<string, { id: string }>).map(([key, { id }]) => [id, key]));
  const folderOf = (src: string) => /previews\/(diary(?:-en)?)\//.exec(made.get(/shop-pictures\/(?:p\/)?([0-9a-f]{16})-/.exec(src)?.[1] ?? '') ?? decodeURIComponent(src))?.[1];
  const folder = async () => [...new Set((await figures.evaluateAll((all) => all.map((img) => img.getAttribute('src') ?? ''))).map(folderOf))];
  const folders = { ko: 'diary', en: 'diary-en' }, store = { ko: 'bxgvye', en: 'juwpdo' };
  for (const [prefix, names, first, other] of [['', ['한국어판', '영어판'], 'ko', 'en'], ['/en', ['English edition', 'Korean edition'], 'en', 'ko'], ['/ja', ['韓国語版', '英語版'], 'ko', 'en']] as const) {
    await page.goto(`${app}${prefix}/products/diary-000006`);
    await expect(choice.getByRole('button')).toHaveText([...names]);
    await expect(one(first)).toHaveAttribute('aria-pressed', 'true');
    expect(await folder(), prefix).toEqual([folders[first]]);
    await expect(page.locator(buy)).toHaveAttribute('href', new RegExp(store[first]));
    const count = await figures.count(), top = () => choice.evaluate((node) => Math.round(node.getBoundingClientRect().top));
    expect(count).toBeGreaterThanOrEqual(5);
    await one(other).scrollIntoViewIfNeeded();
    const before = await top();
    await one(other).click();
    // Pictures and the one buy button change together: what is seen is what is bought.
    await expect(page.locator(buy)).toHaveAttribute('href', new RegExp(store[other]));
    await expect(page.locator(buy)).toHaveCount(1);
    expect(await folder(), prefix).toEqual([folders[other]]);
    expect(await figures.count()).toBe(count);
    expect(Math.abs(await top() - before), 'nothing moves under the pointer').toBeLessThanOrEqual(1);
  }
  // Another colour is another product page: the edition stays chosen, and the page does not jump.
  await page.goto(`${app}/products/diary-000006`);
  await one('en').click();
  await page.locator('[data-diary-colours]').scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY), from = page.url();
  await page.locator('[data-diary-colours] a').first().click();
  await expect(page).not.toHaveURL(from);
  expect(Math.abs(await page.evaluate(() => window.scrollY) - y)).toBeLessThanOrEqual(2);
  await expect(one('en')).toHaveAttribute('aria-pressed', 'true');
  expect(await folder()).toEqual(['diary-en']);
  // The large view shows the English page too.
  await figures.first().click();
  await expect.poll(async () => folderOf((await page.locator('[data-shop-viewer] img').first().getAttribute('src')) ?? '')).toBe('diary-en');
  await page.keyboard.press('Escape');
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), `${width}`).toBeLessThanOrEqual(0); }
  await control({ locales: 'reset' }); await control({ locales: { en: true } });
});

test('AI-WEB-01: the assistant is saved apart from the main number, shown in three languages with its notices, and leaves no trace when switched off', async ({ browser, page: visitor, request }) => {
  const main = '0508-0000-0001', ai = '070-0000-0002', read = async (path: string) => (await request.get(app + path)).text();
  await control({ locales: { en: true, ja: true }, shop: { ai: [], sellerPending: ['support_phone', 'support_email'], seller: { business_name: '합성상점 코코', support_email: 'help@example.test' } } });
  const { context, page } = await operator(browser);
  await page.goto('/studio/settings/seller');
  // Typed again until the form answers: under load the first keys can come before the page is ready for them.
  await expect(async () => {
    const box = page.getByRole('textbox', { name: '고객 문의 전화' }); await box.fill(''); await box.fill('01000000001'); await box.blur();
    await expect(page.getByText('휴대전화 번호는 공개할 수 없습니다').first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('textbox', { name: '고객 문의 전화' }).fill(main);
  await page.getByRole('button', { name: '변경 내용 확인' }).click();
  await page.getByRole('button', { name: '공개 정보 저장' }).click();
  await expect(page.getByRole('status').filter({ hasText: '공개 정보를 저장했습니다' })).toBeVisible();
  const form = page.locator('[data-ai-form]'), box = page.locator('[data-ai-support]');
  const save = async (on: boolean) => { if (on) await form.getByLabel(/직접 전화해/).check(); await form.getByLabel('바뀔 내용을 확인했습니다').check(); await form.getByRole('button', { name: 'AI 상담 저장' }).click(); await expect(box.getByRole('status').filter({ hasText: '저장했습니다' })).toBeVisible(); };
  await form.getByLabel('AI 상담 전화번호').fill(main);
  await form.getByLabel('바뀔 내용을 확인했습니다').check();
  await form.getByRole('button', { name: 'AI 상담 저장' }).click();
  await expect(form.getByRole('alert')).toContainText('대표전화와 같습니다');
  await page.reload();
  await form.getByLabel('AI 상담 전화번호').fill(ai);
  await save(false);
  await expect(box).toHaveAttribute('data-ai-support', 'off');
  for (const path of ['/', '/en', '/ja', '/about', '/en/about', '/ja/about']) {
    const html = await read(path);
    expect(html, path).toContain('href="tel:050800000001"'); expect(html, path).not.toMatch(/대표전화 \(준비중|General inquiries \(Coming|代表電話 （準備中|070-?0000|data-ai-/);
  }
  await page.reload();
  await form.getByRole('switch').click();
  await save(true);
  await page.reload();
  await expect(form.getByLabel('AI 상담 전화번호')).toHaveValue(ai);
  for (const [path, label, words] of [['/', 'AI 상담 코코', /통화 내용은 녹음됩니다/], ['/en', 'AI Assistant · COCO', /Calls are recorded/], ['/ja', 'AI電話サポート・ココ', /通話は録音されます/]] as const) {
    await visitor.goto(app + path);
    const contact = visitor.locator('footer [data-ai-contact]');
    await expect(contact, path).toContainText(`${label} ${ai}`); await expect(contact.locator('[data-ai-notice]')).toHaveText(words);
    await expect(contact.locator('a')).toHaveAttribute('href', 'tel:07000000002');
    await expect(visitor.locator('footer a[href="tel:050800000001"]')).toHaveText(main);
    await expect(visitor.locator('footer a[href="mailto:help@example.test"]')).toBeVisible();
    expect((await visitor.locator('script[type="application/ld+json"]').allTextContents()).join(), path).not.toMatch(/0000000|070-|0508/);
    await visitor.goto(`${app}${path === '/' ? '' : path}/about`);
    await expect(visitor.locator('main [data-ai-contact]')).toContainText(ai); await expect(visitor.locator('main [data-ai-notice]')).toHaveText(words);
    for (const width of widths) { await visitor.setViewportSize({ width, height: 900 }); expect(await overflow(visitor), `${path} ${width}`).toBe(0);
      expect(await visitor.locator('a[href^="tel:"]').evaluateAll((links) => links.every((link) => link.getClientRects().length === 1)), `${path} ${width}: a number stays on one line`).toBe(true); }
  }
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), `studio ${width}`).toBe(0); }
  await box.locator('[data-ai-history] summary').click();
  await box.locator('[data-ai-row="1"]').getByRole('checkbox').check();
  await box.locator('[data-ai-row="1"]').getByRole('button', { name: '되돌리기' }).click();
  await expect(box).toHaveAttribute('data-ai-support', 'off');
  for (const path of ['/', '/en', '/ja', '/about', '/terms', '/en/privacy']) expect(await read(path), path).not.toMatch(/070-?0000|data-ai-contact/);
  await context.close();
});

test('EXT-WEB-21: the large picture has its place before its file arrives, so nothing moves', async ({ browser }) => {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ baseURL: app, viewport: { width, height: 900 } }), page = await context.newPage(), first = page.locator('[data-shop-gallery] img').first();
    const size = async () => { const box = (await first.boundingBox())!; return [Math.round(box.width), Math.round(box.height)]; };
    let go = () => {}; const held = new Promise<void>((resolve) => { go = resolve; });
    await page.route((url) => /\/(_next\/image|shop-pictures\/)/.test(url.href), async (route) => { await held; await route.continue().catch(() => undefined); });
    await page.goto(paidWorkbook, { waitUntil: 'domcontentloaded' });
    await expect(first).toBeVisible(); const before = await size();
    expect(before[0]).toBeGreaterThan(250); expect(await first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(0);
    go(); await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await size()).toEqual(before);
    await context.close();
  }
});

// The made pictures are on the owner's computer only; the mock storage sends them from there.
const madeHere = existsSync('pictures/made'), storagePicture = /\/storage\/v1\/object\/public\/shop-pictures\/p\//, lookAtAll = async (images: import('@playwright/test').Locator) => images.evaluateAll(async (list) => { for (const img of list as HTMLImageElement[]) { img.scrollIntoView({ block: 'center', inline: 'center' }); for (let n = 0; n < 80 && !(img.complete && img.naturalWidth); n += 1) await new Promise((done) => setTimeout(done, 50)); } });
test('EXT-WEB-20: product pictures come straight from the storage; without a database the originals are used; every one is shown, also enlarged', async ({ browser }) => {
  test.skip(!madeHere, 'the made pictures are not in the repository (scripts/shop-pictures.mjs)');
  for (const [base, fromStorage] of [[app, true], [bare, false]] as const) {
    const context = await browser.newContext({ baseURL: base, viewport: { width: 1200, height: 900 } }), page = await context.newPage(), asked: string[] = [];
    page.on('request', (request) => { if (request.resourceType() === 'image') asked.push(request.url()); });
    await page.goto(paidWorkbook); await page.waitForLoadState('networkidle');
    const gallery = page.locator('[data-shop-gallery] img');
    await expect(gallery.first()).toBeVisible(); await lookAtAll(gallery);
    const shown = await gallery.evaluateAll((list) => (list as HTMLImageElement[]).map((img) => [img.naturalWidth > 0, img.currentSrc]));
    expect(shown.length).toBeGreaterThan(5); for (const [seen, from] of shown) { expect(seen).toBe(true); expect(storagePicture.test(String(from))).toBe(fromStorage); }
    expect(asked.some((url) => url.includes('/_next/image'))).toBe(!fromStorage); expect(asked.filter((url) => url.includes('/api/shop-picture'))).toEqual([]);
    await page.locator('[data-shop-gallery] a').first().click();
    await expect.poll(() => page.locator('[data-shop-viewer] img').evaluate((img: HTMLImageElement) => img.naturalWidth > 0)).toBe(true);
    await expect(page.locator('[data-shop-viewer] [role=alert]')).toHaveCount(0);
    await context.close();
  }
});

test('EXT-WEB-22: whatever goes wrong with the storage: asked twice at most, then the original of this site, else a card of the same size; nothing moves and the button stays', async ({ browser }) => {
  test.setTimeout(120_000);
  type Answer = (route: import('@playwright/test').Route) => Promise<void>;
  const faults: Record<string, Answer> = {
    'connection refused': (route) => route.abort('connectionrefused'), 'network changed': (route) => route.abort('internetdisconnected'), 'file missing': (route) => route.fulfill({ status: 400, json: { statusCode: '404' } }),
    'server error': (route) => route.fulfill({ status: 503, body: '' }), 'over the free limit': (route) => route.fulfill({ status: 402, body: '' }), 'a spoiled copy in a cache': (route) => route.fulfill({ status: 200, contentType: 'image/avif', body: 'not a picture' }),
    'no answer': () => new Promise(() => undefined),
  };
  await Promise.all(Object.entries(faults).map(async ([name, answer]) => {
    const context = await browser.newContext({ baseURL: app, viewport: { width: 1200, height: 900 } }), page = await context.newPage(), first = page.locator('[data-shop-gallery] img').first(), asked = new Map<string, number>(), again = new Map<string, number>();
    let gone = true;
    await page.route(storagePicture, async (route) => { const at = new URL(route.request().url()).pathname; asked.set(at, (asked.get(at) ?? 0) + 1); if (new URL(route.request().url()).searchParams.has('again')) again.set(at, (again.get(at) ?? 0) + 1); if (gone) await answer(route); else await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1273"/>' }); });
    await page.goto(paidWorkbook, { waitUntil: 'domcontentloaded' });
    const buy = page.locator('[data-offer]').first(), sizes = () => page.locator('[data-shop-gallery] img').evaluateAll((list) => list.map((img) => [Math.round(img.getBoundingClientRect().width), Math.round(img.getBoundingClientRect().height)])), before = await sizes(), top = (await buy.boundingBox())!.y;
    await expect.poll(() => first.evaluate((img: HTMLImageElement) => (img.naturalWidth > 0 ? img.currentSrc : '')), { message: name, timeout: 25_000 }).toMatch(/\/covers\/bimoji-monthly-\d{2}\.jpg$/);
    await page.waitForTimeout(2500);
    (await sizes()).forEach(([w, h], at) => { expect(Math.abs(w - before[at][0]), name).toBeLessThanOrEqual(1); expect(Math.abs(h - before[at][1]), name).toBeLessThanOrEqual(1); });
    await page.evaluate(() => scrollTo(0, 0)); expect(Math.abs((await buy.boundingBox())!.y - top), name).toBeLessThanOrEqual(1); await expect(buy).toHaveAttribute('href', /^https:\/\//);
    const sum = [...asked.values()].reduce((a, b) => a + b, 0); await page.waitForTimeout(4000); expect([...asked.values()].reduce((a, b) => a + b, 0), `${name}: it does not go on asking`).toBe(sum);
    for (const [path, times] of asked) expect(times, `${name} ${path}`).toBeLessThanOrEqual(4); // twice for the large picture, twice for its thumbnail where both are the same file
    for (const [path, times] of again) expect(times, `${name} ${path}: one repeat for a file, however many places show it`).toBe(1);
    if (name !== 'no answer') expect(again.size, `${name}: it is asked again`).toBeGreaterThan(0);
    await context.close();
  }));
});

// The storage itself fails here, not a rule in the browser: such a rule switches the browser's cache off, and with it what this is about.
test('EXT-WEB-26: the one repeat of a file reaches the storage once, comes late too, and when it is never answered the original comes; a viewer opened later asks for nothing twice', async ({ browser }) => {
  test.skip(!madeHere, 'the made pictures are not in the repository (scripts/shop-pictures.mjs)'); test.setTimeout(90_000);
  try {
    for (const [name, wait] of [['at once', 0], ['late', 3000], ['never', null]] as const) {
      await control({ pictures: { wait, asked: {} } });
      const context = await browser.newContext({ baseURL: app, viewport: { width: 1200, height: 900 } }), page = await context.newPage(), first = page.locator('[data-shop-gallery] img').first();
      const asked = async () => Object.entries((await (await fetch(`${mock}/__state`)).json()).pictures.asked as Record<string, number>).filter(([url]) => url.includes('again='));
      await page.goto(paidWorkbook, { waitUntil: 'domcontentloaded' }); const before = (await first.boundingBox())!;
      await expect.poll(() => first.evaluate((img: HTMLImageElement) => (img.naturalWidth > 0 ? img.currentSrc : '')), { message: name, timeout: 20_000 }).toMatch(wait === null ? /\/covers\/bimoji-monthly-\d{2}\.jpg$/ : /again=\d+$/);
      expect(Math.abs((await first.boundingBox())!.height - before.height), name).toBeLessThanOrEqual(1); await expect(first).not.toHaveAttribute('data-missing', '');
      await page.locator('[data-shop-gallery] a').first().click();
      await expect.poll(() => page.locator('[data-shop-viewer] img').evaluate((img: HTMLImageElement) => img.naturalWidth > 0 && !img.currentSrc.startsWith('data:')), { message: `${name}, enlarged`, timeout: 20_000 }).toBe(true);
      await page.waitForTimeout(1500);
      const repeats = await asked(), files = repeats.map(([url]) => url.split('?')[0]);
      expect(files.length, name).toBeGreaterThan(0); expect(new Set(files).size, `${name}: one new address for a file`).toBe(files.length);
      for (const [url, times] of repeats) expect(times, `${name} ${url}`).toBe(1);
      await context.close();
    }
  } finally { await control({ pictures: null }); }
});

test('EXT-WEB-24: with neither the storage nor the original a card says so in the page’s language, is as large as the picture, and gives way when the connection is back', async ({ browser }) => {
  for (const [prefix, words] of [['', '그림을 불러오지 못했습니다'], ['/en', 'This picture did not load'], ['/ja', '画像を読み込めませんでした']] as const) {
    await control({ locales: { en: true, ja: true } });
    const context = await browser.newContext({ baseURL: app, viewport: { width: 390, height: 844 } }), page = await context.newPage(), first = page.locator('[data-shop-gallery] img').first();
    let gone = true;
    await page.route((url) => storagePicture.test(url.pathname) || url.pathname.startsWith('/api/shop-picture'), (route) => (gone ? route.abort('internetdisconnected') : route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1273"/>' })));
    await page.goto(prefix ? `${prefix}/books/${prefix === '/en' ? 'korean-handwriting-05' : 'korean-handwriting-ja-05'}` : paidWorkbook, { waitUntil: 'domcontentloaded' });
    const before = (await first.boundingBox())!;
    await expect(first).toHaveAttribute('data-missing', '', { timeout: 15_000 }); const box = (await first.boundingBox())!;
    expect(Math.abs(box.width - before.width)).toBeLessThanOrEqual(1); expect(Math.abs(box.height - before.height)).toBeLessThanOrEqual(1); expect(await first.getAttribute('alt')).toBeTruthy();
    expect(decodeURIComponent((await first.getAttribute('src'))!)).toContain(words); await expect(page.locator('[data-pictures-lost]')).toContainText(words);
    if (process.env.COCONENNE_SHOTS) { await first.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.COCONENNE_SHOTS, `picture-lost${prefix.replace('/', '-') || '-ko'}.png`) }); }
    await page.locator('[data-shop-gallery] a').first().click();
    await expect(page.locator('[data-shop-viewer] [role=alert]')).toBeVisible({ timeout: 10_000 }); await page.keyboard.press('Escape');
    gone = false; await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(first).not.toHaveAttribute('data-missing', ''); await expect.poll(() => first.evaluate((img: HTMLImageElement) => (img.naturalWidth > 0 ? img.currentSrc : ''))).toMatch(storagePicture); await expect(page.locator('[data-pictures-lost]')).toHaveCount(0);
    await context.close();
  }
  await control({ locales: 'reset' }); await control({ locales: { en: true } });
});

test('EXT-WEB-25: this site gives an original only for a product that is public, and only one of the approved ones', async ({ request }) => {
  const ask = async (path: string) => { const answer = await request.get(`${app}/api/shop-picture${path}`, { maxRedirects: 0 }); return [answer.status(), answer.headers().location ?? '']; };
  for (const path of ['/covers/bimoji-monthly-01.jpg', '/previews/bimoji-monthly-01-p03.jpg', '/covers/bimoji-free-workbook.jpg', '/covers/korean-handwriting-en-05.jpg', '/previews/korean-handwriting/ja-05.jpg']) expect(await ask(path), path).toEqual([307, path]);
  for (const path of ['/previews/workbook-en/en-01-p002.jpg', '/previews/workbook-ja/ja-01-p002.jpg', '/previews/diary-en-covers/x.jpg', '/covers/nothing.jpg', '/covers/%2e%2e/og/x.png', '/portfolio/x.webp']) expect((await ask(path))[0], path).toBe(404);
});

test('EXT-WEB-23: a slow picture that is coming is not thrown away, also when this site cannot send it either', async ({ browser }) => {
  test.setTimeout(60_000);
  await Promise.all([[3000, true], [9000, false]].map(async ([delay, ownWorks]) => {
    const context = await browser.newContext({ baseURL: app, viewport: { width: 1200, height: 900 } }), page = await context.newPage(), first = page.locator('[data-shop-gallery] img').first();
    await page.route(storagePicture, async (route) => { await new Promise((done) => setTimeout(done, delay as number)); await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1273"/>' }).catch(() => undefined); });
    if (!ownWorks) await page.route((url) => url.pathname.startsWith('/api/shop-picture'), (route) => route.abort('failed'));
    await page.goto(paidWorkbook, { waitUntil: 'domcontentloaded' });
    await expect.poll(() => first.evaluate((img: HTMLImageElement) => (img.naturalWidth > 0 ? img.currentSrc : '')), { timeout: 20_000 }).toMatch(storagePicture);
    expect(await page.locator('[data-shop-gallery] img').first().getAttribute('data-missing')).toBeNull();
    await context.close();
  }));
});
