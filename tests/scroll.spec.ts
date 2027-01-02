// Scroll position between pages (DEC-095): a link opens the new page at its very top, back returns to the place that was
// left, a #target is honoured, and controls inside a page never move it. Every move is a real click after scrolling,
// in Chromium and in WebKit, against 3279 (Korean, English and Japanese shown for review, mock data).
import { noOutside } from './support/no-outside.mjs';
import { chromium, expect, test, webkit, type Browser, type Page } from '@playwright/test';
import { seedDiaries } from './support/diary-fixture.mjs';

const app = 'http://127.0.0.1:3279';
const mock = 'http://127.0.0.1:54329';
const reset = () => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', locales: 'reset' }) });
const y = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test.beforeAll(async () => { await reset(); await seedDiaries(mock); });
test.afterAll(reset);

/** Notes the scroll position of the first frames after the address changes: a middle of the page shown for one frame counts. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { frames: number[] }, from = location.pathname; w.frames = [];
  const tick = () => { if (location.pathname !== from) w.frames.push(Math.round(scrollY)); if (w.frames.length < 30) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const settled = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => [...document.images].filter((img) => { const r = img.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && !img.complete; }).length)).toBe(0);
};

/** Scrolls to the link, clicks it, expects the top of the new page, then (unless told otherwise) goes back to the same place. */
async function follow(page: Page, selector: string, { back = true, at, lands }: { back?: boolean; at?: number; lands?: string } = {}) {
  const link = page.locator(selector).filter({ visible: true }).first();
  if (at === undefined) await link.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  else await page.evaluate((top) => window.scrollTo(0, top), at);
  await settled(page);
  const from = page.url(), target = lands ?? new URL((await link.getAttribute('href'))!, from).pathname, what = `${new URL(from).pathname} → ${target}`;
  await watch(page);
  // The position at the click itself: Playwright may scroll a partly hidden link into view first.
  await page.evaluate(() => addEventListener('click', () => { (window as unknown as { left: number }).left = Math.round(scrollY); }, { capture: true, once: true }));
  await link.click();
  await expect.poll(() => new URL(page.url()).pathname, what).toBe(target);
  await expect(page.locator('h1')).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { frames: number[] }).frames.length >= 30);
  // (My library sends a signed-out visitor on to the sign-in page: the empty step in between is not a page.)
  if (!lands) expect(await page.evaluate(() => (window as unknown as { frames: number[] }).frames.filter((top) => top !== 0)), what).toEqual([]);
  await settled(page);
  expect(await y(page), what).toBe(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-page-change');
  if (!back) return;
  const before = await page.evaluate(() => (window as unknown as { left: number }).left);
  await page.goBack();
  await expect.poll(() => page.url()).toBe(from);
  // Exact on an idle computer; Chromium on a busy one has come to rest up to 54 px away, with the same card in view.
  await expect.poll(async () => Math.abs((await y(page)) - before), `back to ${what}`).toBeLessThanOrEqual(60);
  await page.waitForTimeout(250); // the restored page comes to rest before the next move
}

for (const [name, type] of [['chromium', chromium], ['webkit', webkit]] as const) test.describe(name, () => {
  let browser: Browser;
  test.beforeAll(async () => { browser = await type.launch({ proxy: noOutside }); });
  test.afterAll(async () => { await browser.close(); });

  for (const width of [1440, 390, 320]) for (const [locale, p] of [['ko', ''], ['en', '/en'], ['ja', '/ja']] as const)
    test(`SC-01 ${name} ${width} ${locale}: every link opens at the top, back returns to it`, async () => {
      test.setTimeout(180_000);
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      const free = locale === 'en' ? [`${p}/free-workbook`, `${p}/free-workbook/korean-handwriting`] : [`${p}/free-workbook`];
      await page.goto(`${app}${p || '/'}`);
      for (const path of [...free, `${p}/books`, `${p}/diaries`, `${p}/apps/mellow`, `${p}/projects`, `${p}/about`, `${p}/fonts/fumiune`]) await follow(page, `main a[href="${path}"]`);
      // The menu, scrolled less than the header's height: the new page must still start at 0.
      if (width === 1440) for (const path of [`${p}/books`, `${p}/projects`, `${p}/about`, `${p}/login`]) await follow(page, `header a[href="${path}"]`, { at: 46 });
      for (const path of [`${p}/books`, `${p}/projects`, `${p}/about`, `${p}/library`]) if (await page.locator(`footer a[href="${path}"]`).count()) await follow(page, `footer a[href="${path}"]`, path === `${p}/library` ? { back: false, lands: locale === 'ko' ? '/login' : path } : {});
      await page.goto(`${app}${p}/books`);
      await follow(page, `main a[href="${p}/books/bimoji-monthly-05"]`);
      if (locale !== 'ko') await follow(page, `main a[href="${p}/books/korean-handwriting-${locale === 'ja' ? 'ja-' : ''}05"]`);
      await follow(page, `main a[href="${p}/diaries"]`);
      await page.goto(`${app}${p}/diaries`);
      await follow(page, `main a[href*="/products/"] >> nth=4`);
      await page.goto(`${app}${p}/projects`);
      for (const path of [`${p}/apps/mellow`, `${p}/fonts/fumiune`]) await follow(page, `main a[href="${path}"]`);
      await context.close();
    });

  test(`SC-02 ${name}: a #target, the skip link and controls inside a page`, async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 844 } });
    const page = await context.newPage();
    const still = async (what: string, act: () => Promise<unknown>) => { const before = await y(page); expect(before, what).toBeGreaterThan(100); await act(); await page.waitForTimeout(400); expect(Math.abs((await y(page)) - before), what).toBeLessThanOrEqual(1); };
    const centre = (selector: string) => page.locator(selector).first().evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.goto(`${app}/apps/mellow`);
    await page.locator('main a[href="#try"]').click();
    await expect.poll(() => page.locator('#try').evaluate((element) => Math.abs(Math.round(element.getBoundingClientRect().top)))).toBeLessThanOrEqual(2);
    await centre('main details summary');
    await still('FAQ', () => page.locator('main details summary').first().click());
    await page.goto(`${app}/about`);
    await centre('main button[aria-pressed]');
    await still('tabs', () => page.locator('main button[aria-pressed="false"]').first().click());
    await page.goto(`${app}/free-workbook`);
    await centre('main a[href*="/previews/"]');
    await still('preview', async () => { await page.locator('main a[href*="/previews/"]').first().click(); await expect(page.locator('[data-preview-viewer]')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('[data-preview-viewer]')).toHaveCount(0); });
    await page.goto(`${app}/diaries`);
    await page.locator('main a[href*="/products/"]').first().click();
    await page.waitForURL(/\/products\//);
    const other = page.locator('main a[class*="swatchOption"]').first(), from = page.url();
    await centre('main a[class*="swatchOption"]');
    await still('diary colour', async () => { await other.click(); await expect.poll(() => page.url()).not.toBe(from); });
    await page.keyboard.press('Home');
    await page.locator('a[href="#main"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    await context.close();
  });
});
