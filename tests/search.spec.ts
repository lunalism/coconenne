// Studio → 검색·AI 노출 (migration 36) on the site as it runs: stored pages, outside sales, and search decided by the stored
// setting (3286, a local simulation of the real site). 3285 is the same without the simulation: like any test site, it never opens.
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { seedDiaries } from './support/diary-fixture.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3286', closed = 'http://127.0.0.1:3285', mock = 'http://127.0.0.1:54329';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset', content: 'reset' });
  await seedDiaries(mock);
  await control({ locales: { en: true, ja: true }, sales: { offers: [] } });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset', content: 'reset' }); });

async function operator(browser: Browser, base = app) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1200, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=%2Fstudio%2Fsettings%2Fsearch');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.getByLabel('인증 앱 이름').fill('search test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.waitForURL((url) => url.pathname === '/studio' || url.pathname === '/studio/settings/search'); 
  // The mock's languages and products were changed behind Studio's back: make the stored pages again, as the operator would.
  await page.goto('/studio/settings/site'); await page.locator('[data-refresh-site] button').click(); await expect(page.locator('[data-refresh-site] [role=status]')).toBeVisible();
  await page.goto('/studio/settings/search');
  return { context, page };
}
async function change(page: Page, set: Record<string, boolean>) {
  await page.goto('/studio/settings/search');
  for (const [name, on] of Object.entries(set)) await page.locator(`[data-search-switch=${name}] input`).setChecked(on);
  await page.locator('[data-search-changes] input[name=confirmed]').check();
  await page.locator('[data-search-changes] button').click();
  await expect(page.getByRole('status').filter({ hasText: '저장했습니다' })).toBeVisible();
}
const robots = async (request: APIRequestContext, path: string, base = app) => /<meta name="robots" content="([^"]*)"/.exec(await (await request.get(`${base}${path}`)).text())?.[1];
const text = async (request: APIRequestContext, path: string, base = app) => (await request.get(`${base}${path}`)).text();

test('SEARCH-1: out of search until the operator opens it; open and shut again at once, pages, robots.txt and sitemaps together', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const { context, page } = await operator(browser);
  // Something saved first, so that no page of an earlier test is still kept.
  await change(page, { ai_training: true }); await change(page, { ai_training: false });
  for (const path of ['/', '/en', '/ja/diaries', '/books/bimoji-monthly-01']) expect(await robots(request, path), path).toBe('noindex, nofollow');
  expect((await request.get(`${app}/sitemap.xml`)).status()).toBe(404);
  await expect(page.locator('[data-search-card="검색 노출"]')).toContainText('닫힘');

  // Nothing is saved without the confirmation.
  await page.goto('/studio/settings/search');
  await page.locator('[data-search-switch=indexing] input').check();
  await expect(page.locator('[data-search-changes]')).toContainText('전체 검색 노출: 켜기');
  await page.locator('[data-search-changes] button').click();
  expect(await robots(request, '/')).toBe('noindex, nofollow');

  await change(page, { indexing: true });
  await expect(page.locator('[data-search-card="검색 노출"]')).toContainText('열림');
  for (const path of ['/', '/en', '/ja/diaries', '/books/bimoji-monthly-01', '/en/books/korean-handwriting-01', '/ja/books/korean-handwriting-ja-01']) expect(await robots(request, path), path).toBe('index, follow');
  for (const path of ['/en/books/bimoji-monthly-01', '/books/korean-handwriting-01']) expect(await robots(request, path), path).toBe('noindex, follow');
  expect(await text(request, '/robots.txt')).toContain('Sitemap: https://coconenne.net/sitemap.xml');
  for (const [code, own] of [['ko', '/books/bimoji-monthly-12'], ['en', '/en/books/korean-handwriting-12'], ['ja', '/ja/books/korean-handwriting-ja-12']]) {
    const map = await text(request, `/sitemap/${code}.xml`); expect(map).toContain(`<loc>https://coconenne.net${own}</loc>`); expect(map.match(/\/books\/[a-z-]+-\d\d<\/loc>/g)).toHaveLength(12); expect(map).not.toContain('/studio');
  }
  // Any site that is not the real one stays shut with the very same setting in its database.
  expect(await robots(request, '/', closed)).toBe('noindex, nofollow');
  expect((await request.get(`${closed}/sitemap.xml`)).status()).toBe(404);

  await change(page, { indexing: false });
  for (const path of ['/', '/en', '/books/bimoji-monthly-01']) expect(await robots(request, path), path).toBe('noindex, nofollow');
  expect((await request.get(`${app}/sitemap.xml`)).status()).toBe(404);
  expect(await text(request, '/robots.txt')).not.toContain('Sitemap:');

  // An earlier setting comes back only when confirmed.
  await page.locator('[data-search-history] summary').click();
  const row = page.locator('[data-search-row]').nth(1); await expect(row).toContainText('검색 노출이 켜집니다');
  await row.getByRole('checkbox').check(); await row.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('[data-search-card="검색 노출"]')).toContainText('열림');
  await change(page, { indexing: false });
  await context.close();
});

test('SEARCH-2: AI search, training and Google-Extended each change robots.txt on their own', async ({ browser, request }) => {
  const { context, page } = await operator(browser), agents = async () => (await text(request, '/robots.txt')).split('\n').filter((line) => line.startsWith('User-Agent')).map((line) => line.slice(12));
  await change(page, { ai_search: false }); expect(await agents()).toEqual(expect.arrayContaining(['OAI-SearchBot', 'GPTBot', 'Google-Extended']));
  await change(page, { ai_search: true, ai_training: true }); expect(await agents()).toEqual(['*', 'Google-Extended']);
  await change(page, { ai_training: false, google_extended: true });
  expect(await text(request, '/robots.txt')).toMatch(/User-Agent: Google-Extended\nAllow: \/\n/); expect(await agents()).toContain('GPTBot');
  await change(page, { google_extended: false });
  await context.close();
});

test('SEARCH-3b: while the database fails nothing is saved and what visitors get stays; before migration 36 the page only shows', async ({ browser, request }) => {
  const { context, page } = await operator(browser); await change(page, { indexing: true }); const before = await text(request, '/robots.txt');
  await page.goto('/studio/settings/search'); await page.locator('[data-search-switch=indexing] input').uncheck(); await page.locator('[data-search-changes] input[name=confirmed]').check();
  await control({ sales: { searchFail: 'error' } });
  await page.locator('[data-search-changes] button').click(); await expect(page.locator('[data-search-form] [role=alert]')).toBeVisible();
  await page.goto('/studio/settings/search'); await expect(page.getByText('설정을 불러오지 못했습니다')).toBeVisible(); await expect(page.locator('[data-search-switch=indexing] input')).toBeDisabled();
  expect(await text(request, '/robots.txt')).toBe(before); expect(await robots(request, '/')).toBe('index, follow');
  await control({ sales: { searchFail: 'missing' } });
  await page.goto('/studio/settings/search'); await expect(page.getByText('마이그레이션 36 적용 전')).toBeVisible(); await expect(page.locator('[data-search-switch=indexing] input')).toBeDisabled();
  await control({ sales: { searchFail: null } }); await change(page, { indexing: false }); expect(await robots(request, '/')).toBe('noindex, nofollow');
  await context.close();
});

test('SEARCH-3: two windows, a wrong code and a stranger change nothing', async ({ browser, request }) => {
  const { context, page } = await operator(browser), second = await context.newPage();
  await second.goto('/studio/settings/search'); await change(page, { ai_training: true });
  await second.locator('[data-search-switch=indexing] input').check(); await second.locator('[data-search-changes] input[name=confirmed]').check(); await second.locator('[data-search-changes] button').click();
  await expect(second.getByRole('alert').filter({ hasText: '그 사이 검색 설정이 바뀌었습니다' })).toBeVisible();
  expect(await robots(request, '/')).toBe('noindex, nofollow');
  await page.goto('/studio/settings/search'); await page.getByText('검색엔진 확인 코드').first().click();
  await page.locator('input[name=verify_google]').fill('not a code'); await expect(page.locator('[data-search-form]')).toContainText('코드의 모양이 맞지 않습니다');
  await page.locator('input[name=verify_google]').fill('<meta name="google-site-verification" content="abcDEF_123456" />');
  await page.locator('[data-search-changes] input[name=confirmed]').check(); await page.locator('[data-search-changes] button').click();
  await expect(page.getByRole('status').filter({ hasText: '저장했습니다' })).toBeVisible();
  expect(await text(request, '/')).toContain('<meta name="google-site-verification" content="abcDEF_123456"/>'); expect(await text(request, '/about')).not.toContain('google-site-verification');
  const stranger = await browser.newContext(), visitor = await stranger.newPage();
  await visitor.goto(`${app}/studio/settings/search`); await expect(visitor).toHaveURL(/\/login/); await expect(visitor.locator('[data-search-settings]')).toHaveCount(0);
  await stranger.close(); await context.close();
});

test('SEARCH-4: notes about search services are kept apart and change no page', async ({ browser, request }) => {
  const { context, page } = await operator(browser), before = await text(request, '/robots.txt'), row = page.locator('[data-search-engine=naver]');
  await row.locator('summary').click(); await row.getByLabel('상태').selectOption('submitted'); await row.getByLabel('확인한 날').fill('2026-12-31'); await row.getByRole('button', { name: '기록하기' }).click();
  await expect(page.locator('[data-search-engine=naver]')).toContainText('신청함');
  expect(await text(request, '/robots.txt')).toBe(before);
  for (const width of [1200, 768, 390, 320]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0); }
  await context.close();
});

test('SEARCH-5: the questions page exists only while it is switched on: three languages, footer link, answers as marked up', async ({ browser, request }) => {
  const { context, page } = await operator(browser), visitor = await (await browser.newContext()).newPage();
  await change(page, { faq: true }); await change(page, { faq: false });
  for (const path of ['/faq', '/en/faq', '/ja/faq']) expect((await request.get(`${app}${path}`)).status(), path).toBe(404);
  expect(await text(request, '/')).not.toContain('data-faq-link');
  await change(page, { faq: true });
  for (const [path, lang] of [['/faq', 'ko'], ['/en/faq', 'en'], ['/ja/faq', 'ja']]) {
    const response = await visitor.goto(`${app}${path}`); expect(response!.status(), path).toBe(200);
    await expect(visitor.locator('html')).toHaveAttribute('lang', lang); await expect(visitor.locator('[data-faq-link]')).toHaveCount(1);
    const graph = JSON.parse((await visitor.locator('script[type="application/ld+json"]').textContent())!)['@graph'] as { '@type': string; mainEntity?: { name: string }[] }[];
    expect(graph.find((node) => node['@type'] === 'FAQPage')!.mainEntity!.map((entry) => entry.name)).toEqual(await visitor.locator('[data-faq] summary').allTextContents());
    for (const width of [1440, 768, 390, 320]) { await visitor.setViewportSize({ width, height: 900 }); expect(await visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBeLessThanOrEqual(0); }
    for (const href of new Set(await visitor.locator('main a[href^="/"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')!)))) if (!href.includes('korean-handwriting') && !href.includes('/support')) expect((await request.get(`${app}${href}`)).status(), href).toBe(200);
  }
  await change(page, { faq: false }); expect((await request.get(`${app}/faq`)).status()).toBe(404);
  await visitor.context().close(); await context.close();
});

test('SEARCH-6: every colour page names one representative; the offer in the page data is the button’s', async ({ browser, request }) => {
  const { context } = await operator(browser); await context.close();
  expect(await text(request, '/diaries')).toContain('ItemList');
  const canonical = async (path: string) => /<link rel="canonical" href="([^"]*)"/.exec(await text(request, path))?.[1];
  for (const locale of ['', '/en', '/ja']) for (const path of ['/products/diary-000009', '/products/diary-000010']) expect(await canonical(`${locale}${path}`), `${locale}${path}`).toBe(`https://coconenne.net${locale}/products/diary-000010`);
  for (const path of ['/books/bimoji-monthly-01', '/en/books/korean-handwriting-01', '/ja/books/korean-handwriting-ja-01']) {
    const html = await text(request, path), graph = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1])['@graph'] as Record<string, any>[]; // eslint-disable-line
    const sold = graph.find((node) => node.offers)!; expect(sold.offers).toMatchObject({ price: 3.99, priceCurrency: 'USD', seller: { name: 'Gumroad' } });
    expect(html.replaceAll('&amp;', '&')).toContain(`href="${sold.offers.url}"`); expect(html).toContain('3.99'); expect(JSON.stringify(graph)).not.toMatch(/aggregateRating|"review"|priceValidUntil/);
  }
});

test('SEARCH-7: the dashboard counts what visitors can buy, not only links saved one by one', async ({ browser }) => {
  const { context, page } = await operator(browser);
  await control({ content: 'empty' }); // the functions of migration 25 exist: without them the figure is “확인 안 됨”
  await page.goto('/studio');
  const card = page.locator('[data-stat="판매 중인 상품"]'); await expect(card).toHaveCount(1); await expect(card).toContainText('교재 36 ·'); await expect(card.locator('strong')).not.toHaveText(/^(0개|확인 안 됨)$/);
  // Each figure once: what the parts above say is not said again below the changes.
  await expect(page.locator('[data-home-card]')).toHaveCount(0); await expect(page.getByRole('heading', { name: '최근 변경 기록' })).toHaveCount(1); await expect(page.getByRole('link', { name: '전체 기록' })).toHaveAttribute('href', /\/studio\/audit$/);
  await context.close();
});
