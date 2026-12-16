// Cover images and narrow-screen layout found in the SEO Phase 3 review (session 60): the English homepage's cover
// dialogs render no <img> until opened; all 12 English monthly covers load with the right month; Korean diary cards
// fit 320 px. 3277: production-like, against the mock.
import { expect, test, type Page } from '@playwright/test';

const app = 'http://127.0.0.1:3277';
const mock = 'http://127.0.0.1:54329';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Every <img> in the document: its address, loaded size and whether it is rendered. */
const images = (page: Page) => page.evaluate(() => [...document.images].map((img) => ({
  src: img.getAttribute('src'), current: img.currentSrc, alt: img.alt, complete: img.complete,
  width: img.naturalWidth, height: img.naturalHeight, rendered: img.getClientRects().length > 0,
})));

/** Scrolls the page to the end in steps so lazy images load, then waits for every rendered image. */
async function loadAll(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) { await page.evaluate((top) => window.scrollTo(0, top), y); await page.waitForTimeout(50); }
  await page.waitForFunction(() => [...document.images].filter((img) => img.getClientRects().length > 0).every((img) => img.complete));
}

test.beforeAll(async () => { await control({ locales: { en: true } }); });
test.afterAll(async () => { await control({ locales: 'reset' }); });

test('IMG-01: /en has no src-less <img>; every rendered image loads; a cover dialog shows its own month', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const requested = new Map<string, number>();
  page.on('response', (response) => { if (/\/covers\/korean-handwriting-en-/.test(response.url())) requested.set(response.url(), response.status()); });
  await page.goto(`${app}/en`);
  // Before any dialog opens: no image without an address anywhere in the document.
  expect((await images(page)).filter((img) => !img.src)).toEqual([]);
  await loadAll(page);
  for (const img of (await images(page)).filter((img) => img.rendered)) {
    expect(img.width, img.alt || img.src!).toBeGreaterThan(0);
    expect(img.height, img.alt || img.src!).toBeGreaterThan(0);
  }
  for (const status of requested.values()) expect(status).toBe(200);
  // Each “View cover” opens its own month's cover: the alt names the month, the file is that month's.
  const buttons = page.locator('#books').getByRole('button', { name: /View cover/ });
  const count = await buttons.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await buttons.nth(i).click();
    const cover = page.getByRole('dialog').locator('img');
    await expect(cover).toHaveAttribute('src', /\/covers\/korean-handwriting-en-(\d\d)\.jpg$/);
    const src = (await cover.getAttribute('src'))!;
    const alt = (await cover.getAttribute('alt'))!;
    expect(alt, src).toContain(months[Number(/-(\d\d)\.jpg$/.exec(src)![1]) - 1]);
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    // The reserved shape matches the cover: no jump when it arrives.
    expect(await cover.evaluate((img: HTMLImageElement) => Math.abs(img.naturalWidth / img.naturalHeight - 900 / 1273))).toBeLessThan(0.01);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});

test('IMG-02: all 12 English monthly covers load on /en/books, each with its own month', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${app}/en/books`);
  await loadAll(page);
  const covers = (await images(page)).filter((img) => /korean-handwriting-en-\d\d\.jpg/.test(decodeURIComponent(img.current)));
  const found = new Set(covers.map((img) => /korean-handwriting-en-(\d\d)\.jpg/.exec(decodeURIComponent(img.current))![1]));
  expect([...found].sort()).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
  for (const img of covers) expect(img.width, img.current).toBeGreaterThan(0);
  // Each month's card links to that month's own preview page.
  for (let month = 1; month <= 12; month++) {
    const slug = `korean-handwriting-${String(month).padStart(2, '0')}`;
    const card = page.locator(`a[href="/en/books/${slug}"]`).first();
    await expect(card).toContainText(months[month - 1]);
  }
});

test('IMG-03: Korean and English diary cards fit the screen at 320 px; ranges into another year break at the dash', async ({ page }) => {
  await control({ shop: 'reset', consent: true });
  await control({ shop: { seed: 'two', product: false } });
  await control({ shop: { addProducts: [2028, 2030].map((yearTo, index) => ({
    id: `5e5e5e5e-0000-4000-8000-0000000000e${index}`, slug: `diary-0000e${index}`, title: `TEST ONLY 다이어리 ${yearTo}`,
    description: 'TEST ONLY', cover_path: null, sort_order: 1000 + index, price_krw: 12000, status: 'published', category: 'diary',
    duration_months: (yearTo - 2026) * 12, dated: true, year_from: 2027, month_from: 1, year_to: yearTo, month_to: 12, colour: 'sage',
    issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
    asset: { id: `6f6f6f6f-0000-4000-8000-0000000000e${index}`, object_path: `test/diary-0000e${index}.pdf`, byte_length: 1000, sha256: String(index).repeat(64) },
  })) } });
  try {
    for (const width of [320, 360, 375, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/diaries', '/en/diaries']) {
        await page.goto(`${app}${path}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBe(0);
        // No card text runs past its own card.
        const spill = await page.evaluate(() => [...document.querySelectorAll('[data-diary-catalog] a')].flatMap((card) => {
          const box = card.getBoundingClientRect();
          return [...card.querySelectorAll('p, h3, span')].filter((el) => el.getBoundingClientRect().right > box.right + 0.5).map((el) => el.textContent);
        }));
        expect(spill, `${path} ${width}`).toEqual([]);
      }
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`${app}/diaries`);
    await expect(page.getByText(/2027년 1월–2028년 12월/).first()).toBeVisible();
  } finally {
    await control({ shop: 'reset' });
  }
});
