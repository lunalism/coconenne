// SEO Phase 2 (DEC-087) in the browser and in raw server HTML: icons, robots.txt, sitemaps, canonical, hreflang,
// robots meta, Open Graph, 404s, protected routes, and Studio language publication changing what search engines are
// told, without a redeploy. 3277: production-like, indexing off (as production today). 3281: the same with the local
// indexing simulation. Pure policy: tests/seo.test.ts.
import { readdirSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Browser, type Page } from './support/browser-test';
import { signedIn } from './support/signed-in';

const off = 'http://127.0.0.1:3277';
const simulated = 'http://127.0.0.1:3281';
const mock = 'http://127.0.0.1:54329';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });

/** The <head> facts of a page, from the raw server HTML (no JavaScript). */
async function head(request: APIRequestContext, url: string) {
  const response = await request.get(url, { maxRedirects: 0 });
  const html = await response.text();
  const all = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]);
  const meta = (key: string) => all(new RegExp(`<meta (?:name|property)="${key.replace(/[:]/g, '\\$&')}" content="([^"]*)"`, 'g'));
  return {
    status: response.status(), html,
    lang: /<html[^>]* lang="([^"]*)"/.exec(html)?.[1] ?? null,
    title: /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? null,
    robots: meta('robots'), description: meta('description')[0] ?? null,
    canonical: all(/<link rel="canonical" href="([^"]*)"/g),
    hreflang: Object.fromEntries([...html.matchAll(/<link rel="alternate" hrefLang="([^"]*)" href="([^"]*)"/g)].map((match) => [match[1], match[2]])),
    og: (key: string) => meta(`og:${key}`), twitter: (key: string) => meta(`twitter:${key}`),
    icons: all(/<link rel="(?:icon|apple-touch-icon)" href="([^"]*)"/g),
  };
}

async function seedDiary() {
  await control({ shop: 'reset', consent: true });
  await control({ shop: { seed: 'two', product: false } });
  await control({ shop: { addProducts: [{
    id: '5e5e5e5e-0000-4000-8000-000000000003', slug: 'diary-000003', title: 'TEST ONLY 다이어리 12개월 sage',
    description: 'TEST ONLY 합성 다이어리\n두 줄 소개', cover_path: '/covers/diary-1year-dated-2027-sage.jpg', sort_order: 1000, price_krw: 12000,
    status: 'published', category: 'diary', duration_months: 12, dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 12,
    colour: 'sage', issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
    asset: { id: '6f6f6f6f-0000-4000-8000-000000000003', object_path: 'test/diary-000003.pdf', byte_length: 1000, sha256: 'a'.repeat(64) },
  }] } });
}

test.beforeAll(async () => { await seedDiary(); await control({ locales: 'reset' }); });
test.afterAll(async () => { await control({ locales: 'reset', shop: 'reset' }); });

test('SEO-B1: icons are real image files, linked once each, cacheable; /favicon.ico is no longer the home page', async ({ request }) => {
  const types: Record<string, string> = {
    '/favicon.ico': 'image/x-icon', '/icon.svg': 'image/svg+xml', '/favicon-16.png': 'image/png', '/favicon-32.png': 'image/png', '/favicon-48.png': 'image/png',
    '/icon-96.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png',
  };
  for (const [path, type] of Object.entries(types)) {
    const response = await request.get(`${off}${path}`);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type'], path).toBe(type);
    expect(response.headers()['cache-control'], path).toBe('public, max-age=86400, stale-while-revalidate=604800');
    expect((await response.body()).subarray(0, 15).toString(), path).not.toContain('<!DOCTYPE');
  }
  const page = await head(request, `${off}/`);
  expect(page.icons).toEqual(['/favicon.ico', '/icon.svg', '/icon-96.png', '/icon-192.png', '/apple-touch-icon.png']);
  expect(page.html).not.toContain('rel="manifest"');
  // The IndexNow key file is the key itself; another name of the same shape is no file.
  const key = readdirSync('public').find((name) => /^[0-9a-f]{32}\.txt$/.test(name))!;
  expect(await (await request.get(`${off}/${key}`)).text()).toBe(key.slice(0, 32));
  expect((await request.get(`${off}/${'0'.repeat(32)}.txt`)).status()).toBe(404);
  // Look-alike paths are not files and still go through the proxy (a 404 page in the site's layout).
  for (const path of ['/icon-x', '/favicon.ico.html', '/og/none.jpg']) expect((await request.get(`${off}${path}`)).status(), path).toBe(404);
});

test('SEO-B2: indexing off (production today): noindex everywhere, robots.txt readable without a sitemap, sitemaps 404', async ({ request }) => {
  const robots = await request.get(`${off}/robots.txt`);
  expect(robots.status()).toBe(200);
  const text = await robots.text();
  expect(text).toContain('User-Agent: *\nAllow: /\nDisallow: /api/\nDisallow: /auth/\nDisallow: /studio');
  expect(text).not.toContain('Sitemap:');
  // Training crawlers are refused, search crawlers are not named (lib/seo/robots.ts).
  expect(text).toMatch(/User-Agent: GPTBot\n[\s\S]*User-Agent: Google-Extended\nDisallow: \/\n/);
  expect(text).not.toMatch(/OAI-SearchBot|Googlebot|Bingbot|Yeti/);
  for (const path of ['/sitemap.xml', '/sitemap/ko.xml', '/sitemap/en.xml', '/sitemap/ja.xml']) expect((await request.get(`${off}${path}`)).status(), path).toBe(404);
  for (const path of ['/', '/books', '/books/bimoji-monthly-01', '/free-workbook', '/diaries', '/diaries?duration=12', '/products/diary-000003', '/fonts/fumiune', '/login']) {
    const page = await head(request, `${off}${path}`);
    expect(page.status, path).toBe(200);
    expect(page.robots, path).toEqual(['noindex, nofollow']);
    expect(page.lang, path).toBe('ko');
  }
});

test('SEO-B3: canonical, Open Graph and X cards in raw HTML: absolute production URLs, one line descriptions, own titles', async ({ request }) => {
  const expectations: [string, string, string, string][] = [
    ['/', 'https://coconenne.net', 'coconenne. — Chris가 만드는 앱과 글자, 기록의 도구', '/og/home-ko.jpg'],
    ['/apps/mellow', 'https://coconenne.net/apps/mellow', '', '/og/mellow-ko.jpg'],
    ['/projects', 'https://coconenne.net/projects', '프로젝트 · coconenne', '/og/home-ko.jpg'],
    ['/about', 'https://coconenne.net/about', 'Chris 소개 · coconenne', '/og/home-ko.jpg'],
    ['/books', 'https://coconenne.net/books', '365일 일본어 바른 글씨 습관 · 월간 교재 · coconenne', '/og/bimoji-series.jpg'],
    ['/books/bimoji-monthly-01', 'https://coconenne.net/books/bimoji-monthly-01', '일본어 글씨 교정 교재 PDF 1월호 | 365일 일본어 바른 글씨 습관', '/og/bimoji-monthly-01.jpg'],
    ['/free-workbook', 'https://coconenne.net/free-workbook', '일본어 손글씨 교정 무료 PDF | 83쪽·30일 연습장 · coconenne', '/og/bimoji-free.jpg'],
    ['/diaries?duration=12&colour=sage', 'https://coconenne.net/diaries', '디지털 다이어리 PDF · coconenne', '/og/diaries-ko.jpg'],
    ['/products/diary-000003', 'https://coconenne.net/products/diary-000003', '', '/og/diaries-ko.jpg'],
    ['/fonts/fumiune', 'https://coconenne.net/fonts/fumiune', 'FUMIUNE · 서체 개발 · coconenne', '/og/fumiune-ko.jpg'],
  ];
  for (const [path, canonical, title, card] of expectations) {
    const page = await head(request, `${off}${path}`);
    expect(page.canonical, path).toEqual([canonical]);
    if (title) expect(page.title, path).toBe(title);
    expect(page.title, path).not.toBe(path === '/' ? '' : 'coconenne. — Chris가 만드는 앱과 글자, 기록의 도구');
    expect(page.description, path).toBeTruthy();
    expect(page.description, path).not.toMatch(/\n|\s{2}/);
    expect(page.og('url'), path).toEqual([canonical]);
    expect(page.og('image'), path).toEqual([`https://coconenne.net${card}`]);
    expect(page.og('image:width'), path).toEqual(['1200']);
    expect(page.og('image:height'), path).toEqual(['630']);
    expect(page.og('image:alt')[0]?.length ?? 0, path).toBeGreaterThan(10);
    expect(page.og('locale'), path).toEqual(['ko_KR']);
    expect(page.og('site_name'), path).toEqual(['coconenne']);
    expect(page.twitter('card'), path).toEqual(['summary_large_image']);
    // Never a test-mode price, order or customer detail in sharing metadata.
    const shared = [page.title, page.description, ...page.og('title'), ...page.og('description'), ...page.og('image:alt')].join(' ');
    expect(shared, path).not.toMatch(/₩|원\b|12,000|@|주문번호|test\.pdf/);
  }
  // Each card image exists where the metadata points (served from public/og).
  const card = await request.get(`${off}/og/home-ko.jpg`);
  expect(card.headers()['content-type']).toBe('image/jpeg');
});

test('SEO-B4: 404s and protected routes: right status, noindex, never the home page title', async ({ request }) => {
  for (const path of ['/nope', '/books/nope', '/products/nope', '/en', '/ja/books']) {
    const page = await head(request, `${off}${path}`);
    expect(page.status, path).toBe(404);
    expect(page.robots.join(','), path).toContain('noindex');
    expect(page.title, path).toBe('페이지 없음 · coconenne');
    expect(page.canonical, path).toEqual([]);
    expect(page.hreflang, path).toEqual({});
  }
  for (const base of [off, simulated]) {
    for (const path of ['/library', '/orders/00000000-0000-4000-8000-000000000000', '/studio', '/studio/settings/languages', '/checkout/diary-000003']) {
      const response = await request.get(`${base}${path}`, { maxRedirects: 0 });
      expect(response.status(), `${base}${path}`).toBe(307);
      expect(response.headers().location, path).toMatch(/^\/login\?next=/);
    }
    expect((await request.get(`${base}/auth/callback`, { maxRedirects: 0 })).status()).not.toBe(200);
  }
});

test('SEO-B5: the same content without JavaScript: titles, headings and metadata are server-rendered', async ({ browser, request }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ['/', '/apps/mellow', '/projects', '/about', '/free-workbook', '/diaries', '/fonts/fumiune']) {
    await page.goto(`${off}${path}`);
    const raw = await head(request, `${off}${path}`);
    await expect(page, path).toHaveTitle(raw.title!);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', raw.canonical[0]);
  }
  await context.close();
});

/** Signs in with mock Google and completes MFA enrolment as a Studio operator (as tests/i18n.spec.ts operator). */
async function operator(browser: Browser, app: string) {
  const { totp } = await import('./support/totp.mjs');
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto('/login?next=%2Fstudio');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL(signedIn);
  await page.waitForLoadState('networkidle');
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('seo test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}

async function setLanguage(page: Page, locale: 'en' | 'ja', publish: boolean) {
  const row = page.locator(`[data-language-row="${locale}"]`);
  await row.getByRole('switch').click({ force: true });
  await page.locator(`[data-language-confirm="${locale}"]`).getByRole('button', { name: publish ? '공개로 전환' : '비공개로 전환' }).click();
  await expect(page.locator('[data-language-outcome="changed"]')).toBeVisible();
  await expect(row.locator('[data-state]')).toHaveAttribute('data-state', publish ? 'public' : 'private');
}

test('SEO-B6: simulated indexing: Studio language changes update hreflang and sitemaps at once; previews stay private', async ({ browser, request }) => {
  test.setTimeout(240_000);
  await control({ provider: 'google', resetMfa: true, grant: null, locales: 'reset' });
  const sitemapLocs = async (path: string) => {
    const response = await request.get(`${simulated}${path}`);
    return response.status() === 200 ? [...(await response.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]) : response.status();
  };
  try {
    const { context, page } = await operator(browser, simulated);
    await page.goto('/studio/settings/languages');
    // Studio's change action invalidates the cached reads; start from a Studio change so Korean pages are current.
    await setLanguage(page, 'en', true);
    await setLanguage(page, 'en', false);

    // A: Korean only. Korean pages indexable, no hreflang; one sitemap.
    let home = await head(request, `${simulated}/`);
    expect(home.robots).toEqual(['index, follow']);
    expect(home.hreflang).toEqual({});
    expect(await sitemapLocs('/sitemap.xml')).toEqual(['https://coconenne.net/sitemap/ko.xml']);
    expect(await sitemapLocs('/sitemap/en.xml')).toBe(404);
    const robots = await (await request.get(`${simulated}/robots.txt`)).text();
    expect(robots).toContain('Sitemap: https://coconenne.net/sitemap.xml');
    // An operator preview of unpublished English: served to the operator, private, never indexable or alternate.
    const preview = await context.request.get(`${simulated}/en/diaries`, { maxRedirects: 0 });
    expect(preview.status()).toBe(200);
    expect(preview.headers()['cache-control']).toBe('private, no-store');
    expect(await preview.text()).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect((await request.get(`${simulated}/en/diaries`)).status()).toBe(404);

    // B: Korean + English.
    await setLanguage(page, 'en', true);
    home = await head(request, `${simulated}/`);
    expect(home.hreflang).toEqual({ ko: 'https://coconenne.net', en: 'https://coconenne.net/en', 'x-default': 'https://coconenne.net' });
    const en = await head(request, `${simulated}/en`);
    expect(en.lang).toBe('en');
    expect(en.robots).toEqual(['index, follow']);
    expect(en.canonical).toEqual(['https://coconenne.net/en']);
    expect(en.hreflang).toEqual(home.hreflang);
    expect(en.og('locale')).toEqual(['en_US']);
    expect(en.og('locale:alternate')).toEqual(['ko_KR']);
    // Different learning products are not alternates of each other; each is primary for its own readers.
    for (const path of ['/books', '/en/books', '/free-workbook', '/en/free-workbook/korean-handwriting']) {
      const page = await head(request, `${simulated}${path}`);
      expect(page.hreflang, path).toEqual({});
      expect(page.robots, path).toEqual(['index, follow']);
    }
    for (const path of ['/en/free-workbook', '/free-workbook/korean-handwriting', '/en/books/bimoji-monthly-01', '/books/korean-handwriting-01', '/en/books/korean-handwriting-01', '/login', '/en/login']) {
      expect((await head(request, `${simulated}${path}`)).robots, path).toEqual(['noindex, follow']);
    }
    // Shared diary pages are reciprocal; filtered views keep the plain canonical.
    const diaries = await head(request, `${simulated}/en/diaries?duration=12&format=dated`);
    expect(diaries.canonical).toEqual(['https://coconenne.net/en/diaries']);
    expect(diaries.hreflang).toEqual({ ko: 'https://coconenne.net/diaries', en: 'https://coconenne.net/en/diaries', 'x-default': 'https://coconenne.net/diaries' });
    expect((await head(request, `${simulated}/products/diary-000003`)).hreflang.en).toBe('https://coconenne.net/en/products/diary-000003');
    expect(await sitemapLocs('/sitemap.xml')).toEqual(['https://coconenne.net/sitemap/ko.xml', 'https://coconenne.net/sitemap/en.xml']);
    const enUrls = await sitemapLocs('/sitemap/en.xml') as string[];
    // Products come from the catalog read cached up to 5 minutes (shared by every server of this build); the fixture
    // product is changed through the mock, not Studio, so only the product URL shape is fixed here.
    expect(enUrls.filter((url) => !url.includes('/products/'))).toEqual(['/en', '/en/apps/mellow', '/en/projects', '/en/about', '/en/books', '/en/free-workbook/korean-handwriting', '/en/diaries', '/en/fonts/fumiune']
      .map((path) => `https://coconenne.net${path}`));
    expect(enUrls.filter((url) => url.includes('/products/')).every((url) => /^https:\/\/coconenne\.net\/en\/products\/diary-\d{6}$/.test(url))).toBe(true);
    const koUrls = await sitemapLocs('/sitemap/ko.xml') as string[];
    expect(koUrls.some((url) => /\/products\/diary-\d{6}$/.test(url))).toBe(true);
    expect(koUrls.some((url) => url.includes('?'))).toBe(false);
    expect(koUrls.some((url) => /\/(login|studio|checkout|library|orders)/.test(url))).toBe(false);

    // D: all three, then C: Korean + Japanese.
    await setLanguage(page, 'ja', true);
    expect(Object.keys((await head(request, `${simulated}/ja/fonts/fumiune`)).hreflang).sort()).toEqual(['en', 'ja', 'ko', 'x-default']);
    // Its own learning product for its own readers, like the Korean and English lists.
    expect((await head(request, `${simulated}/ja/books`)).robots).toEqual(['index, follow']);
    await setLanguage(page, 'en', false);
    expect((await head(request, `${simulated}/ja`)).hreflang).toEqual({ ko: 'https://coconenne.net', ja: 'https://coconenne.net/ja', 'x-default': 'https://coconenne.net' });
    expect(await sitemapLocs('/sitemap.xml')).toEqual(['https://coconenne.net/sitemap/ko.xml', 'https://coconenne.net/sitemap/ja.xml']);
    expect(await sitemapLocs('/sitemap/en.xml')).toBe(404);
    expect(JSON.stringify(await sitemapLocs('/sitemap/ja.xml'))).not.toContain('coconenne.net/en');

    // Settings unreadable: Korean only everywhere (pages through the proxy's fresh read; the sitemap's cached read is
    // replaced at the next Studio change or within 60 s).
    await control({ localesMode: 'error' });
    expect((await request.get(`${simulated}/ja`)).status()).toBe(404);
    expect((await head(request, `${simulated}/ja/diaries`)).status).toBe(404);
    await control({ localesMode: 'ok' });
    await setLanguage(page, 'ja', false);
    expect(await sitemapLocs('/sitemap.xml')).toEqual(['https://coconenne.net/sitemap/ko.xml']);
    await context.close();
  } finally {
    await control({ locales: 'reset', localesMode: 'ok', grant: null, resetMfa: true });
  }
});

// The served icon.svg adapts to the browser's colour scheme (owner-approved dark variant); everything else is Design A.
// Browser tab chrome cannot be captured by Playwright, so the icon is drawn the way a browser draws a favicon: as an
// image, decoded at tab sizes (16 and 32 px) on a light (#ffffff) and a dark (#35363a) tab colour, in each scheme.
test('SEO-B7: icon.svg is Design A in light mode and the light “c.” in dark mode; PNG/ICO fallbacks stay Design A; the site has no dark mode', async ({ browser, browserName }) => {
  const sample = async (scheme: 'light' | 'dark', path: string, size: number, tab: string) => {
    const context = await browser.newContext({ colorScheme: scheme });
    const page = await context.newPage();
    await page.goto(`${off}/robots.txt`); // same origin, so the canvas is readable
    const result = await page.evaluate(async ([src, size, tab]) => {
      const image = new Image(); image.src = src; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
      const g = canvas.getContext('2d')!; g.fillStyle = tab; g.fillRect(0, 0, size, size); g.drawImage(image, 0, 0, size, size);
      const data = g.getImageData(0, 0, size, size).data;
      const bg = [parseInt(tab.slice(1, 3), 16), parseInt(tab.slice(3, 5), 16), parseInt(tab.slice(5, 7), 16)];
      let darkest = 1; let lightest = 0; let green = 0; let maxContrast = 0;
      const lum = (r: number, g: number, b: number) => { const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgL = lum(bg[0], bg[1], bg[2]);
      for (let i = 0; i < data.length; i += 4) {
        const [r, gg, b] = [data[i], data[i + 1], data[i + 2]];
        if (Math.abs(r - bg[0]) + Math.abs(gg - bg[1]) + Math.abs(b - bg[2]) < 40) continue;
        if (gg > r + 15 && gg > b + 15) green++; else { const l = lum(r, gg, b); darkest = Math.min(darkest, l); lightest = Math.max(lightest, l); }
        const l = lum(r, gg, b); maxContrast = Math.max(maxContrast, (Math.max(l, bgL) + 0.05) / (Math.min(l, bgL) + 0.05));
      }
      return { green, darkest, lightest, maxContrast };
    }, [`${off}${path}`, size, tab] as const);
    await context.close();
    return result;
  };
  for (const size of [16, 32]) {
    // Light scheme: Design A (dark letter) on a light tab.
    const light = await sample('light', '/icon.svg', size, '#ffffff');
    expect(light.darkest, `light ${size}`).toBeLessThan(0.05); // #24271F core pixels
    expect(light.green, `light ${size} period`).toBeGreaterThanOrEqual(2);
    // Dark scheme: light letter, readable on a dark tab; the green period stays visible.
    const dark = await sample('dark', '/icon.svg', size, '#35363a');
    if (browserName === 'webkit') {
      // Measured: WebKit does not pass the page's colour scheme into an SVG drawn as an image, so it keeps showing
      // Design A (the safe fallback, as before this change). Assert exactly that, so a change in WebKit is noticed.
      expect(dark.darkest, `webkit dark ${size} shows Design A`).toBeLessThan(0.05);
      expect(dark.green, `webkit dark ${size} period`).toBeGreaterThanOrEqual(2);
      continue;
    }
    expect(dark.lightest, `dark ${size}`).toBeGreaterThan(0.7); // #F1EFE7 core pixels
    expect(dark.darkest, `dark ${size} has no Design A letter`).toBeGreaterThan(0.03);
    expect(dark.maxContrast, `dark ${size} contrast`).toBeGreaterThan(7);
    expect(dark.green, `dark ${size} period`).toBeGreaterThanOrEqual(2);
    // Fallbacks (browsers without SVG favicons) are Design A whatever the scheme.
    for (const path of ['/favicon.ico', `/favicon-${size}.png`]) {
      const fallback = await sample('dark', path, size, '#ffffff');
      expect(fallback.darkest, `${path} in dark mode`).toBeLessThan(0.05);
      expect(fallback.green, `${path} period`).toBeGreaterThanOrEqual(2);
    }
  }
  // Home-screen icons keep the ivory background in either scheme.
  const ivory = await sample('dark', '/apple-touch-icon.png', 180, '#000000');
  expect(ivory.darkest).toBeLessThan(0.05); // the Design A letter on the ivory square
  expect(ivory.lightest).toBeGreaterThan(0.85); // the ivory background (#FAF9F5), not transparency
  // The storefront itself does not change with the colour scheme.
  const looks = async (scheme: 'light' | 'dark') => {
    const context = await browser.newContext({ colorScheme: scheme }); const page = await context.newPage();
    await page.goto(`${off}/`);
    const facts = await page.evaluate(() => ({ body: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color, scheme: document.documentElement.getAttribute('data-mantine-color-scheme') }));
    await context.close(); return facts;
  };
  expect(await looks('dark')).toEqual(await looks('light'));
});
