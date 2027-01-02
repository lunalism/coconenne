// What visitors and search engines get when the host makes a stored page under its inner address (Vercel), beside a host that
// does not (tests/support/inner-host.mjs). The inner address must be in no link, and both must send the same.
import { expect, test } from './support/browser-test';

const plain = 'http://127.0.0.1:3288', inner = 'http://127.0.0.1:3287';
const paths = ['/', '/books', '/diaries', '/diaries?duration=12', '/projects', '/about', '/apps/mellow', '/free-workbook', '/free-workbook/korean-handwriting', '/fonts/fumiune', '/terms', '/privacy', '/books/bimoji-monthly-03'];
const inLanguage = (code: string, path: string) => code === 'ko' ? path : `/${code}${path === '/' ? '' : path}`;
const tags = (html: string, pattern: RegExp) => [...html.replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/g, '').matchAll(pattern)].map(([tag]) => tag);

test('INNER-01: every main page in three languages links to real addresses in the first HTML, and tells search engines and shared links the same as elsewhere', async ({ request }) => {
  test.setTimeout(120_000);
  for (const code of ['ko', 'en', 'ja']) for (const path of paths) {
    const address = inLanguage(code, path), bare = path.split('?')[0];
    const [here, there] = await Promise.all([inner, plain].map(async (host) => { const answer = await request.get(host + address); return { status: answer.status(), html: await answer.text() }; }));
    expect(here.status, address).toBe(200);
    for (const tag of tags(here.html, /<[a-z][^>]*>|<script[^>]*ld\+json[\s\S]*?<\/script>/g)) expect(tag, address).not.toContain('site-cache');
    const links = tags(here.html, /<a [^>]*>/g).filter((tag) => /^<a href="[^"]*" lang="\w+" hrefLang=/.test(tag)).map((tag) => /href="([^"]*)"/.exec(tag)![1]).slice(0, 3);
    expect(links, address).toEqual(['ko', 'en', 'ja'].map((to) => inLanguage(to, bare)));
    const own = (html: string) => tags(html, /<link rel="(?:canonical|alternate)"[^>]*>|<meta [^>]*>|<a [^>]*>/g).map((tag) => tag.replaceAll(':3287', ':3288'));
    expect(own(here.html), address).toEqual(own(there.html));
  }
  for (const file of ['/sitemap.xml', '/robots.txt']) expect(await (await request.get(plain + file)).text(), file).not.toContain('site-cache');
  for (const closed of ['/site-cache/ko', '/en/site-cache/ko', '/ja/site-cache/ko/books']) expect((await request.get(plain + closed)).status(), closed).toBe(404);
});

test('INNER-03: whatever can be followed from the three home pages is a real address: links, pictures, downloads, moved pages and the way back from a 404', async ({ request, page }) => {
  test.setTimeout(120_000);
  const internal = /site-cache|\/ko(?=[/?#]|$)|korean-only|\/unavailable|\[(edition|locale)\]/, seen = new Set<string>();
  let next = ['/', '/en', '/ja'];
  while (next.length) {
    const found = new Set<string>();
    for (let at = 0; at < next.length; at += 8) await Promise.all(next.slice(at, at + 8).map(async (path) => {
      seen.add(path);
      const answer = await request.get(inner + path, { maxRedirects: 0 }), moved = answer.headers().location;
      if (moved) { expect(moved, path).not.toMatch(internal); found.add(moved.replace(inner, '')); return; }
      // What is not a stored page is answered by the plain server, as the proxy does on a real host.
      if (answer.status() === 404) { expect((await request.get(plain + path)).status(), path).toBe(200); return; }
      for (const tag of tags(await answer.text(), /<[a-z][^>]*>/g)) for (const [, name, value] of tag.matchAll(/ ([\w-]+)="([^"]*)"/g)) {
        if (!/^(href|src|srcset|action|poster|content)$/i.test(name)) continue;
        expect(value, `${path}: ${tag}`).not.toMatch(internal);
        if (name === 'href' && tag.startsWith('<a ') && /^\/(?!\/)/.test(value)) found.add(value.split('#')[0].replaceAll('&amp;', '&'));
      }
    }));
    next = [...found].filter((path) => path && !seen.has(path) && !/^\/(api|studio|auth|login)(\/|$)|\.[a-z0-9]+$/.test(path));
  }
  expect(seen.size).toBeGreaterThan(60);
  for (const [lost, home] of [['/no-such-page', '/'], ['/en/no-such-page', '/en'], ['/ja/books/none', '/ja']]) {
    await page.goto(inner + lost);
    await expect(page.locator('main a').first()).toHaveAttribute('href', home);
    for (const href of await page.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))) expect(href, lost).not.toMatch(internal);
  }
});

test('INNER-02: the language links work without JavaScript, and say the same before and after it runs on a slow line', async ({ browser }) => {
  const off = await browser.newContext({ javaScriptEnabled: false }), still = await off.newPage();
  await still.goto(`${inner}/books`);
  await still.locator('nav a[hreflang="ja"]').first().click();
  await expect(still).toHaveURL(`${inner}/ja/books`);
  await still.locator('nav a[hreflang="ko"]').first().click();
  await expect(still).toHaveURL(`${inner}/books`);
  await off.close();

  const context = await browser.newContext(), page = await context.newPage(), links = () => page.locator('nav a[hreflang][lang]').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  let release = () => {};
  const line = new Promise<void>((done) => { release = done; });
  await page.route('**/_next/static/**/*.js', async (route) => { await line; await route.continue(); });
  await page.goto(`${inner}/en/diaries?duration=12`, { waitUntil: 'commit' });
  await expect(page.locator('nav a[hreflang="ja"]').first()).toBeAttached();
  const before = await links();
  expect(before).toEqual(['/diaries', '/en/diaries', '/ja/diaries']);
  await expect(page.locator('header nav a[href="/en/books"][aria-current]')).toHaveCount(1);
  release();
  await page.waitForLoadState('load');
  await expect.poll(() => page.evaluate(() => Object.keys(document.querySelector('nav a[hreflang="ja"]')!).some((key) => key.startsWith('__react')))).toBe(true);
  expect(await links()).toEqual(before);
  await page.locator('nav a[hreflang="ja"]').first().click();
  await expect(page).toHaveURL(`${inner}/ja/diaries?duration=12`);
  await context.close();
});
