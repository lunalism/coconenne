// Japanese pages on the site as it runs (sales on outside platforms, 3282 with the mock database), and Studio's product pages on the store.
// No request leaves for the store: its pages are answered here.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { seedDiaries } from './support/diary-fixture.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3282', mock = 'http://127.0.0.1:54329', store = 'https://chrisholic.gumroad.com/l';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const widths = [320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1440, 1920];
const buy = '[data-offer-state] [data-offer=true]';
const hrefs = (page: Page) => page.locator(buy).evaluateAll((all) => all.map((a) => decodeURIComponent(a.getAttribute('href')!)));

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset' });
  await seedDiaries(mock);
  await control({ locales: { en: true, ja: true }, sales: { offers: [] } });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset' }); });

async function operator(browser: Browser) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1200, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=%2Fstudio');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.origin === app && !url.pathname.startsWith('/auth/'));
  await page.waitForLoadState('networkidle');
  await page.getByLabel('인증 앱 이름').fill('japanese test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}

test('JA-WEB-01: three languages in the approved order, and a switch keeps the same page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ['/about', '/diaries', '/products/diary-000001', '/books/bimoji-monthly-03']) {
    // Korean pages keep the language list until Studio publishes one; this test opens the language behind Studio's back.
    await page.goto(`${app}/en${path}`);
    await expect(page.locator('header a[hreflang]'), path).toHaveText(['한국어', 'English', '日本語']);
    await page.locator('header a[hreflang=ja]').first().click();
    await expect(page).toHaveURL(`${app}/ja${path}`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  }
});

test('JA-WEB-02: a diary offers both editions, each named, and never a Japanese one', async ({ page }) => {
  await page.goto(`${app}/ja/products/diary-000001`);
  // One button for the edition whose pages are shown, the Korean one first as before the redesign.
  expect(await hrefs(page)).toEqual([`${store}/bxgvye?variant=1년 날짜형 2027 (5가지 색상)`]);
  await expect(page.locator(buy)).toContainText('韓国語版');
  await page.locator('[data-edition-option=en]').click();
  await expect(page.locator(buy)).toContainText('英語版');
  expect(await hrefs(page)).toEqual([expect.stringContaining(`${store}/juwpdo?variant=1 Year`)]);
  await expect(page.locator('[data-offer-colours]')).toHaveText('ご購入いただくと、全5色のPDFを受け取れます。');
  await expect(page.locator('main')).not.toContainText('日本語版の');
  await page.goto(`${app}/ja/diaries`);
  await expect(page.locator('[data-diary-sample] [data-offer]')).toHaveCount(2);
  expect(await page.locator('[data-diary-sample] [data-offer]').evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual([`${store}/xvyrag`, `${store}/ayfdc`]);
});

test('JA-WEB-03: the Japanese-explained workbooks open at their own month, with both sets; the free one and the table are on the store', async ({ page }) => {
  for (const month of [1, 6, 12]) {
    expect((await page.goto(`${app}/ja/books/korean-handwriting-ja-${String(month).padStart(2, '0')}`))!.status()).toBe(200);
    const [href] = await hrefs(page);
    expect(href).toContain(`${store}/korean-handwriting-365-ja?variant=${month}月号`);
    // The two sets are chosen beside the single volume and bought with the same button.
    const seen = new Set([href]);
    for (const way of await page.locator('[data-buy-options] input').all()) { await way.check(); seen.add((await hrefs(page))[0]); }
    expect(seen.size).toBe(3);
  }
  await page.goto(`${app}/ja/free-workbook/korean-handwriting-ja`);
  await expect(page.locator('[data-outside-free="korean-free-ja"] [data-offer]')).toHaveAttribute('href', `${store}/korean-handwriting-free-ja`);
  await expect(page.locator('main a[href$=".pdf"]')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('解説は日本語です');
  await expect(page.locator('main')).not.toContainText('解説は英語です');
});

test('JA-WEB-04: closing Japanese closes its pages and the edition that only exists there', async ({ browser, page }) => {
  test.setTimeout(90_000);
  await control({ locales: { en: true, ja: false } });
  // The mock changes the switch behind the site's back; in Studio the change itself expires the stored answer. The button does the same here.
  const { context, page: studio } = await operator(browser);
  await studio.goto('/studio/settings/site'); await studio.locator('[data-refresh-site]').getByRole('button').click();
  for (const path of ['/ja', '/ja/books', '/ja/books/korean-handwriting-ja-01', '/books/korean-handwriting-ja-01', '/ja/terms']) await expect.poll(async () => (await page.request.get(`${app}${path}`)).status(), { message: path, timeout: 10_000 }).toBe(404);
  await context.close();
});

test('JA-WEB-05: no sideways scrolling in Japanese at thirteen widths', async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of ['/ja', '/ja/books', '/ja/books/korean-handwriting-ja-01', '/ja/free-workbook', '/ja/free-workbook/korean-handwriting-ja', '/ja/diaries', '/ja/products/diary-000055', '/ja/apps/mellow', '/ja/about']) {
    await page.goto(`${app}${path}`);
    for (const width of widths) { await page.setViewportSize({ width, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBeLessThanOrEqual(0); }
  }
});

test('JA-WEB-06: one address changed in Studio moves every colour in every language at once; back to the first values', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/links');
  await expect(page.locator('[data-listing]')).toHaveCount(11);
  await page.locator('[data-listing="diary-ko"]').getByRole('link', { name: '열기' }).click();
  const form = page.locator('[data-listing-form="diary-ko"]');
  await expect(form.locator('[data-listing-option]')).toHaveCount(11);
  await form.getByLabel('상품 페이지 주소').fill('https://example-shop.gumroad.com/l/moved');
  await form.getByRole('button', { name: '저장하고 상품 페이지 확인' }).click();
  await expect(page.locator('[data-listing-saved]')).toBeVisible();
  await page.getByLabel('모든 옵션 이름까지 봤습니다').check();
  await page.getByRole('button', { name: '직접 확인했습니다' }).click();
  await expect(page.locator('[data-listing-saved="listing_ok"]')).toBeVisible();
  for (const path of ['/products/diary-000001', '/products/diary-000005', '/ja/products/diary-000055']) await expect.poll(async () => { await visitor.goto(`${app}${path}`); await visitor.locator('[data-edition-option=ko]').click(); return (await hrefs(visitor))[0]; }, { message: path, timeout: 15_000 }).toContain('example-shop.gumroad.com/l/moved?variant=');
  await page.getByLabel('저장한 내용을 버립니다').check();
  await page.getByRole('button', { name: '처음 값으로 되돌리기' }).click();
  await expect(page.locator('[data-listing-saved="listing_reset"]')).toBeVisible();
  await expect.poll(async () => { await visitor.goto(`${app}/products/diary-000001`); return (await hrefs(visitor))[0]; }, { timeout: 15_000 }).toContain(`${store}/bxgvye`);
  await context.close();
});

test('JA-WEB-07: Studio lists the Japanese policy drafts; a test server shows them marked as drafts, never as in force', async ({ page }) => {
  await page.goto('http://127.0.0.1:3275/demo/studio/populated/settings/policies');
  await expect(page.locator('main')).toContainText('일본어');
  for (const slug of ['terms', 'privacy', 'refund', 'license']) { await page.goto(`${app}/ja/${slug}`); await expect(page.locator('[data-policy]'), slug).toHaveAttribute('data-policy-status', 'draft'); }
});
