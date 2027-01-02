// Support page, privacy policy and terms of Mellow (lib/apps) as visitors read them. 3279 shows the built-in texts as drafts,
// because the mock has no app functions; publishing is tested in apps-db.test.ts and stack/app-documents.stack.mjs.
import { expect, test, type Page } from './support/browser-test';
import { watchPageErrors } from './support/browser.ts';

const app = 'http://127.0.0.1:3279', mock = 'http://127.0.0.1:54329';
const locales = ['ko', 'en', 'ja'] as const, kinds = ['support', 'privacy', 'terms'] as const, prefix = { ko: '', en: '/en', ja: '/ja' };
const at = (locale: (typeof locales)[number], kind: string) => `${app}${prefix[locale]}/apps/mellow/${kind}`;
const labels = { ko: ['지원 및 문의', '개인정보처리방침', '이용약관'], en: ['Support', 'Privacy Policy', 'Terms of Use'], ja: ['サポート', 'プライバシーポリシー', '利用規約'] };

/** Text whose contrast to what is painted behind it is under 4.5 (3 for large text). Solid backgrounds only. */
const faint = (page: Page) => page.evaluate(() => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (color: string) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const light = ([r, g, b]: number[]) => [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, n) => sum + c * [0.2126, 0.7152, 0.0722][n], 0);
  const out: string[] = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement!, said = walker.currentNode.textContent!.trim();
    if (!said || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !el.getClientRects().length || el.closest('script, style, noscript, [aria-hidden="true"]')) continue;
    let back: number[] = [255, 255, 255, 255];
    for (let node: HTMLElement | null = el; node; node = node.parentElement) { const color = rgba(getComputedStyle(node).backgroundColor); if (color[3] === 255) { back = color; break; } }
    const style = getComputedStyle(el), a = light(rgba(style.color)), b = light(back), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), size = parseFloat(style.fontSize);
    if (ratio < (size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5)) out.push(`${ratio.toFixed(2)} ${said.slice(0, 30)}`);
  }
  return out;
});

test.beforeAll(async () => { await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', locales: 'reset' }) }); });

for (const locale of locales) test(`APP-W01 (${locale}): three documents at nine widths, light and dark: nothing wider than the screen, nothing cut off, readable colours`, async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  await watchPageErrors(page, problems);
  for (const kind of kinds) {
    await page.goto(at(locale, kind));
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${kind} ${width}`).toBe(0);
      expect(await page.locator('article :is(h1, h2, p, li, dd, a, summary)').evaluateAll((list) => list.filter((el) => el.getClientRects().length && getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent!.slice(0, 40))), `${kind} ${width}`).toEqual([]);
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(300); // the header's colours fade
      expect(await faint(page), `${kind} ${colorScheme}`).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), kind).toBe(colorScheme === 'dark' ? 'rgb(23, 25, 22)' : 'rgb(250, 249, 245)');
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.locator('article').innerText()).not.toContain('{{');
    // Ids are unique, every line of the contents list leads somewhere, and headings never skip a level.
    const { twice, dead, levels } = await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((el) => el.id); return { twice: ids.filter((id, n) => ids.indexOf(id) !== n), dead: [...document.querySelectorAll('article a[href^="#"]')].map((link) => link.getAttribute('href')!.slice(1)).filter((id) => !document.getElementById(id)), levels: [...document.querySelectorAll('article :is(h1, h2, h3, h4)')].map((el) => Number(el.tagName[1])) }; });
    expect([twice, dead]).toEqual([[], []]);
    expect(levels.every((level, n) => n === 0 || level <= levels[n - 1] + 1)).toBe(true);
  }
  expect(problems).toEqual([]);
});

test('APP-W02: the product page leads to the three documents in its language; every document leads back, to the others, the store and the mailbox', async ({ page }) => {
  for (const locale of locales) {
    await page.goto(`${app}${prefix[locale]}/apps/mellow`);
    for (const [n, kind] of kinds.entries()) await expect(page.locator('main').getByRole('link', { name: labels[locale][n], exact: true })).toHaveAttribute('href', `${prefix[locale]}/apps/mellow/${kind}`);
    await expect(page.locator('main a[href*="github"]')).toHaveCount(0);
    for (const kind of kinds) {
      await page.goto(at(locale, kind));
      const main = page.locator('article');
      expect(await main.locator(`a[href="${prefix[locale]}/apps/mellow"]`).count()).toBeGreaterThan(0);
      for (const other of kinds.filter((item) => item !== kind)) expect(await main.locator(`a[href="${prefix[locale]}/apps/mellow/${other}"]`).count(), `${locale} ${kind} → ${other}`).toBeGreaterThan(0);
      await expect(main.locator('nav a[href="https://apps.apple.com/app/id6851109478"]')).toHaveCount(1);
      await expect(main.locator('nav a[href="mailto:chris@lunalism.com"]')).toHaveCount(1);
      // No link into another language.
      const inside = await main.locator('a[href^="/"]').evaluateAll((list) => list.map((link) => link.getAttribute('href')!));
      for (const href of inside) expect(href.startsWith('/en/') ? 'en' : href.startsWith('/ja/') ? 'ja' : 'ko', href).toBe(locale);
    }
  }
});

test('APP-W03: addresses: open directly, stay through a reload, ignore a language cookie, switch language in place; anything else is the ordinary 404', async ({ page, context, request }) => {
  await context.addCookies([{ name: 'cn_locale', value: 'ja', url: app }]);
  await page.goto(at('ko', 'privacy'));
  expect(page.url()).toBe(at('ko', 'privacy'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await page.reload();
  await expect(page.locator('h1')).toHaveCount(1);
  for (const locale of ['en', 'ja', 'ko'] as const) { await page.locator(`a[hreflang="${locale}"]:visible`).first().click(); await page.waitForURL(at(locale, 'privacy')); await expect(page.locator('html')).toHaveAttribute('lang', locale); }
  for (const path of ['/apps/mellow/other', '/apps/unknown/support', '/apps/second-app/support', '/apps/Mellow/support', '/apps/mellow/privacy?version=9', '/apps/mellow/privacy?version=x', '/apps/mellow/support/more']) expect((await request.get(app + path)).status(), path).toBe(404);
  const earlier = await request.get(`${at('en', 'privacy')}?version=1`), html = await earlier.text();
  expect(earlier.status()).toBe(200);
  expect(html).toContain('December 24, 2026');
  expect(html).toMatch(/<meta name="robots" content="[^"]*noindex/);
});

test('APP-W04: keyboard and small screens: contents, questions and links are reachable; targets are large enough', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(at('ko', 'support'));
  const contents = page.locator('article details').first();
  await contents.locator('summary').click();
  await contents.locator('a[href="#faq"]').click();
  await expect(page).toHaveURL(/#faq$/);
  await expect.poll(() => page.locator('#faq').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(200);
  const question = page.locator('#faq details').first();
  await question.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(question).toHaveAttribute('open', '');
  if (browserName === 'chromium') { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement?.tagName)).toMatch(/A|SUMMARY/); }
  expect(await page.locator('article nav[aria-label*="Mellow"] a, #faq summary').evaluateAll((list) => list.filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 44).map((el) => el.textContent))).toEqual([]);
});

test('APP-W05: dark colours stay on these pages: the product page, the home page and the site policies look the same in both schemes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const path of ['/', '/apps/mellow', '/privacy', '/about']) { await page.goto(app + path); expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), path).toBe('rgb(250, 249, 245)'); }
  // Also after moving between them without loading a new page.
  await page.goto(`${app}/apps/mellow`);
  await page.locator('main').getByRole('link', { name: '이용약관', exact: true }).click();
  await page.waitForURL(at('ko', 'terms'));
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(23, 25, 22)');
  await page.locator('article nav a[href="/apps/mellow"]').click();
  await page.waitForURL(`${app}/apps/mellow`);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(250, 249, 245)');
});

test('APP-W06: a document stores nothing in the browser and loads nothing from another site', async ({ page, context }) => {
  const outside: string[] = [];
  page.on('request', (request) => { if (!request.url().startsWith(app) && !request.url().startsWith('data:')) outside.push(request.url()); });
  for (const locale of locales) for (const kind of kinds) await page.goto(at(locale, kind), { waitUntil: 'networkidle' });
  expect(outside).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
