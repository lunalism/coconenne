// Policy pages (DEC-100): reading, contents, links, narrow screens and print. 3279 serves Korean, English and (for review) Japanese
// against the mock; 3276 has no database, as a Preview without settings.
import { expect, test, type Page } from './support/browser-test';

const app = 'http://127.0.0.1:3279', bare = 'http://127.0.0.1:3276';
const mock = 'http://127.0.0.1:54329';
const slugs = ['terms', 'privacy', 'refund', 'license'] as const;
const pages = [...slugs.map((slug) => `/${slug}`), ...slugs.map((slug) => `/en/${slug}`)];
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
test.beforeAll(async () => { await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', locales: 'reset' }) }); });

test('POLICY-01: eight pages, signed out, marked as drafts and kept out of search; Japanese has none', async ({ page }) => {
  for (const path of pages) {
    const response = await page.goto(app + path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('[data-policy-status="draft"] [role=note]').first()).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('html')).toHaveAttribute('lang', path.startsWith('/en') ? 'en' : 'ko');
    const levels = await page.locator('main :is(h1,h2,h3)').evaluateAll((nodes) => nodes.map((node) => node.tagName));
    expect(levels.slice(1).every((level) => level === 'H2'), path).toBe(true);
    const ids = await page.locator('[id]').evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(new Set(ids).size, `${path}: ids`).toBe(ids.length);
  }
  expect((await page.goto(`${app}/ja/terms`))?.status()).toBe(404);
  await page.goto(`${app}/ja`);
  await expect(page.locator('footer')).toContainText('利用規約 (準備中)');
  // An unknown or draft version id is not an address.
  expect((await page.goto(`${app}/terms?version=zzz`))?.status()).toBe(404);
});

test('POLICY-02: contents, clause addresses, footer and language links work', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const seen = new Set<string>();
  for (const path of pages) {
    await page.goto(app + path);
    const toc = page.locator('[data-policy-toc] nav').filter({ visible: true });
    await expect(toc).toHaveCount(1);
    const links = await toc.locator('a').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')!));
    expect(links.length).toBeGreaterThanOrEqual(10);
    for (const href of links) await expect(page.locator(`main section${href}`), path + href).toHaveCount(1);
    const last = links[links.length - 4];
    await toc.locator(`a[href="${last}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${last}$`));
    await expect.poll(() => page.locator(`section${last}`).evaluate((node) => { const top = node.getBoundingClientRect().top; return top > -2 && top < innerHeight; })).toBe(true);
    for (const href of await page.locator('main a[href^="/"], footer a[href^="/"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')!))) seen.add(href);
    for (const slug of slugs) await expect(page.locator(`footer a[href="${path.startsWith('/en') ? '/en' : ''}/${slug}"]`)).toHaveCount(1);
  }
  for (const href of seen) {
    const answer = await request.get(app + href, { maxRedirects: 0 });
    expect([200, 307], href).toContain(answer.status());
    const [path, hash] = href.split('#');
    if (hash) expect(await (await request.get(app + path)).text(), href).toContain(`id="${hash}"`);
  }
  await page.goto(`${app}/refund#remedy`);
  await page.locator('header').getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(`${app}/en/refund#remedy`);
});

for (const width of [1440, 1024, 768, 390, 320]) test(`POLICY-03: readable at ${width}px without sideways scrolling`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  for (const path of pages) {
    await page.goto(app + path);
    expect(await overflow(page), path).toBe(0);
    const clipped = await page.locator('main table').evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.parentElement!.clientWidth + 1).length);
    expect(clipped, `${path}: tables`).toBe(0);
    if (width < 1000) {
      const folded = page.locator('[data-policy-toc] details');
      await expect(folded).not.toHaveAttribute('open');
      await folded.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(folded.locator('a').first()).toBeVisible();
      expect(await overflow(page), `${path}: contents open`).toBe(0);
    }
  }
});

test('POLICY-04: print leaves the text alone; text contrast is at least 4.5', async ({ page }) => {
  await page.goto(`${app}/privacy`);
  const low = await page.evaluate(() => {
    const parse = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => { const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const behind = (node: Element | null): number[] => { for (let at = node; at; at = at.parentElement) { const c = parse(getComputedStyle(at).backgroundColor); if (c.length === 3 || c[3] === 1) return c; } return [255, 255, 255]; };
    return [...document.querySelectorAll('main *')].filter((node) => [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim())).filter((node) => {
      const a = lum(parse(getComputedStyle(node).color)), b = lum(behind(node));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5;
    }).map((node) => node.textContent!.slice(0, 40));
  });
  expect(low).toEqual([]);
  await page.emulateMedia({ media: 'print' });
  for (const selector of ['body > header', 'body > footer', '[data-policy-toc]']) await expect(page.locator(selector)).toBeHidden();
  await expect(page.locator('#rights')).toBeVisible();
});

test('POLICY-05: seller details come from the saved values, and are said to be missing when there are none', async ({ page }) => {
  await page.goto(`${bare}/terms`);
  await expect(page.locator('#operator [data-policy-seller=missing]')).toHaveCount(2);
  await expect(page.locator('#operator')).toContainText('사업자 정보를 불러오지 못했습니다');
});

test('POLICY-06: a link from the middle of a page opens the policy at its top, and back returns', async ({ page }) => {
  await page.goto(`${app}/free-workbook`);
  await page.locator('[data-policy-links] a[href="/license"]').first().click();
  await expect(page).toHaveURL(`${app}/license`);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(`${app}/free-workbook`);
});

test('POLICY-07: the refund condition and policy links stand before ordering and before downloading, with nothing ticked in advance', async ({ page }) => {
  const live = 'http://127.0.0.1:3277';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset' });
  await control({ shop: { seed: 'two', seedRefunds: true } });
  await control({ shop: { addProducts: [{
    id: '5e5e5e5e-0000-4000-8000-000000000001', slug: 'diary-000001', title: 'TEST ONLY 다이어리 12개월 sage', description: 'TEST ONLY 합성 다이어리 소개',
    cover_path: '/covers/diary-1year-dated-2027-sage.jpg', sort_order: 1000, price_krw: 12000, status: 'published', category: 'diary',
    duration_months: 12, dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 12, colour: 'sage', issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
    asset: { id: '6f6f6f6f-0000-4000-8000-000000000001', object_path: 'test/diary-000001.pdf', byte_length: 1000, sha256: 'a'.repeat(64) },
  }] } });
  try {
    const order = (await (await fetch(`${mock}/__state`)).json()).shop.refundSeed.paid_open as string;
    await page.goto(`${live}/login?next=%2Flibrary`);
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await expect(page).toHaveURL(`${live}/library`);
    for (const path of ['/products/diary-000001', '/checkout/diary-000001', `/orders/${order}`]) {
      await page.goto(live + path);
      const links = page.locator('[data-policy-links]').first();
      await expect(links, path).toBeVisible();
      await expect(links.locator('a[href="/refund"]')).toHaveCount(1);
      await expect(links.locator('a[href="/license"]')).toHaveCount(1);
      if (!path.startsWith('/orders')) await expect(links).toContainText('단순 변심에 따른 환불이 제한될 수 있습니다');
      await expect(page.locator('main input[type=checkbox]:checked')).toHaveCount(0);
    }
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('POLICY-08: Studio tells the state of the twelve texts at a glance; a missing draft is no error; nothing runs over on a phone', async ({ page }) => {
  const studio = 'http://127.0.0.1:3275/demo/studio/populated/settings/policies';
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(studio);
    await expect(page.locator('[data-policy-slot]')).toHaveCount(12);
    expect(await overflow(page), String(width)).toBe(0);
    expect(await page.locator('[data-policies] *').evaluateAll((nodes) => nodes.filter((node) => node.childNodes.length && [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim()) && parseFloat(getComputedStyle(node).fontSize) < 12).length)).toBe(0);
    if (width === 1440) for (const slug of slugs) { // each line of facts is level in the three languages
      const tops = await page.locator(`[data-policy-row="${slug}"] [data-policy-slot]`).evaluateAll((slots) => slots.map((slot) => [...slot.querySelectorAll('dl > div')].map((row) => row.getBoundingClientRect().top)));
      for (const line of tops[0].keys()) expect(Math.max(...tops.map((list) => list[line])) - Math.min(...tops.map((list) => list[line]))).toBeLessThanOrEqual(1);
    }
    if (width === 390) for (const box of await page.locator('[data-policies] a, [data-policies] button, [data-policies] summary').evaluateAll((nodes) => nodes.filter((node) => (node as HTMLElement).offsetParent).map((node) => [node.textContent, node.getBoundingClientRect().height] as const))) expect(box[1], String(box[0])).toBeGreaterThanOrEqual(43.5);
  }
  await expect(page.locator('[data-policy-total]')).toHaveText([/공개 중3/, /작성 중 초안2/, /시행 예정2/, /번역 검토 필요/, /공개 전 확인 필요/]);
  await expect(page.locator('[data-policy-slot="terms-en"] [data-review]')).toHaveAttribute('data-review', '시행 중:never');
  await expect(page.locator('[data-policy-slot="terms-ko"]')).toContainText('초안 없음');
  await expect(page.locator('[data-privacy-language="ko"] [data-ai-draft]')).toHaveAttribute('data-ai-draft', 'open');
  await expect(page.locator('[data-privacy-notice="ai-policy"]')).toBeVisible();
});

test('POLICY-09: two languages and two versions are compared side by side, one below the other on a phone', async ({ page }) => {
  const compare = 'http://127.0.0.1:3275/demo/studio/populated/settings/policies/compare';
  for (const [query, mode, issue] of [['', 'languages', 'missing_other'], ['?with=ko', 'versions', 'removed']] as const) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(compare + query);
    await expect(page.locator('[data-policy-compare]')).toHaveAttribute('data-compare-mode', mode);
    await expect(page.locator(`[data-issue="${issue}"]`)).toHaveCount(1);
    const sides = page.locator('[data-pair]').first().locator('div[lang]');
    const place = async () => { const [a, b] = [await sides.nth(0).boundingBox(), await sides.nth(1).boundingBox()]; return { level: Math.abs(a!.y - b!.y) < 1, below: b!.y >= a!.y + a!.height }; };
    expect((await place()).level).toBe(true);
    await page.setViewportSize({ width: 375, height: 800 });
    expect((await place()).below).toBe(true);
    expect(await overflow(page)).toBe(0);
  }
  await expect(page.locator('mark')).toHaveText('합성 예시로 더한 문장입니다.');
});
