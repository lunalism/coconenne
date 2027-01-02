// What is counted as a visit, with the real tracker and a collector on this computer (tests/support/mock-supabase.mjs).
// 3289: the site as it is, three languages, collection on. Nothing is sent outside.
import { expect, test, type BrowserContext, type Page } from './support/browser-test';
import { seedDiaries } from './support/diary-fixture.mjs';

const app = 'http://127.0.0.1:3289', mock = 'http://127.0.0.1:54330';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
type Sent = { type: string; payload: { url: string; referrer?: string; name?: string; data?: object } & Record<string, unknown> };
const sends = async () => (await (await fetch(`${mock}/__state`)).json()).umamiSends as Sent[];
const urls = async () => (await sends()).map((one) => one.payload.url.slice(app.length));
const two = (n: number) => String(n).padStart(2, '0'), months = Array.from({ length: 12 }, (_, index) => two(index + 1));
const products = [...['bimoji-monthly-', 'korean-handwriting-', 'korean-handwriting-ja-'].flatMap((head) => months.map((month) => `/books/${head}${month}`)), ...Array.from({ length: 55 }, (_, index) => `/products/diary-${String(index + 1).padStart(6, '0')}`)];
const free = ['/free-workbook', '/free-workbook/korean-handwriting', '/free-workbook/korean-handwriting-ja'];
const inLanguage = (code: string, path: string) => (code === 'ko' ? path : `/${code}${path === '/' ? '' : path}`);
const settled = (page: Page) => page.waitForTimeout(600);
/** The address this page says it may be counted under. */
const marked = (html: string) => [...html.matchAll(/data-countable="([^"]*)"/g)].map(([, path]) => path);

// Whatever a page would ask of anybody outside this computer is refused by the browser's proxy (support/no-outside.mjs) and fails the
// test. It is only listened to here: a route of Playwright's holds every request for a moment, and WebKit then drops a report that is
// sent while the next page opens (VISITS-05).
const outside: string[] = [], refused = async () => ((await (await fetch('http://127.0.0.1:54329/__state')).json()).refused as string[]).filter((one) => !one.includes('barrier-check.invalid')).length; let before = 0;
test.beforeEach(async ({ context }) => { outside.length = 0; before = await refused(); context.on('request', (one) => { const { protocol, hostname } = new URL(one.url()); if (protocol.startsWith('http') && hostname !== '127.0.0.1') outside.push(one.url()); }); });
test.afterEach(async () => { expect(outside).toEqual([]); expect(await refused()).toBe(before); });

test.beforeAll(async () => { await control({ products: [], shop: 'reset' }); await seedDiaries(mock); });
test.beforeEach(async () => { await control({ umamiSends: [] }); });
test.afterAll(async () => { await control({ shop: 'reset', products: [] }); });

test('VISITS-03: all 91 products and the three free workbooks in three languages say their own address once; lost pages and pages behind a sign-in say nothing', async ({ request }) => {
  test.setTimeout(150_000);
  expect(products).toHaveLength(91);
  const paths = ['ko', 'en', 'ja'].flatMap((code) => [...products, ...free].map((path) => inLanguage(code, path))), wrong: string[] = []; let at = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (at < paths.length) { const path = paths[at++], answer = await request.get(app + path, { maxRedirects: 0 }), said = marked(await answer.text()); if (answer.status() !== 200 || said.length !== 1 || said[0] !== path) wrong.push(`${path}: ${answer.status()} ${said}`); } }));
  expect(wrong).toEqual([]);
  for (const path of ['/books/bimoji-monthly-13', '/en/books/not-there', '/products/diary-000099', '/ja/products/secret-book', '/login', '/studio']) expect(marked(await (await request.get(app + path)).text()), path).toEqual([]);
});

test('VISITS-04: one view is one record: languages, a reload, the way back, moves inside and a lost page', async ({ page }) => {
  await page.goto(`${app}/books?email=reader%40example.test`, { referer: 'https://www.google.com/search?q=reader%40example.test' });
  await expect.poll(urls).toEqual(['/books']); expect((await sends())[0].payload.referrer).toBe('https://www.google.com');
  for (const [code, path] of [['en', '/en/books'], ['ja', '/ja/books'], ['ko', '/books']]) { const before = (await urls()).length; await page.locator(`header nav a[hreflang="${code}"]`).first().click(); await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`)); await expect.poll(async () => (await urls()).slice(before)).toEqual([path]); }
  await page.goto(`${app}/en/books`); await expect.poll(async () => (await urls()).at(-1)).toBe('/en/books'); await settled(page); await control({ umamiSends: [] });
  await page.reload(); await expect.poll(urls).toEqual(['/en/books']);
  await page.locator('main a[href="/en/books/korean-handwriting-03"]').first().click(); await expect(page).toHaveURL(`${app}/en/books/korean-handwriting-03`); await expect.poll(urls).toEqual(['/en/books', '/en/books/korean-handwriting-03']);
  await page.goBack(); await expect.poll(urls).toEqual(['/en/books', '/en/books/korean-handwriting-03', '/en/books']);
  await page.goto(`${app}/en/books/not-there`); await settled(page); await page.goto(`${app}/en/login`); await settled(page);
  const all = await sends(); expect(all).toHaveLength(3); for (const one of all) expect(one.payload.referrer, 'a move inside is not where a visitor came from').toBeUndefined();
  expect(JSON.stringify(all)).not.toMatch(/reader|example\.test|site-cache|not-there|login|\?/);
});

test('VISITS-05: each free workbook is counted where it is read; its download button is a click, and the link to an outside shop is none', async ({ page }) => {
  for (const [path, button] of [['/free-workbook', true], ['/en/free-workbook/korean-handwriting', true], ['/ja/free-workbook/korean-handwriting-ja', false]] as const) {
    await control({ umamiSends: [] }); await page.goto(app + path); await expect.poll(urls).toEqual([path]);
    const link = page.locator('main a[href$=".pdf"]').first();
    if (!button) { await expect(link).toHaveCount(0); continue; }
    await link.click(); await expect.poll(async () => (await sends()).filter((one) => one.payload.name).map((one) => [one.payload.name, one.payload.data, one.payload.url.slice(app.length)])).toEqual([['free_pdf_click', { placement: 'top' }, path]]);
  }
});

test('VISITS-06: a browser taken out loads nothing and sends nothing, also in the middle of a visit, and is counted again when it is put back', async ({ browser }) => {
  const visit = async (value: string | null, name = 'cn-visit-count') => { const context = await browser.newContext(); if (value) await context.addInitScript(([key, text]) => localStorage.setItem(key, text), [name, value]); const page = await context.newPage(), asked: string[] = []; page.on('request', (one) => { if (one.url().includes('/umami/')) asked.push(one.url()); }); return { context, page, asked }; };
  for (const name of ['cn-visit-count', 'umami.disabled']) { const out = await visit('off', name); for (const path of ['/', '/en/books', '/free-workbook']) { await out.page.goto(app + path); await settled(out.page); } expect(out.asked, name).toEqual([]); await out.context.close(); }
  expect(await sends()).toEqual([]);
  const back = await visit('on'); await back.page.goto(`${app}/free-workbook`); await expect.poll(urls).toEqual(['/free-workbook']);
  await back.page.evaluate(() => { Object.getPrototypeOf(localStorage).setItem.call(localStorage, 'cn-visit-count', 'off'); });
  await back.page.evaluate(() => window.umami?.track((one: Record<string, unknown>) => one)); await back.page.locator('main a[href$=".pdf"]').first().click(); await settled(back.page); expect(await urls()).toEqual(['/free-workbook']);
  await back.context.close();
});

test('VISITS-07: without the collector, or with one that never answers, every page and button works as before', async ({ browser }) => {
  const open = async (stop: (context: BrowserContext) => Promise<unknown>) => {
    const context = await browser.newContext(), page = await context.newPage(), troubles: string[] = []; page.on('pageerror', (error) => troubles.push(error.message)); await stop(context);
    await page.goto(`${app}/en/books`); await page.locator('main a[href="/en/books/korean-handwriting-03"]').first().click(); await expect(page).toHaveURL(`${app}/en/books/korean-handwriting-03`); await expect(page.locator('main h1')).toBeVisible();
    await page.goto(`${app}/free-workbook`); await settled(page); const leaves = page.waitForRequest(/\.pdf$/); await page.locator('main a[href$=".pdf"]').first().click(); await leaves;
    expect(troubles).toEqual([]); await context.close();
  };
  await open((context) => context.route('**/umami/**', (route) => route.abort()));
  await open((context) => context.route('**/umami/api/send', (route) => route.fulfill({ status: 503, body: 'down' })));
  await open((context) => context.route('**/umami/api/send', () => { /* no answer at all */ }));
});

test('VISITS-08: a browser is taken out and put back by hand without a sign-in, and is told what holds', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage(), device = page.locator('[data-visit-device]');
  const answer = await page.goto(`${app}/visit-settings`); expect(answer!.status()).toBe(200); expect(page.url()).toBe(`${app}/visit-settings`); expect(await answer!.text()).toMatch(/<meta name="robots" content="noindex/);
  await expect(device).toHaveAttribute('data-visit-device', 'unset'); await expect(device).toContainText('제외 안 함');
  await expect(device).toContainText('이 선택은 주소마다 따로 저장되므로'); // 127.0.0.1 is not the real site
  const button = device.getByRole('button'); expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await button.click(); await expect(device).toHaveAttribute('data-visit-device', 'off'); await expect(device).toContainText('집계 제외');
  await page.goto(`${app}/en/books`); await settled(page); expect(await sends()).toEqual([]);
  await page.goto(`${app}/visit-settings`); await expect(device).toHaveAttribute('data-visit-device', 'off'); // kept
  await device.getByRole('button', { name: '이 기기도 세기' }).click(); await expect(device).toHaveAttribute('data-visit-device', 'on');
  await page.goto(`${app}/en/books`); await expect.poll(urls).toEqual(['/en/books']);
  // The tracker's own mark is told as well, and goes with the same button; no customer page leads here.
  await page.evaluate(() => localStorage.setItem('umami.disabled', '1')); await page.goto(`${app}/visit-settings`); await expect(device).toHaveAttribute('data-visit-device', 'off');
  await device.getByRole('button', { name: '이 기기도 세기' }).click(); expect(await page.evaluate(() => localStorage.getItem('umami.disabled'))).toBeNull();
  for (const path of ['/', '/books', '/en']) { await page.goto(app + path); await expect(page.locator('a[href*="visit-settings"]')).toHaveCount(0); }
  await context.close();
  const shut = await browser.newContext(); await shut.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('shut'); } }));
  const closed = await shut.newPage(); await closed.goto(`${app}/visit-settings`); await expect(closed.locator('[data-visit-device]')).toHaveAttribute('data-visit-device', 'blocked'); await expect(closed.locator('[data-visit-device]').getByRole('button')).toBeDisabled(); await shut.close();
});

test('VISITS-09: a browser of the tests cannot reach anybody outside, in any context, without a rule of its own', async ({ browser }) => {
  // Names that exist nowhere: were the barrier missing, nothing would be sent to anybody either.
  const gate = mock.replace('54330', '54329'), refused = async () => ((await (await fetch(`${gate}/__state`)).json()).refused as string[]).filter((one) => one.includes('barrier-check.invalid'));
  const before = (await refused()).length, context = await browser.newContext(), page = await context.newPage(); await page.goto(`${app}/faq`);
  const ask = (address: string) => page.evaluate((url) => fetch(url, { method: 'POST', body: '{}', mode: 'no-cors' }).then(() => 'answered', () => 'failed'), address);
  await ask('http://barrier-check.invalid/api/send'); expect(await ask('https://barrier-check.invalid/api/send')).toBe('failed');
  const met = (await refused()).slice(before); expect(met.some((one) => one.startsWith('http://barrier-check.invalid'))).toBe(true); expect(met).toContain('barrier-check.invalid:443');
  await context.close();
});
