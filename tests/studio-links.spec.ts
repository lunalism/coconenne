// Studio → 판매 링크: the list of every product as it is really sold, against what the pages for visitors do. The store is never asked.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { seedDiaries } from './support/diary-fixture.mjs';
import { mockOffer } from './support/mock-sales.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3282', mock = 'http://127.0.0.1:54329', shopUrl = 'https://example-shop.gumroad.com/l/sample';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const row = (page: Page, id: string) => page.locator(`[data-links-row="${id}"]`), total = (page: Page, name: string) => page.locator(`[data-total="${name}"]`);

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset', content: 'reset' });
  await seedDiaries(mock);
  await control({ locales: { en: true, ja: true }, sales: { offers: [] }, content: 'empty' });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset', content: 'reset' }); });

async function operator(browser: Browser) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1280, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=%2Fstudio');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.origin === app && !url.pathname.startsWith('/auth/'));
  await page.waitForLoadState('networkidle');
  await page.getByLabel('인증 앱 이름').fill('links test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}
const open = async (page: Page, query = '') => { await page.goto(`/studio/links${query}`); await expect(page.locator('[data-links]')).toBeVisible(); await page.waitForTimeout(400); };

test('LINKS-01: all 91 products are there, each thing counted once, and every link on sale is the one a visitor gets', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const { context, page } = await operator(browser);
  await expect(page.locator('[data-stat="판매 중인 상품"]')).toContainText('91');
  await open(page);
  for (const [name, n] of [['products', 91], ['editions', 146], ['pages', 5], ['versions', 64]] as const) await expect(total(page, name)).toHaveText(String(n));
  await expect(page.locator('[data-links]')).not.toContainText('판매 준비 중 ·');
  while (await page.getByRole('button', { name: /개 더 보기/ }).count()) await page.getByRole('button', { name: /개 더 보기/ }).click();
  const ids = await page.locator('[data-links-row]').evaluateAll((all) => all.map((one) => one.getAttribute('data-links-row')!)), studio = new Map<string, string[]>(), prices = new Map<string, string[]>();
  expect(ids).toHaveLength(91);
  for (const id of ids) {
    await row(page, id).click(); const panel = page.locator(`[data-links-panel="${id}"]`); await expect(panel).toBeVisible();
    studio.set(id, await panel.locator('[data-link-sale="on_sale"] a[target="_blank"]').evaluateAll((all) => all.map((one) => one.getAttribute('href')!))); prices.set(id, await panel.locator('[data-link-price]').allInnerTexts());
    expect(await panel.locator('[data-link]:not([data-link-check="ok"])').count(), id).toBe(0);
  }
  await Promise.all(Array.from({ length: 6 }, async (_, lane) => { for (let at = lane; at < ids.length; at += 6) {
    const id = ids[at], slug = id.split('/')[1], path = `${slug.startsWith('diary-') ? '/products' : '/books'}/${slug}`, langs = slug.startsWith('korean-handwriting-ja') ? ['/ja'] : slug.startsWith('korean-handwriting') ? ['/en'] : ['', '/en', '/ja'], found = new Set<string>(); let text = '';
    for (const lang of langs) { const answer = await request.get(`${app}${lang}${path}`); expect(answer.status(), lang + path).toBe(200); const html = await answer.text(), own = html.slice(html.indexOf('data-offer-state')); text += own;
      for (const link of own.matchAll(/<a [^>]*href="([^"]*)"[^>]*>/g)) if (/data-offer="true"/.test(link[0])) found.add(link[1].replaceAll('&amp;', '&')); }
    for (const url of studio.get(id)!) expect([...found], `${id}: a visitor gets this link`).toContain(url);
    expect(studio.get(id)!.length, id).toBe(slug.startsWith('diary-') ? 2 : 1);
    for (const price of prices.get(id)!) expect(text, `${id} ${price}`).toContain(price.match(/\d+\.\d\d/)![0]);
  } }));
  const addresses = new Set([...studio.values()].flat()); expect(addresses.size, '22 versions of the diaries and 36 volumes').toBe(58);
  await context.close();
});

test('LINKS-02: a link of its own, a page that fails, a pause and a price that differs each show as what they are', async ({ browser }) => {
  test.setTimeout(120_000);
  await control({ sales: { offers: [mockOffer('diary-000001', { url: `${shopUrl}?variant=Sage`, price_mode: 'exact', price_minor: 990, currency: 'USD' }), mockOffer('diary-000002', { state: 'stopped' }), mockOffer('diary-000003', { link_state: 'problem' }), mockOffer('diary-000004', { link_state: 'unchecked' })] } });
  const { context, page } = await operator(browser); await open(page);
  const is = async (slug: string, sale: string, check: string) => { await expect(row(page, `product/${slug}`)).toContainText(sale); await expect(row(page, `product/${slug}`)).toContainText(check); await expect(row(page, `product/${slug}`)).toContainText('개별 설정'); };
  await is('diary-000001', '판매 중', '미검증'); await is('diary-000002', '일시 판매 중단', '정상'); await is('diary-000003', '확인 필요', '링크 오류'); await is('diary-000004', '확인 필요', '미검증');
  await row(page, 'product/diary-000001').click();
  const link = page.locator('[data-links-panel] [data-link]'); await expect(link.locator('[data-fact="주소"]')).toHaveAttribute('data-is', 'ok'); await expect(link.locator('[data-fact="옵션"]')).toHaveAttribute('data-is', 'unknown'); await expect(link.locator('[data-fact="가격"]')).toHaveAttribute('data-is', 'unknown');
  await page.getByLabel('연결 방식').selectOption('own'); await expect(page.locator('[data-links-count]')).toHaveText('4');
  await page.getByLabel('검증 상태').selectOption('link'); await expect(page.locator('[data-links-row]')).toHaveCount(1);
  // The store is not asked in a test: nothing is taken for checked because of it.
  await page.getByRole('button', { name: '판매처와 비교' }).click(); await expect(page.getByRole('status').filter({ hasText: '판매처가 답하지 않아' })).toBeVisible();
  await page.getByLabel('연결 방식').selectOption('shared'); await expect(page.locator('[data-links-count]')).toHaveText('87');
  // What the last comparison found: another price for the third volume, no such version for the fourth, and the same for the fifth.
  const check = { at: new Date().toISOString(), rows: [['03', 'different'], ['04', 'missing'], ['05', 'same']].map(([n, result]) => ({ listing: 'bimoji-ko', option: n, site: 399, store: result === 'missing' ? null : result === 'same' ? 399 : 499, result })) };
  await control({ shop: { mcp: { settings: [], keys: [], days: [], refusals: [], policies: [], check, down: false } } }); await open(page);
  for (const [n, name] of [['03', '가격 불일치'], ['04', '옵션 불일치'], ['05', '정상']]) await expect(page.locator(`[data-links-row$="/bimoji-monthly-${n}"]`)).toContainText(name);
  await page.getByLabel('검증 상태').selectOption('price'); await expect(page.locator('[data-links-row]')).toHaveCount(1);
  const all = { all: false, ko: true, en: true, ja: true, free: true, outside_free: true, notice_ko: null, notice_en: null, notice_ja: null };
  await control({ sales: { controls: [{ id: 1, data: all, note: null, restored_from: null, at: new Date().toISOString() }] } });
  await expect(async () => { await open(page); await expect(row(page, 'book/bimoji-monthly-01').or(row(page, 'product/bimoji-monthly-01'))).toContainText('판매 중단', { timeout: 500 }); }).toPass({ timeout: 90_000 });
  await context.close();
});

test('LINKS-03: search, filters, the open line and the place come back from an editor, by the back button and by the link; the menu starts anew', async ({ browser }) => {
  const { context, page } = await operator(browser); await open(page);
  await page.getByLabel('찾기', { exact: true }).fill('diary-0000'); await page.getByLabel('판본', { exact: true }).selectOption('en'); await page.locator('[data-links] select').nth(2).selectOption('on_sale'); await page.getByLabel('연결 방식').selectOption('shared');
  await expect(page.locator('[data-links-count]')).toHaveText('55');
  const id = 'product/diary-000040'; await row(page, id).click(); await row(page, id).scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const seen = async () => ({ q: await page.getByLabel('찾기', { exact: true }).inputValue(), edition: await page.getByLabel('판본', { exact: true }).inputValue(), sale: await page.locator('[data-links] select').nth(2).inputValue(), via: await page.getByLabel('연결 방식').inputValue(), open: await row(page, id).getAttribute('aria-expanded'), top: Math.round((await row(page, id).boundingBox())!.y) }); let before = await seen();
  const same = async () => { await expect(page.locator('[data-links]')).toBeVisible(); await expect(async () => { const now = await seen(); expect({ ...now, top: 0 }).toEqual({ ...before, top: 0 }); expect(Math.abs(now.top - before.top)).toBeLessThan(4); }).toPass({ timeout: 8_000 }); };
  // The place counts as it is when the link is pressed: pressing it may scroll to it first.
  const leaveBy = async (name: string) => { const link = page.locator('[data-links-panel]').getByRole('link', { name }).first(); await link.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); before = await seen(); await link.click(); };
  expect(before).toMatchObject({ q: 'diary-0000', edition: 'en', open: 'true' });
  await leaveBy('공통 설정 편집'); await expect(page.locator('[data-listing-form]')).toBeVisible(); await page.goBack(); await same();
  await leaveBy('이 상품만 따로 연결'); await expect(page.locator('[data-offer-form]')).toBeVisible(); await page.getByRole('link', { name: '목록으로' }).click(); await same();
  await page.locator('aside').getByRole('link', { name: '판매 링크' }).click(); await expect(page.getByLabel('찾기', { exact: true })).toHaveValue(''); await expect(page.locator('[data-links-count]')).toHaveText('91');
  await context.close();
});

test('LINKS-04: no sideways scrolling, no small text, and controls a thumb can hit', async ({ browser }) => {
  test.setTimeout(90_000);
  const { context, page } = await operator(browser); await open(page, '?open=product%2Fdiary-000001');
  await expect(page.locator('[data-links-panel]')).toBeVisible();
  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0);
    expect(await page.locator('[data-links]').evaluate((box) => [...box.querySelectorAll('*')].filter((one) => [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()) && one.getClientRects().length && parseFloat(getComputedStyle(one).fontSize) < 12).map((one) => one.textContent)), String(width)).toEqual([]);
    if (width <= 430) expect(await page.locator('[data-links]').evaluate((box) => [...box.querySelectorAll('button, a, input, select')].filter((one) => one.getClientRects().length && one.getBoundingClientRect().height < 43.5).map((one) => one.textContent)), String(width)).toEqual([]);
    if (process.env.COCONENNE_SHOTS && [390, 1280].includes(width)) await page.screenshot({ path: `${process.env.COCONENNE_SHOTS}/links-${width}.png`, clip: { x: 0, y: 0, width, height: 1900 }, fullPage: true });
  }
  await context.close();
});

test('LINKS-05: volumes with links of their own count like shared ones; what was seen of the same version is used, and every screen gives the same figures', async ({ browser }) => {
  test.setTimeout(150_000);
  const page0 = 'https://chrisholic.gumroad.com/l/bimoji-japanese-handwriting', volume = (n: number, over: object = {}) => mockOffer(`bimoji-monthly-${String(n).padStart(2, '0')}`, { url: `${page0}?variant=${encodeURIComponent(`${n}월호`)}`, price_mode: 'exact', price_minor: 399, currency: 'USD', ...over });
  await control({ sales: { offers: [...Array.from({ length: 12 }, (_, i) => volume(i + 1)).filter((_, i) => i !== 6), volume(7, { price_minor: 499 }), mockOffer('diary-000003', { link_state: 'unchecked' })] } });
  const at = '2026-12-31T00:00:00Z', version = (key: string, sale: string) => ({ id: `pdf-${key}`, kind: 'pdf', key: `${key}--en`, state: 'published', version: 1, revision: 1, publish_at: at, content: { shared: { pages: 10, paper: 'A4', price_minor: 500, currency: 'USD', sale_url: `${shopUrl}-${key}`, sale_state: sale, sale_ok: true }, ko: {}, en: {}, ja: {} } });
  const entry = (kind: string, key: string, shown = 'shown') => ({ kind, key, builtin: false, shown, sort: null, on_home: false, on_list: true, revision: 1 }), product = (key: string) => ({ id: `item-${key}`, kind: 'item', key, state: 'published', version: 1, revision: 1, publish_at: at, content: { shared: { category: 'conversation', learning: 'ko', explanation: 'en' }, ko: {}, en: { title: `Synthetic ${key}`, summary: 'Test only.' }, ja: {} } });
  await control({ content: { items: [entry('item', 'test-ended', 'hidden'), entry('pdf', 'test-ended--en'), entry('item', 'test-paused'), entry('pdf', 'test-paused--en')], versions: [product('test-ended'), version('test-ended', 'ended'), product('test-paused'), version('test-paused', 'stopped')], media: [], objects: {} } });
  const { context, page } = await operator(browser);
  await page.goto('/studio/catalog?q=diary-000003'); const kept = page.locator('[data-catalog-row="product/diary-000003"]'); await expect(kept).toContainText('확인 필요'); await expect(kept).not.toContainText('구매 주소 없음');
  await open(page); for (const [name, n] of [['products', 93], ['versions', 64]] as const) await expect(total(page, name)).toHaveText(String(n));
  await expect(page.locator('[data-links-totals]')).toContainText('그중 묶음 6개'); await expect(page.locator('[data-listing-tally]')).toContainText('옵션 64개 (묶음 6개 포함)');
  while (await page.getByRole('button', { name: /개 더 보기/ }).count()) await page.getByRole('button', { name: /개 더 보기/ }).click();
  const line = (n: string) => page.locator(`[data-links-row$="/bimoji-monthly-${n}"]`); await expect(line('01')).toContainText('정상'); await expect(line('07')).toContainText('재검증 필요');
  await line('01').click(); const panel = page.locator('[data-links-panel]'); await expect(panel.locator('[data-link-basis]')).toContainText('공통 판매 페이지의 확인 기록을 함께 씁니다'); await expect(panel.locator('[data-fact="가격"]')).toHaveAttribute('data-is', 'ok');
  await line('07').click(); await expect(panel.locator('[data-link-basis]')).toContainText('다시 비교'); await expect(panel.locator('[data-fact="가격"]')).toHaveAttribute('data-is', 'unknown');
  const states = async (id: string) => { await row(page, id).click(); await expect(page.locator(`[data-links-panel="${id}"]`)).toBeVisible(); return page.locator(`[data-links-panel="${id}"] [data-link-states] dd`).allInnerTexts(); };
  expect(await states('goods/test-ended')).toEqual(['비공개', '판매 종료', '연결됨', '검증 해당 없음', '살 수 없음']); await expect(row(page, 'goods/test-ended')).not.toContainText('판매 중단');
  expect(await states('goods/test-paused')).toEqual(['공개', '일시 판매 중단', '연결됨', '정상', '살 수 없음']);
  await page.getByLabel('검증 상태').selectOption('unchecked'); const unchecked = Number(await page.locator('[data-links-count]').innerText()), ids = await page.locator('[data-links-row]').evaluateAll((all) => all.map((one) => one.getAttribute('data-links-row'))); expect(ids).toEqual(['product/diary-000003']);
  await control({ shop: { mcp: { settings: [], keys: [], days: [], refusals: [], policies: [], check: null, down: false } } });
  await page.goto('/studio/settings/assistant'); await expect(page.locator('[data-mcp-counts]')).toContainText('판매처 옵션 64개 (묶음 6개 포함');
  await page.goto('/studio/settings/readiness'); await expect(page.locator('main')).toContainText(`재검증 필요 1개 · 미검증 ${unchecked}개`);
  for (const width of [320, 390, 768, 1280, 1920]) { await page.setViewportSize({ width, height: 900 }); await open(page, '?q=test-ended&open=goods%2Ftest-ended'); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0);
    const cells = await page.locator('[data-link-states] > div').evaluateAll((all) => all.map((one) => { const box = one.getBoundingClientRect(); return [Math.round(box.top), one.scrollWidth - one.clientWidth]; })); expect(cells.every(([, over]) => over <= 0), String(width)).toBe(true); if (width >= 1280) expect(new Set(cells.map(([top]) => top)).size).toBe(1);
    if (process.env.COCONENNE_SHOTS) await page.screenshot({ path: `${process.env.COCONENNE_SHOTS}/links-states-${width}.png` }); }
  await context.close();
});
