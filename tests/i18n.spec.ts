// i18n Phase 1–2 browser checks: locale routing, the Option B language links, persistence, html lang, sessions across
// languages, unavailable editions, fonts and the unchanged Korean storefront. Servers: 3279 (English and Japanese
// previews on, mock Supabase), 3277 (previews off: production-like Korean), 3276 (no Supabase).
import { expect, test, type Page } from '@playwright/test';

const preview = 'http://127.0.0.1:3279';
const korean = 'http://127.0.0.1:3277';
const mock = 'http://127.0.0.1:54329';

const langLinks = (page: Page) => page.locator('header nav a[hreflang]');

test('I01: routing, /ko canonicalisation, html lang and Korean-only pages', async ({ request }) => {
  const get = (url: string) => request.get(url, { maxRedirects: 0 });
  for (const [path, target] of [['/ko', '/'], ['/ko/books', '/books'], ['/ko/diaries?duration=12', '/diaries?duration=12']]) {
    const response = await get(`${preview}${path}`);
    expect(response.status(), path).toBe(308);
    expect(new URL(response.headers().location, preview).href, path).toBe(`${preview}${target}`);
  }
  // Never an open redirect: every hop stays on this origin (Next first collapses the double slash itself).
  let next = `${preview}/ko//evil.example`;
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await get(next);
    if (![307, 308].includes(response.status())) break;
    next = new URL(response.headers().location, next).href;
    expect(new URL(next).origin).toBe(preview);
  }
  expect(next).toBe(`${preview}/evil.example`);
  for (const [path, lang] of [['/', 'ko'], ['/books', 'ko'], ['/en', 'en'], ['/ja', 'ja'], ['/en/login', 'en'], ['/ja/fonts/fumiune', 'ja']]) {
    const response = await get(`${preview}${path}`);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).toContain(`<html lang="${lang}"`);
  }
  // Studio, the demo and unknown pages do not exist in another language.
  for (const path of ['/en/studio', '/ja/studio/orders', '/en/demo', '/en/zzz', '/fr', '/korean-only/books']) {
    expect((await get(`${preview}${path}`)).status(), path).toBe(404);
  }
  // Previews off: no English or Japanese pages at all.
  for (const path of ['/en', '/ja/books']) expect((await get(`${korean}${path}`)).status(), path).toBe(404);
  // Route handlers keep their exact URLs.
  expect((await get(`${preview}/auth/callback`)).status()).toBe(303);
  expect((await get(`${preview}/api/downloads`)).status()).toBe(405);
  // The old /admin location and other unknown paths: a plain 404 that does not list the site's sections.
  for (const path of ['/admin', '/en/zzz']) {
    const response = await get(`${preview}${path}`);
    expect(response.status(), path).toBe(404);
    expect((await response.text()).toLowerCase(), path).not.toContain('studio');
  }
});

test('I02: untranslated commerce pages show a notice in the visitor language, never the purchase flow', async ({ page }) => {
  await page.goto(`${preview}/ja/checkout/diary-000123?colour=sage`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('このページは韓国語でご案内しています。');
  await expect(page.getByRole('link', { name: '韓国語のページを開く' })).toHaveAttribute('href', '/checkout/diary-000123?colour=sage');
  await expect(page.locator('main form, main input, main [name="consent"]')).toHaveCount(0);
  // i18n Phase 2: the workbook page itself is translated; ordering still happens on its Korean page.
  await page.goto(`${preview}/en/books/bimoji-monthly-01`);
  await expect(page.locator('[data-order-in-korean]').getByRole('link', { name: 'Order on the Korean page' })).toHaveAttribute('href', '/books/bimoji-monthly-01');
  await expect(page.locator('main form, main input, main [name="consent"]')).toHaveCount(0);
  await expect(page).toHaveURL(`${preview}/en/books/bimoji-monthly-01`);
  await page.goto(`${preview}/en/library`);
  await expect(page.getByRole('link', { name: 'Open the Korean page' })).toHaveAttribute('href', '/library');
});

test('I03: language links keep the page, product, filters and fragment, and remember the choice', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${preview}/diaries?duration=12&format=dated#list`);
  await expect(langLinks(page)).toHaveText(['한국어', 'English', '日本語']);
  await expect(langLinks(page).filter({ hasText: '한국어' })).toHaveAttribute('aria-current', 'true');
  await langLinks(page).filter({ hasText: 'English' }).click();
  await expect(page).toHaveURL(`${preview}/en/diaries?duration=12&format=dated#list`);
  expect((await context.cookies()).find((cookie) => cookie.name === 'cn_locale')?.value).toBe('en');
  // The saved choice opens the bare home page in English; any explicit address still wins.
  await page.goto(`${preview}/`);
  await expect(page).toHaveURL(`${preview}/en`);
  await page.goto(`${preview}/books`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await page.goto(`${preview}/ja`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await langLinks(page).filter({ hasText: '한국어' }).click();
  await expect(page).toHaveURL(`${preview}/`);
  await page.goto(`${preview}/`);
  await expect(page).toHaveURL(`${preview}/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  // No language guessing: a Japanese browser without a saved choice gets the address it asked for.
  const fresh = await browser.newContext({ locale: 'ja-JP', extraHTTPHeaders: { 'Accept-Language': 'ja,en;q=0.8' } });
  const other = await fresh.newPage();
  await other.goto(`${preview}/`);
  await expect(other).toHaveURL(`${preview}/`);
  await expect(other.locator('html')).toHaveAttribute('lang', 'ko');
  await fresh.close();
  await context.close();
});

test('I04: Option B header: placement, semantics, native typefaces, keyboard and narrow screens', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${preview}/en`);
  const nav = page.getByRole('navigation', { name: 'Language' });
  await expect(nav).toBeVisible();
  const links = langLinks(page);
  await expect(links).toHaveCount(3);
  await expect(links.nth(1)).toHaveAttribute('aria-current', 'true');
  for (const [index, lang] of ['ko', 'en', 'ja'].entries()) {
    await expect(links.nth(index)).toHaveAttribute('lang', lang);
    await expect(links.nth(index)).toHaveAttribute('hreflang', lang);
  }
  await page.evaluate(() => document.fonts.ready);
  const facts = await page.evaluate(() => {
    const box = (element: Element | null) => element!.getBoundingClientRect();
    const spans = [...document.querySelectorAll('header nav a[hreflang] span')];
    const signIn = box(document.querySelector('header a[href="/en/login"]'));
    const languages = box(document.querySelector('header nav:has(a[hreflang])'));
    const mainNav = box(document.querySelector('header nav:not(:has(a[hreflang]))'));
    return {
      fonts: spans.map((span) => getComputedStyle(span).fontFamily.split(',')[0].replace(/"/g, '')),
      weights: spans.map((span) => getComputedStyle(span).fontWeight),
      colour: getComputedStyle(spans[1]).color, underline: getComputedStyle(spans[1]).textDecorationLine,
      rightEdge: Math.abs(languages.right - signIn.right), above: languages.bottom <= mainNav.top,
      klee: [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'Klee One' && face.status === 'loaded'),
    };
  });
  expect(facts.fonts).toEqual(['Pretendard', 'Pretendard', 'Klee One']);
  expect(facts.weights).toEqual(['400', '600', '400']);
  expect(facts.colour).toBe('rgb(56, 90, 42)');
  expect(facts.underline).toBe('underline');
  expect(facts.rightEdge).toBeLessThanOrEqual(1);
  expect(facts.above).toBe(true);
  expect(facts.klee).toBe(true);
  // Keyboard: the language links are in the tab order right after the skip link and the wordmark (WebKit, like
  // Safari by default, does not Tab to links; there the links are focused directly). Focus shows the outline ring.
  if (browserName === 'webkit') await links.first().focus();
  else for (let press = 0; press < 3; press += 1) await page.keyboard.press('Tab');
  await expect(links.first()).toBeFocused();
  expect(await links.first().evaluate((link) => getComputedStyle(link).outlineStyle)).toBe('solid');
  // Narrow phones: all three stay visible above the wordmark row, 44 px tall, nothing overlaps or scrolls sideways.
  for (const width of [430, 390, 375, 320]) for (const path of ['/', '/en', '/ja']) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${preview}${path}`);
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const brand = box('header a[href]:not([hreflang])');
      const end = document.querySelector('header nav:not(:has(a[hreflang]))')!.parentElement!.getBoundingClientRect();
      const languages = box('header nav:has(a[hreflang])');
      return {
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        gap: end.left - brand.right, above: languages.bottom <= brand.top,
        // Sign-in and menu buttons stay on one line (a wrapped label makes them taller than the 40 px row).
        controls: [...document.querySelectorAll('header a[href*="login"], header button[aria-controls]')].map((node) => node.getBoundingClientRect().height),
        heights: [...document.querySelectorAll('header nav a[hreflang]')].map((link) => link.getBoundingClientRect().height),
        clipped: [...document.querySelectorAll('header nav a[hreflang]')].some((link) => link.getBoundingClientRect().left < 0 || link.getBoundingClientRect().right > innerWidth),
      };
    });
    const label = `${path} @ ${width}`;
    expect(layout.overflow, label).toBe(false);
    expect(layout.gap, label).toBeGreaterThanOrEqual(0);
    expect(layout.above, label).toBe(true);
    expect(layout.clipped, label).toBe(false);
    for (const height of layout.controls) expect(height, label).toBeLessThanOrEqual(42);
    for (const height of layout.heights) expect(height, label).toBeGreaterThanOrEqual(44);
  }
});

test('I05: one Google account across languages; sign-in and sign-out return to the visitor language', async ({ browser }) => {
  await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ provider: 'google', resetMfa: true, withOrder: false, consent: false, authorize: [], exchanges: [], logouts: [] }) });
  const context = await browser.newContext({ baseURL: preview, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/en/login');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Open your library');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page).toHaveURL(`${preview}/en/library`);
  await expect(page.getByRole('button', { name: /^Account menu: / })).toBeVisible();
  // Same session in Korean and Japanese: no second sign-in.
  await page.goto('/library');
  await expect(page.getByRole('button', { name: /^계정 메뉴: / })).toBeVisible();
  await page.goto('/ja');
  await expect(page.getByRole('button', { name: /^アカウントメニュー：/ })).toBeVisible();
  await page.getByRole('button', { name: /^アカウントメニュー：/ }).click();
  await page.getByRole('menuitem', { name: 'ログアウト' }).click();
  await expect(page).toHaveURL(`${preview}/ja`);
  await expect(page.getByRole('link', { name: 'ログイン' }).first()).toBeVisible();
  await context.close();
});

test('I06: English and Japanese homepages feature their own edition and never sell an unavailable one', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${preview}/en`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Korea,one page at a time.');
  const books = page.locator('#books');
  await expect(books.getByRole('heading', { level: 2 })).toHaveText('Which month will you write?');
  // Only links to this edition's own preview pages and the workbook list: no checkout or download link.
  for (const href of await books.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    expect(href).toMatch(/^\/en\/books(\/korean-handwriting-\d\d)?$/);
  }
  for (const section of ['#books', '#about + section']) await expect(page.locator(section)).not.toContainText(/₩|원|Buy|Add to cart|Download/);
  await expect(books.getByText(/Coming soon/).first()).toBeVisible();
  await books.getByRole('button', { name: /View cover/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveAttribute('src', /\/covers\/korean-handwriting-en-\d\d\.jpg$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Diaries are shared products whose pages are printed in Korean: said so where they are introduced.
  await expect(page.locator('[data-file-language="ko"]')).toContainText('printed in Korean');
  await expect(page.locator('[data-file-language="ko"]').getByRole('link', { name: 'diaries page' })).toHaveAttribute('href', '/en/diaries');

  await page.goto(`${preview}/ja`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('一文字ずつ、韓国語をもっと身近に。');
  // No Japanese edition exists: every cover shown is labelled as a sample of the English edition.
  const covers = page.locator('#books [class*="productArt"] img, [class*="panelArt"] img');
  expect(await covers.count()).toBeGreaterThan(3);
  await expect(page.locator('[class*="coverLabel"]')).toHaveCount(await covers.count());
  for (const label of await page.locator('[class*="coverLabel"]').allTextContents()) expect(label).toBe('英語解説版の見本');
  // The planned edition has no page of its own: its cards link nowhere (never to the English edition instead).
  for (const href of await page.locator('#books a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) expect(href).toBe('/ja/books');
  await expect(page.locator('#books')).not.toContainText(/\d+ページ/);
});

test('I07: fonts load from the pinned CDN and Google Fonts only where needed, and the page survives without them', async ({ browser }) => {
  const hosts = async (url: string) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const seen = new Set<string>();
    page.on('request', (request) => { const host = new URL(request.url()).host; if (!/^127\.0\.0\.1/.test(host)) seen.add(host); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await context.close();
    return [...seen].sort();
  };
  expect(await hosts(`${korean}/`)).toEqual(['cdn.jsdelivr.net']); // production Korean: no Google request
  expect(await hosts(`${preview}/en`)).toEqual(['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com']);
  // CDN unreachable: text falls back to the system stack, layout and content stay usable.
  const context = await browser.newContext();
  await context.route(/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  const page = await context.newPage();
  const errors: string[] = [];
  // WebKit reports link prefetches cancelled by the next navigation as errors; those are not page failures.
  page.on('pageerror', (error) => { if (!/_rsc=.*access control checks/.test(error.message)) errors.push(error.message); });
  for (const path of ['/', '/en', '/ja']) {
    await page.goto(`${preview}${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(langLinks(page)).toHaveCount(3);
    const state = await page.evaluate(async () => {
      await document.fonts.ready;
      return { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, family: getComputedStyle(document.body).fontFamily };
    });
    expect(state.overflow, path).toBe(false);
    expect(state.family, path).toMatch(path === '/ja' ? /^"Klee One", "Hiragino Sans"/ : /^Pretendard, "Pretendard Fallback"/);
  }
  expect(errors).toEqual([]);
  await context.close();
});

test('I08: the Korean storefront without previews keeps its header, homepage and links', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${korean}/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('header nav a[hreflang]')).toHaveCount(0);
  await expect(page.locator('header [data-langs]')).toHaveCount(0);
  expect(Math.round((await page.locator('header').boundingBox())!.height)).toBe(75);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('쓰는 즐거움.한 장에서, 한 권으로.');
  await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link')).toHaveText(['무료 체험', '손글씨 교재', '다이어리', '폰트', '내 서재↗']);
  await expect(page.locator('#books a[href^="/books/bimoji-monthly-"]').first()).toBeVisible();
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '손글씨 교재' }).click();
  await expect(page).toHaveURL(`${korean}/books`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  // With previews on, the Korean page differs only by the language links in the header.
  await page.goto(`${preview}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('쓰는 즐거움.한 장에서, 한 권으로.');
  await expect(langLinks(page)).toHaveCount(3);
});

// ---- i18n Phase 2: the catalog in English and Japanese ----

// TEST ONLY: 55 synthetic published diaries in the series (shape of the owner's catalog; synthetic slugs, titles, prices).
async function seedDiaries() {
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const colours = ['aqua_2027', 'sage', 'oatmeal', 'dusty_blue', 'rose_beige'];
  const out: { slug: string; months: number; dated: boolean; from: number | null; to: number | null; colour: string }[] = [];
  const slug = () => `diary-${String(out.length + 1).padStart(6, '0')}`;
  for (let y = 1; y <= 5; y += 1) for (const colour of colours) out.push({ slug: slug(), months: y * 12, dated: true, from: 2027, to: 2026 + y, colour });
  for (let y = 1; y <= 5; y += 1) for (const colour of colours) out.push({ slug: slug(), months: y * 12, dated: false, from: null, to: null, colour });
  for (const colour of colours) out.push({ slug: slug(), months: 6, dated: false, from: null, to: null, colour });
  const cover: Record<string, string> = { sage: '/covers/diary-1year-dated-2027-sage.jpg', oatmeal: '/covers/diary-6month-undated-oatmeal.jpg',
    dusty_blue: '/covers/diary-2year-undated-dusty-blue.jpg', rose_beige: '/covers/diary-3year-dated-2027-2029-rose-beige.jpg', aqua_2027: '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg' };
  await control({ shop: 'reset', consent: true });
  await control({ shop: { seed: 'two', product: false } });
  await control({ shop: { addProducts: out.map((e, i) => ({
    id: `5e5e5e5e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, slug: e.slug, title: `TEST ONLY 다이어리 ${e.months}개월 ${e.colour}`,
    description: 'TEST ONLY 합성 다이어리 소개', cover_path: cover[e.colour], sort_order: 1000 + i, price_krw: e.months * 1000, status: 'published', category: 'diary',
    duration_months: e.months, dated: e.dated, year_from: e.from, month_from: e.dated ? 1 : null, year_to: e.to, month_to: e.dated ? 12 : null, colour: e.colour,
    issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
    asset: { id: `6f6f6f6f-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, object_path: `test/${e.slug}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
  })) } });
}

const hrefs = (page: Page, selector: string) => page.locator(selector).evaluateAll((links) => links.map((link) => link.getAttribute('href')));

test('I09: catalog pages in English and Japanese: translated, labelled by file language, never sold or downloaded here', async ({ page }) => {
  await seedDiaries();
  try {
    for (const locale of ['en', 'ja'] as const) {
      for (const path of ['/books', '/books/bimoji-monthly-03', '/books/korean-handwriting-03', '/free-workbook', '/free-workbook/korean-handwriting', '/diaries', '/products/diary-000003', '/fonts/fumiune']) {
        const response = await page.goto(`${preview}/${locale}${path}`);
        expect(response!.status(), `${locale}${path}`).toBe(200);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        // No order form, consent, checkout or download on a translated page.
        await expect(page.locator('main form, main input[type="text"], main [name="consent"]'), `${locale}${path}`).toHaveCount(0);
        // The one file link allowed is the already public Korean-explained free workbook, on its own page.
        for (const href of await hrefs(page, 'main a')) {
          if (path === '/free-workbook' && href === 'http://127.0.0.1:54329/free/test-free-workbook.pdf') continue;
          expect(href ?? '', `${locale}${path}`).not.toMatch(/^\/(en|ja)\/checkout|\/api\/downloads|\.pdf/);
        }
        // Interface text is not left in Korean: Hangul appears only inside elements marked lang="ko".
        const stray = await page.evaluate(() => {
          const out: string[] = [];
          const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (/[가-힣]/.test(node.textContent ?? '') && !node.parentElement?.closest('[lang|="ko"]')) out.push(node.textContent!.trim().slice(0, 60));
          }
          return out;
        });
        expect(stray, `${locale}${path}`).toEqual([]);
      }
      // A Korean-explained workbook: its own languages, priced in won, ordered on its Korean page.
      await page.goto(`${preview}/${locale}/books/bimoji-monthly-03`);
      await expect(page.locator('[data-language-facts]')).toHaveAttribute('data-language-facts', 'ja|ko|ja,ko');
      await expect(page.locator('[data-order-in-korean]').getByRole('link')).toHaveAttribute('href', '/books/bimoji-monthly-03');
      // The English-explained edition: a preview with its verified page count; no price, no order link.
      await page.goto(`${preview}/${locale}/books/korean-handwriting-03`);
      const product = page.locator('[data-product-page="korean-handwriting-03"]');
      await expect(product).toHaveAttribute('data-edition-status', 'preview');
      await expect(page.locator('[data-sale-status="preview"]')).toHaveCount(1);
      await expect(page.locator('[data-language-facts]')).toHaveAttribute('data-language-facts', 'ko|en|ko,en');
      await expect(page.locator('main')).toContainText(locale === 'en' ? '95 pages' : '95ページ');
      await expect(page.locator('main')).not.toContainText(/₩|원/);
      await expect(page.locator('[data-order-in-korean]')).toHaveCount(0);
      // A diary is the same SKU in every language: its pages are printed in Korean and it is ordered on its Korean page.
      await page.goto(`${preview}/${locale}/products/diary-000003`);
      await expect(page.locator('[data-language-facts]')).toHaveAttribute('data-language-facts', '||ko');
      await expect(page.locator('[data-file-language="ko"]')).toBeVisible();
      await expect(page.locator('[data-order-in-korean]').getByRole('link').first()).toHaveAttribute('href', '/products/diary-000003');
    }
    // Japanese: the Japanese-explained edition is planned; the English edition is shown as what it is.
    await page.goto(`${preview}/ja/books`);
    await expect(page.locator('[data-edition="korean-handwriting-ja"]')).toContainText('準備中');
    await page.goto(`${preview}/ja/books/korean-handwriting-03`);
    await expect(page.locator('[data-edition="korean-handwriting-en"]')).toBeVisible();
    await expect(page.locator('main')).toContainText('英語');
    // Nothing exists for an issue the edition does not have.
    expect((await page.request.get(`${preview}/en/books/korean-handwriting-13`)).status()).toBe(404);
  } finally {
    await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', consent: false }) });
  }
});

test('I10: switching language on catalog pages keeps the product, filters and fragment; never a sibling edition', async ({ browser }) => {
  await seedDiaries();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(`${preview}/diaries?duration=24&format=dated&colour=sage#list`);
    const koCards = await hrefs(page, 'main a[href^="/products/diary-"]');
    await langLinks(page).filter({ hasText: 'English' }).click();
    await expect(page).toHaveURL(`${preview}/en/diaries?duration=24&format=dated&colour=sage#list`);
    // The same products in the same order, with English links.
    expect(await hrefs(page, 'main a[href^="/en/products/diary-"]')).toEqual(koCards.map((href) => `/en${href}`));
    await page.locator('[aria-label="Length"]').first().getByRole('link', { name: '3 years' }).click();
    await expect(page).toHaveURL(/\/en\/diaries\?.*duration=36/);
    await langLinks(page).filter({ hasText: '日本語' }).click();
    await expect(page).toHaveURL(/\/ja\/diaries\?.*duration=36/);
    await expect(page.locator('main')).toContainText('3年');
    // Product pages keep their exact SKU (and colour) across languages.
    await page.goto(`${preview}/en/products/diary-000037?colour=sage`);
    await langLinks(page).filter({ hasText: '日本語' }).click();
    await expect(page).toHaveURL(`${preview}/ja/products/diary-000037?colour=sage`);
    await langLinks(page).filter({ hasText: '한국어' }).click();
    await expect(page).toHaveURL(`${preview}/products/diary-000037?colour=sage`);
    // A Korean-explained workbook stays itself in English; the English-explained edition is never swapped in.
    await page.goto(`${preview}/books/bimoji-monthly-05`);
    await langLinks(page).filter({ hasText: 'English' }).click();
    await expect(page).toHaveURL(`${preview}/en/books/bimoji-monthly-05`);
    await expect(page.locator('[data-product-page]')).toHaveAttribute('data-product-page', 'bimoji-monthly-05');
    await page.goto(`${preview}/en/books/korean-handwriting-05`);
    await langLinks(page).filter({ hasText: '日本語' }).click();
    await expect(page).toHaveURL(`${preview}/ja/books/korean-handwriting-05`);
    await expect(page.locator('[data-product-page]')).toHaveAttribute('data-product-page', 'korean-handwriting-05');
  } finally {
    await context.close();
    await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', consent: false }) });
  }
});

test('I11: the preview gallery opens, labelled in the page language, and closes with Escape', async ({ page }) => {
  await page.goto(`${preview}/ja/books/bimoji-monthly-02`);
  const opener = page.locator('main a[class*="previewLink"]').first();
  // Opened from the keyboard (WebKit, like Safari, does not focus a link on a mouse click).
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText(/[가-힣]/);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('I12: Japanese hero wraps at the phrase, never leaving に。 alone, at every phone width', async ({ page }) => {
  for (const width of [430, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${preview}/ja`);
    await page.evaluate(() => document.fonts.ready);
    const lines = await page.locator('h1').evaluate((heading) => {
      const range = document.createRange();
      const tops = new Map<number, string>();
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.textContent!.length; i += 1) {
          range.setStart(node, i); range.setEnd(node, i + 1);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const top = Math.round(rect.top / 4);
          tops.set(top, (tops.get(top) ?? '') + node.textContent![i]);
        }
      }
      return [...tops.values()].map((line) => line.replace(/​/g, ''));
    });
    expect(lines, String(width)).toEqual(['一文字ずつ、', '韓国語をもっと身近に。']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
});

test('I13: preview deployments keep pages out of shared caches; a Korean-only deployment hides every preview page', async ({ request }) => {
  for (const path of ['/', '/en', '/ja/diaries', '/books']) {
    expect((await request.get(`${preview}${path}`)).headers()['cache-control'], path).toContain('private');
  }
  for (const path of ['/en/books', '/en/products/diary-000001', '/ja/free-workbook/korean-handwriting', '/books/korean-handwriting-01', '/free-workbook/korean-handwriting']) {
    expect((await request.get(`${korean}${path}`, { maxRedirects: 0 })).status(), path).toBe(404);
  }
});

test('I14: English and Japanese catalog pages never scroll sideways on a 320 px phone', async ({ page }) => {
  await seedDiaries();
  try {
    await page.setViewportSize({ width: 320, height: 800 });
    for (const locale of ['en', 'ja'] as const) {
      for (const path of ['', '/books', '/books/bimoji-monthly-03', '/books/korean-handwriting-03', '/free-workbook', '/free-workbook/korean-handwriting', '/diaries?duration=12', '/products/diary-000003', '/fonts/fumiune']) {
        await page.goto(`${preview}/${locale}${path}`);
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${locale}${path}`).toBe(0);
      }
    }
  } finally {
    await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', consent: false }) });
  }
});

// ---- English free workbook (Beautiful Korean Handwriting v1.0): local review delivery ----

const reviewFile = process.env.COCONENNE_TEST_KOREAN_FREE_REVIEW === '1'; // set by playwright.config.ts

test('I15: English free workbook in local review: homepage → page → all 83 pages → the original PDF without sign-in', async ({ browser }) => {
  test.skip(!reviewFile, 'Set COCONENNE_KOREAN_FREE_REVIEW_FILE and COCONENNE_KOREAN_FREE_REVIEW_PAGES to the owner PDF and its rendered pages.');
  test.setTimeout(180_000);
  const { createHash } = await import('node:crypto');
  const { readFileSync } = await import('node:fs');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  // Homepage panel and the Free sample link both open the English-explained free workbook.
  await page.goto(`${preview}/en`);
  await expect(page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Free sample' })).toHaveAttribute('href', '/en/free-workbook/korean-handwriting');
  await page.locator('[data-free-workbook-link]').click();
  await expect(page).toHaveURL(`${preview}/en/free-workbook/korean-handwriting`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Beautiful Korean Handwriting — 30-Day Beginner Workbook');
  await expect(page.locator('[data-language-facts]')).toHaveAttribute('data-language-facts', 'ko|en|ko,en');
  // Five pages in place, then the viewer through all 83 with thumbnails, buttons and arrow keys.
  const inline = page.locator('main a[class*="previewLink"]');
  await expect(inline).toHaveCount(5);
  await page.getByRole('button', { name: 'Browse all 83 pages' }).click();
  const viewer = page.locator('[data-preview-viewer]');
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('navigation', { name: 'Preview pages' }).getByRole('button')).toHaveCount(83);
  await expect(viewer).toContainText('Page 1 of 83');
  await expect(viewer).not.toContainText('Preview 1 of');
  const stage = viewer.locator('[data-viewer-stage] img');
  await expect(stage).toHaveAttribute('src', /\/api\/free-workbook\/korean-handwriting\/pages\/p01\.jpg$/);
  await expect.poll(() => stage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1241);
  await page.keyboard.press('ArrowRight');
  await expect(viewer).toContainText('Page 2 of 83');
  await viewer.getByRole('button', { name: 'Page 83 · Progress' }).click();
  await expect(viewer).toContainText('Page 83 of 83');
  await expect(stage).toHaveAttribute('alt', /^Page 83 of 83, .*: Progress$/);
  await expect(viewer.locator('[role="status"], [role="alert"]').filter({ hasText: /Loading|could not/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Every page image answers (a real JPEG of the whole A4 page) through the gated route.
  for (let n = 1; n <= 83; n += 1) {
    const response = await page.request.get(`${preview}/api/free-workbook/korean-handwriting/pages/p${String(n).padStart(2, '0')}.jpg`);
    expect(response.status(), String(n)).toBe(200);
    expect((await response.body()).subarray(0, 3).toString('hex'), String(n)).toBe('ffd8ff');
  }
  // The download is the original file, byte for byte, without signing in.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-free-download]').getByRole('link').click()]);
  expect(download.suggestedFilename()).toBe('COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf');
  const saved = readFileSync((await download.path())!);
  expect(saved.length).toBe(11386888);
  expect(createHash('sha256').update(saved).digest('hex')).toBe('2d38c1a940fd6225eb6239d9a087f6f1dd8afdf3b5d4f64310f6b8498e45d011');
  expect(saved.subarray(0, 5).toString()).toBe('%PDF-');
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith('sb-'))).toEqual([]);
  // Japanese: still the planned edition (準備中); the English file is never offered in its place.
  await page.goto(`${preview}/ja/free-workbook/korean-handwriting`);
  await expect(page.locator('[data-planned-note]')).toContainText('準備中');
  await expect(page.locator('[data-free-download], a[href^="/api/free-workbook"]')).toHaveCount(0);
  // Korean free workbook unchanged: its own file and page.
  await page.goto(`${preview}/free-workbook`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루 한 장, 일본어 손글씨 교정');
  await context.close();
});

test('I16: with review access off, the English free workbook cannot be reached by any URL', async ({ request, page }) => {
  // 3277 is production-like: no review paths, no previews. Every route answers 404, including the optimizer path.
  for (const path of ['/api/free-workbook/korean-handwriting', '/api/free-workbook/korean-handwriting/pages/p01.jpg',
    '/api/free-workbook/korean-handwriting/pages/t83.jpg', '/COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf', '/.coconenne/review/korean-handwriting-free/pages/p01.jpg']) {
    expect((await request.get(`${korean}${path}`, { maxRedirects: 0 })).status(), path).toBe(404);
  }
  expect((await request.head(`${korean}/api/free-workbook/korean-handwriting`)).status()).toBe(404);
  expect((await request.get(`${korean}/_next/image?url=${encodeURIComponent('/api/free-workbook/korean-handwriting/pages/p01.jpg')}&w=640&q=75`)).status()).toBe(400);
  // Where review access is off but English is previewed, the page offers nothing to download.
  test.skip(!!reviewFile, 'The preview server has review access on in this run.');
  await page.goto(`${preview}/en/free-workbook/korean-handwriting`);
  await expect(page.locator('[data-sale-status="preview"]')).toContainText('Free download coming soon');
  await expect(page.locator('[data-free-download], a[href^="/api/free-workbook"]')).toHaveCount(0);
  expect((await request.get(`${preview}/api/free-workbook/korean-handwriting`)).status()).toBe(404);
});
