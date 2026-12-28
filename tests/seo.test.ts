// SEO Phase 2 (DEC-087): fail-closed indexing switch, page policy and equivalence registry, the five publication
// configurations, robots.txt, sitemap XML, the official “c.” icon files and the social cards. Pure modules only
// (node --test). Browser and raw-HTML checks: tests/seo.spec.ts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { faviconIcoSizes, iconFiles, iconPublicPaths, markColours, markDarkColours, markSvg } from '../lib/brand/mark.ts';
import { resolveAvailability } from '../lib/i18n/availability.ts';
import { locales, type Locale } from '../lib/i18n/config.ts';
import { cardList, cardSize } from '../lib/seo/cards.ts';
import { indexingMode, indexingOn } from '../lib/seo/indexing.ts';
import {
  absoluteUrl, candidatePages, canonicalOrigin, decide, pagePath, registry, robotsContent, sitemapUrls, type SeoContext, type SeoPage,
} from '../lib/seo/policy.ts';
import { crawlers, privatePaths, robotsFile, trainingAgents, trainingPolicy } from '../lib/seo/robots.ts';
import { sitemapIndexXml, urlsetXml } from '../lib/seo/sitemap.ts';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const bytes = (path: string) => readFileSync(join(root, path));

// ---------------------------------------------------------------------------------------------- indexing switch

test('SEO-01 indexing is off unless the production deployment says exactly "enabled"', () => {
  const cases: [Record<string, string | undefined>, string][] = [
    [{}, 'disabled'],
    [{ VERCEL_ENV: 'production' }, 'disabled'],
    [{ VERCEL_ENV: 'production', COCONENNE_SEARCH_INDEXING: 'true' }, 'disabled'],
    [{ VERCEL_ENV: 'production', COCONENNE_SEARCH_INDEXING: '1' }, 'disabled'],
    [{ VERCEL_ENV: 'production', COCONENNE_SEARCH_INDEXING: 'Enabled' }, 'disabled'],
    [{ VERCEL_ENV: 'production', COCONENNE_SEARCH_INDEXING: ' enabled' }, 'disabled'],
    [{ VERCEL_ENV: 'preview', COCONENNE_SEARCH_INDEXING: 'enabled' }, 'disabled'],
    [{ VERCEL_ENV: 'development', COCONENNE_SEARCH_INDEXING: 'enabled' }, 'disabled'],
    [{ COCONENNE_SEARCH_INDEXING: 'enabled' }, 'disabled'],
    [{ NODE_ENV: 'production', COCONENNE_SEARCH_INDEXING: 'enabled' }, 'disabled'],
    [{ VERCEL_ENV: 'production', COCONENNE_SEARCH_INDEXING: 'enabled' }, 'enabled'],
  ];
  for (const [env, mode] of cases) assert.equal(indexingMode(env), mode, JSON.stringify(env));
});

test('SEO-02 the local simulation never switches on in a Vercel build or function', () => {
  assert.equal(indexingMode({ COCONENNE_SEO_SIMULATE_INDEXING: '1' }), 'simulated');
  assert.equal(indexingMode({ COCONENNE_SEO_SIMULATE_INDEXING: 'true' }), 'disabled');
  assert.equal(indexingMode({ COCONENNE_SEO_SIMULATE_INDEXING: '1', VERCEL: '1' }), 'disabled');
  assert.equal(indexingMode({ COCONENNE_SEO_SIMULATE_INDEXING: '1', VERCEL_ENV: 'preview' }), 'disabled');
  assert.equal(indexingMode({ COCONENNE_SEO_SIMULATE_INDEXING: '1', VERCEL: '1', VERCEL_ENV: 'production' }), 'disabled');
  assert.equal(indexingOn('disabled'), false);
  assert.equal(indexingOn('simulated'), true);
});

// ------------------------------------------------------------------------------------------- policy and registry

const contextFor = (published: Locale[], mode: SeoContext['mode'] = 'enabled'): SeoContext =>
  ({ mode, publicLocales: resolveAvailability(published.map((locale) => ({ locale, published: true })), { env: {} }).public });
const failedContext = (mode: SeoContext['mode'] = 'enabled'): SeoContext => ({ mode, publicLocales: resolveAvailability(null, { env: {} }).public });

const home: SeoPage = { kind: 'home' };
const diaries: SeoPage = { kind: 'diaries' };
const fumiune: SeoPage = { kind: 'fumiune' };
const diary: SeoPage = { kind: 'product', slug: 'diary-000003', shared: true };

test('SEO-03 while indexing is disabled every page says noindex, nofollow and nothing is in a sitemap', () => {
  const pages: SeoPage[] = [home, diaries, fumiune, diary, { kind: 'books' }, { kind: 'free' }, { kind: 'login' },
    { kind: 'korean-free', downloadPublic: true }, { kind: 'bimoji-issue', slug: 'bimoji-monthly-01', published: true }];
  for (const page of pages) for (const locale of locales) {
    const decision = decide(page, locale, contextFor(['en', 'ja'], 'disabled'));
    assert.equal(robotsContent(decision.robots), 'noindex, nofollow', `${page.kind} ${locale}`);
    assert.equal(decision.sitemap, false);
  }
});

test('SEO-04 canonical URLs are absolute, on the apex origin, without query or fragment', () => {
  assert.equal(canonicalOrigin, 'https://coconenne.net');
  assert.equal(decide(home, 'ko', contextFor([])).canonical, 'https://coconenne.net/');
  assert.equal(decide(home, 'en', contextFor(['en'])).canonical, 'https://coconenne.net/en');
  assert.equal(decide(diaries, 'en', contextFor(['en'])).canonical, 'https://coconenne.net/en/diaries');
  assert.equal(decide({ kind: 'korean-free', downloadPublic: true }, 'en', contextFor(['en'])).canonical, 'https://coconenne.net/en/free-workbook/korean-handwriting');
  for (const page of [home, diaries, fumiune, diary]) for (const locale of locales) {
    const url = new URL(decide(page, locale, contextFor(['en', 'ja'])).canonical);
    assert.equal(url.origin, canonicalOrigin);
    assert.equal(url.search + url.hash, '');
  }
});

test('SEO-05 different learning products are never declared translations (no hreflang across subjects)', () => {
  const all = contextFor(['en', 'ja']);
  for (const page of [{ kind: 'books' }, { kind: 'free' }, { kind: 'korean-free', downloadPublic: true },
    { kind: 'bimoji-issue', slug: 'bimoji-monthly-01', published: true }, { kind: 'korean-issue', slug: 'korean-handwriting-01' }] as SeoPage[]) {
    assert.equal(registry(page).group, null, page.kind);
    for (const locale of locales) assert.equal(decide(page, locale, all).languages, null, `${page.kind} ${locale}`);
  }
  // /books in Korean (Japanese handwriting) and /en/books (Korean handwriting) are each primary for their own audience.
  assert.equal(decide({ kind: 'books' }, 'ko', all).robots.index, true);
  assert.equal(decide({ kind: 'books' }, 'en', all).robots.index, true);
  assert.equal(decide({ kind: 'books' }, 'ja', all).robots.index, true);
  // The Japanese free workbook belongs to Japanese readers alone.
  assert.equal(decide({ kind: 'korean-ja-free' }, 'ja', all).robots.index, true);
  assert.equal(robotsContent(decide({ kind: 'korean-ja-free' }, 'ko', all).robots), 'noindex, follow');
  assert.equal(decide({ kind: 'korean-ja-free' }, 'ja', contextFor(['en'])).robots.index, false);
  // The Korean free workbook is for Korean readers; the English one for English readers.
  assert.equal(decide({ kind: 'free' }, 'ko', all).robots.index, true);
  assert.equal(robotsContent(decide({ kind: 'free' }, 'en', all).robots), 'noindex, follow');
  assert.equal(decide({ kind: 'korean-free', downloadPublic: true }, 'en', all).robots.index, true);
  assert.equal(robotsContent(decide({ kind: 'korean-free', downloadPublic: true }, 'ko', all).robots), 'noindex, follow');
  assert.equal(robotsContent(decide({ kind: 'korean-free', downloadPublic: true }, 'ja', all).robots), 'noindex, follow');
});

test('SEO-06 availability states only ever remove pages: unpublished products, preview editions, unpublished downloads', () => {
  const all = contextFor(['en', 'ja']);
  assert.equal(decide({ kind: 'bimoji-issue', slug: 'bimoji-monthly-01', published: false }, 'ko', all).robots.index, false);
  assert.equal(decide({ kind: 'korean-free', downloadPublic: false }, 'en', all).robots.index, false);
  for (const locale of locales) assert.equal(decide({ kind: 'korean-issue', slug: 'korean-handwriting-01' }, locale, all).robots.index, false);
  assert.equal(robotsContent(decide({ kind: 'login' }, 'ko', all).robots), 'noindex, follow');
  assert.equal(robotsContent(decide({ kind: 'product', slug: 'font-x', shared: false }, 'en', all).robots), 'noindex, follow');
  assert.equal(decide({ kind: 'product', slug: 'font-x', shared: false }, 'ko', all).robots.index, true);
});

/** hreflang of every shared page must be reciprocal and self-referencing, and list only public languages. */
function assertReciprocal(page: SeoPage, context: SeoContext) {
  const expected = locales.filter((code) => context.publicLocales.includes(code));
  for (const locale of expected) {
    const decision = decide(page, locale, context);
    if (expected.length < 2) { assert.equal(decision.languages, null, `${page.kind} ${locale} alone`); continue; }
    const languages = decision.languages!;
    assert.deepEqual(Object.keys(languages).filter((key) => key !== 'x-default').sort(), [...expected].sort(), `${page.kind} ${locale}`);
    assert.equal(languages[locale], decision.canonical, 'self-referencing');
    assert.equal(languages['x-default'], absoluteUrl(page.kind === 'home' ? '/' : pagePath(page)), 'x-default is the Korean page');
    for (const other of expected) assert.deepEqual(decide(page, other, context).languages, languages, 'reciprocal');
  }
}

test('SEO-07 the five publication configurations (Korean only, +English, +Japanese, all, settings unreadable)', () => {
  const configurations: [string, SeoContext, Locale[]][] = [
    ['ko', contextFor([]), ['ko']],
    ['ko+en', contextFor(['en']), ['ko', 'en']],
    ['ko+ja', contextFor(['ja']), ['ko', 'ja']],
    ['all', contextFor(['en', 'ja']), ['ko', 'en', 'ja']],
    ['unreadable', failedContext(), ['ko']],
  ];
  const catalog = [{ slug: 'diary-000003', category: 'diary' }, { slug: 'bimoji-monthly-01', category: 'handwriting' }];
  const pages = candidatePages(catalog, { issueSlugs: ['bimoji-monthly-01', 'bimoji-monthly-02'], koreanFreePublic: true });
  for (const [name, context, expected] of configurations) {
    assert.deepEqual([...context.publicLocales], expected, name);
    for (const page of [home, diaries, fumiune, diary]) assertReciprocal(page, context);
    for (const locale of locales) {
      const urls = sitemapUrls(locale, pages, context);
      if (!expected.includes(locale)) {
        // An unpublished language: no sitemap entries, and its pages (an operator preview) are private.
        assert.equal(urls.length, 0, `${name}: ${locale} has no sitemap`);
        assert.equal(decide(home, locale, context).audience, 'private');
        assert.equal(robotsContent(decide(home, locale, context).robots), 'noindex, nofollow');
        continue;
      }
      // No URL of an unpublished language ever appears, as a page or as an alternate.
      const text = JSON.stringify(urls);
      for (const hidden of locales.filter((code) => !expected.includes(code))) assert.ok(!text.includes(`coconenne.net/${hidden}`), `${name}: ${hidden} leaked`);
    }
  }
});

test('SEO-08 sitemap candidates: published products only, the right pages per language, no filters', () => {
  const catalog = [{ slug: 'diary-000003', category: 'diary' }, { slug: 'bimoji-monthly-01', category: 'handwriting' }];
  const pages = candidatePages(catalog, { issueSlugs: ['bimoji-monthly-01', 'bimoji-monthly-02'], koreanFreePublic: true });
  const context = contextFor(['en']);
  const ko = sitemapUrls('ko', pages, context).map((url) => url.loc);
  const en = sitemapUrls('en', pages, context).map((url) => url.loc);
  assert.deepEqual(ko, ['/', '/apps/mellow', '/projects', '/about', '/books', '/free-workbook', '/diaries', '/fonts/fumiune', '/books/bimoji-monthly-01', '/products/diary-000003'].map(absoluteUrl));
  assert.deepEqual(en, ['/en', '/en/apps/mellow', '/en/projects', '/en/about', '/en/books', '/en/free-workbook/korean-handwriting', '/en/diaries', '/en/fonts/fumiune', '/en/products/diary-000003'].map(absoluteUrl));
  for (const loc of [...ko, ...en]) assert.ok(!loc.includes('?') && !loc.includes('#'), loc);
  // The English free workbook is listed only while its download is public.
  const withoutDownload = candidatePages(catalog, { issueSlugs: [], koreanFreePublic: false });
  assert.ok(!sitemapUrls('en', withoutDownload, context).some((url) => url.loc.endsWith('/korean-handwriting')));
  // A failed catalog read is not an empty catalog: the route answers 503 (lib/seo/sitemap-data.ts), never this list.
  assert.match(read('lib/seo/sitemap-data.ts'), /status: 'unavailable'/);
});

// ------------------------------------------------------------------------------------------------------ robots.txt

test('SEO-09 robots.txt: public pages crawlable, private sections listed, no sitemap and no training rule yet', () => {
  const off = robotsFile('disabled');
  assert.equal(off.sitemap, undefined);
  assert.equal(off.rules.length, 1);
  assert.equal(off.rules[0].userAgent, '*');
  assert.equal(off.rules[0].allow, '/');
  const disallow = off.rules[0].disallow as string[];
  for (const path of ['/studio', '/checkout', '/library', '/orders', '/demo', '/api/', '/auth/', '/en/studio', '/ja/library']) assert.ok(disallow.includes(path), path);
  // Public pages and sign-in stay readable, so crawlers can see their noindex.
  for (const path of ['/', '/login', '/en', '/books', '/diaries', '/free-workbook', '/_next/']) assert.ok(!disallow.some((rule) => path.startsWith(rule)), path);
  assert.deepEqual(privatePaths(), disallow);
  assert.equal(robotsFile('enabled').sitemap, 'https://coconenne.net/sitemap.xml');
  assert.equal(robotsFile('simulated').sitemap, 'https://coconenne.net/sitemap.xml');
  // Training policy is an owner decision: not activated.
  assert.equal(trainingPolicy, 'unspecified');
  const blocked = robotsFile('enabled', 'disallow').rules[1];
  assert.deepEqual(blocked, { userAgent: trainingAgents, disallow: '/' });
});

test('SEO-10 crawler registry: mixed-purpose search agents are never treated as training crawlers', () => {
  const byAgent = new Map(crawlers.map((crawler) => [crawler.agent, crawler]));
  for (const agent of ['Googlebot', 'Google-Extended', 'Bingbot', 'OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot',
    'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Yeti', 'Applebot', 'Applebot-Extended', 'CCBot']) assert.ok(byAgent.has(agent), agent);
  for (const agent of ['Googlebot', 'Bingbot', 'Yeti', 'Applebot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'ChatGPT-User', 'Claude-User', 'Perplexity-User']) {
    assert.ok(!trainingAgents.includes(agent), agent);
  }
  assert.deepEqual([...trainingAgents].sort(), ['Applebot-Extended', 'CCBot', 'ClaudeBot', 'GPTBot', 'Google-Extended']);
});

// ---------------------------------------------------------------------------------------------------- sitemap XML

test('SEO-11 sitemap XML is well-formed, escaped, absolute and has hreflang alternates only where declared', () => {
  const xml = urlsetXml([
    { loc: 'https://coconenne.net/diaries', alternates: { ko: 'https://coconenne.net/diaries', en: 'https://coconenne.net/en/diaries', 'x-default': 'https://coconenne.net/diaries' } },
    { loc: 'https://coconenne.net/books?a=1&b=<2>', alternates: null },
  ]);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9" xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml">/);
  assert.ok(xml.includes('<loc>https://coconenne.net/books?a=1&amp;b=&lt;2&gt;</loc>'));
  assert.equal((xml.match(/<xhtml:link rel="alternate"/g) ?? []).length, 3);
  assert.ok(!/lastmod|priority|changefreq/.test(xml));
  assert.equal((xml.match(/<url>/g) ?? []).length, (xml.match(/<\/url>/g) ?? []).length);
  const plain = urlsetXml([{ loc: 'https://coconenne.net/', alternates: null }]);
  assert.ok(!plain.includes('xmlns:xhtml'));
  const index = sitemapIndexXml(['ko', 'en']);
  assert.ok(index.includes('<loc>https://coconenne.net/sitemap/ko.xml</loc>') && index.includes('<loc>https://coconenne.net/sitemap/en.xml</loc>'));
  assert.match(index, /<sitemapindex xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
});

test('SEO-12 routes and wiring: sitemaps 404 while off, proxy leaves the static SEO files alone, fail-closed layout', () => {
  assert.match(read('app/sitemap.xml/route.ts'), /sitemapNotFound\(\)/);
  assert.match(read('app/sitemap/[file]/route.ts'), /sitemapNotFound\(\)/);
  const proxy = read('proxy.ts');
  for (const token of ['favicon\\\\.ico', 'icon\\\\.svg', 'apple-touch-icon\\\\.png', 'robots\\\\.txt', 'sitemap\\\\.xml', 'sitemap/', 'og/']) assert.ok(proxy.includes(token), token);
  const layout = read('app/[locale]/layout.tsx');
  assert.match(layout, /robots: \{ index: false, follow: false \}/);
  assert.match(layout, /metadataBase: new URL\(canonicalOrigin\)/);
  // Every public page family takes its metadata from the central policy.
  for (const file of ['page.tsx', 'books/page.tsx', 'books/[slug]/page.tsx', 'diaries/page.tsx', 'products/[slug]/page.tsx', 'free-workbook/page.tsx',
    'free-workbook/korean-handwriting/page.tsx', 'fonts/fumiune/page.tsx', 'login/page.tsx']) assert.match(read(`app/[locale]/${file}`), /pageMetadata\(/, file);
  // Product publication changes reach the sitemap's cached catalog read.
  for (const file of ['actions.ts', 'batch-actions.ts', 'status-actions.ts']) {
    const source = read(`app/[locale]/studio/products/${file}`);
    assert.ok(!source.includes("revalidatePath('/', 'layout')"), file);
    assert.match(source, /revalidateCatalog\(\)/, file);
  }
});

// ------------------------------------------------------------------------------------------------------ brand icon

/** Minimal PNG reader (8-bit RGB/RGBA, non-interlaced): dimensions and pixels, for checking the generated icons. */
function decodePng(buffer: Buffer) {
  assert.equal(buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  let offset = 8; let width = 0; let height = 0; let colourType = 0; const data: Buffer[] = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset); const type = buffer.toString('ascii', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); assert.equal(body[8], 8); colourType = body[9]; assert.equal(body[12], 0); }
    if (type === 'IDAT') data.push(body);
    offset += 12 + length;
  }
  const channels = colourType === 6 ? 4 : colourType === 2 ? 3 : 0;
  assert.ok(channels, `colour type ${colourType}`);
  const raw = inflateSync(Buffer.concat(data)); const stride = width * channels; const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]; const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels] : 0; const b = y ? pixels[(y - 1) * stride + x] : 0;
      const c = x >= channels && y ? pixels[(y - 1) * stride + x - channels] : 0;
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      const predictor = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      pixels[y * stride + x] = (line[x] + predictor) & 0xff;
    }
  }
  const at = (x: number, y: number) => { const i = (y * width + x) * channels; return { r: pixels[i], g: pixels[i + 1], b: pixels[i + 2], a: channels === 4 ? pixels[i + 3] : 255 }; };
  return { width, height, at };
}

const hex = (value: string) => ({ r: parseInt(value.slice(1, 3), 16), g: parseInt(value.slice(3, 5), 16), b: parseInt(value.slice(5, 7), 16) });
const near = (p: { r: number; g: number; b: number }, q: { r: number; g: number; b: number }, tolerance: number) =>
  Math.abs(p.r - q.r) <= tolerance && Math.abs(p.g - q.g) <= tolerance && Math.abs(p.b - q.b) <= tolerance;

test('SEO-13 icon master: an original vector drawing, the approved colours, no fonts, text, gradients or effects', () => {
  const svg = markSvg({ fill: 0.84, background: 'transparent' });
  assert.equal(read('assets/brand/icon/coconenne-c.svg').trim(), svg.trim());
  assert.ok(svg.includes(markColours.letter) && svg.includes(markColours.period));
  // The served icon.svg is Design A with one dark-scheme rule (owner-approved): its attributes are Design A, so a
  // renderer without CSS shows Design A; the only CSS is the prefers-color-scheme: dark colour swap. Same geometry.
  const adaptive = read('public/icon.svg').trim();
  assert.equal(adaptive, markSvg({ fill: 0.84, background: 'transparent', scheme: 'adaptive' }).trim());
  assert.equal(adaptive.replace(/<style>.*?<\/style>/, '').replace(/ class="[lp]"/g, ''), svg.trim(), 'adaptive = Design A + style');
  assert.equal([...adaptive.matchAll(/<style>(.*?)<\/style>/g)].map((m) => m[1]).join(''),
    `@media (prefers-color-scheme:dark){.l{fill:${markDarkColours.letter}}.p{fill:${markDarkColours.period}}}`);
  const dark = markSvg({ fill: 0.84, background: 'transparent', scheme: 'dark' });
  assert.equal(dark.replace(markDarkColours.letter, markColours.letter).replace(markDarkColours.period, markColours.period), svg, 'dark = same geometry');
  assert.throws(() => markSvg({ fill: 0.76, background: 'ivory', scheme: 'adaptive' }), 'home-screen icons never adapt');
  for (const file of iconFiles) if (file.file !== 'icon.svg') assert.ok(!('scheme' in file) || file.scheme !== 'adaptive', file.file);
  for (const each of [svg, adaptive, dark]) assert.ok(!/<text|font-family|@font-face|<image|Gradient|filter|stroke=|url\(/i.test(each), 'no text, fonts, raster, gradients, filters');
  assert.ok(!svg.includes(markColours.ivory), 'transparent master has no background');
  assert.ok(markSvg({ fill: 0.76, background: 'ivory' }).includes(markColours.ivory));
  assert.throws(() => markSvg({ fill: 0.7, background: 'transparent' }));
  assert.throws(() => markSvg({ fill: 0.9, background: 'transparent' }));
  for (const file of readdirSync(join(root, 'assets/brand/icon'))) assert.ok(!/\.(ttf|otf|woff2?)$/i.test(file), file);
});

test('SEO-14 icon files: sizes, transparency or ivory, visible green period at 16 px, ICO with 16/32/48, recorded hashes', () => {
  const ink = hex(markColours.letter); const period = hex(markColours.period); const ivory = hex(markColours.ivory);
  for (const entry of iconFiles.filter((file) => file.size !== null)) {
    const png = decodePng(bytes(`public/${entry.file}`));
    assert.equal(png.width, entry.size, entry.file); assert.equal(png.height, entry.size, entry.file);
    const corner = png.at(0, 0);
    if (entry.background === 'transparent') assert.equal(corner.a, 0, `${entry.file} transparent corner`);
    else assert.ok(corner.a === 255 && near(corner, ivory, 1), `${entry.file} ivory corner (no rounded transparency)`);
    let letter = 0; let green = 0;
    for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
      const p = png.at(x, y);
      if (p.a > 200 && near(p, ink, 24)) letter++;
      if (p.a > 200 && near(p, period, 28)) green++;
    }
    assert.ok(letter > 0, `${entry.file} has the letter`);
    // The period stays a distinct green dot even at 16 px.
    assert.ok(green >= (entry.size! <= 16 ? 2 : entry.size! / 4), `${entry.file} period visible (${green} px)`);
  }
  const ico = bytes('public/favicon.ico');
  assert.equal(ico.readUInt16LE(2), 1); assert.equal(ico.readUInt16LE(4), faviconIcoSizes.length);
  faviconIcoSizes.forEach((size, i) => {
    assert.equal(ico.readUInt8(6 + i * 16), size);
    const length = ico.readUInt32LE(6 + i * 16 + 8); const offset = ico.readUInt32LE(6 + i * 16 + 12);
    assert.deepEqual(ico.subarray(offset, offset + length), bytes(`public/favicon-${size}.png`));
  });
  const manifest = JSON.parse(read('assets/brand/icon/manifest.json')) as { files: { path: string; sha256: string }[] };
  for (const item of manifest.files) assert.equal(createHash('sha256').update(bytes(item.path)).digest('hex'), item.sha256, item.path);
  for (const path of iconPublicPaths) assert.ok(existsSync(join(root, 'public', path)), path);
  // Linked once each, no manifest, no PWA.
  const icons = read('lib/brand/icons.ts');
  assert.ok(!/manifest|serviceWorker/i.test(icons.replace(/No web manifest[^\n]*/, '')));
  assert.ok(!existsSync(join(root, 'public/manifest.json')) && !existsSync(join(root, 'app/manifest.ts')));
});

// --------------------------------------------------------------------------------------------------- social cards

test('SEO-15 social cards: 1200×630 JPEGs from published covers, alt text, no prices, ratings or private data', () => {
  const manifest = JSON.parse(read('public/og/manifest.json')) as { files: { path: string; sha256: string; width: number; height: number }[] };
  assert.equal(manifest.files.length, cardList.length);
  const names = new Set<string>();
  for (const card of cardList) {
    assert.ok(!names.has(card.name), card.name); names.add(card.name);
    const file = bytes(`public/og/${card.name}.jpg`);
    assert.equal(file.subarray(0, 2).toString('hex'), 'ffd8', 'JPEG');
    // SOF0/SOF2 frame size
    let i = 2; let size: { w: number; h: number } | null = null;
    while (i < file.length) { const marker = file[i + 1]; const len = file.readUInt16BE(i + 2); if (marker === 0xc0 || marker === 0xc2) { size = { h: file.readUInt16BE(i + 5), w: file.readUInt16BE(i + 7) }; break; } i += 2 + len; }
    assert.deepEqual(size, { w: cardSize.width, h: cardSize.height }, card.name);
    assert.ok(file.length >= 5_000 && file.length < 300_000, `${card.name} size ${file.length}`);
    assert.ok(card.alt.length > 10, card.name);
    for (const cover of card.covers) { assert.match(cover, /^\/covers\/[a-z0-9-]+\.jpg$/); assert.ok(existsSync(join(root, 'public', cover)), cover); }
    for (const screen of card.screens ?? []) { assert.match(screen, /^\/portfolio\/mellow-(ko|en|ja)-[1-5]-660\.[0-9a-f]{8}\.webp$/); assert.ok(existsSync(join(root, 'public', screen)), screen); }
    const words = [card.eyebrow, ...card.title, card.note ?? '', card.alt].join(' ');
    assert.ok(!/[₩$¥€]|\d+\s*원|price|가격|価格|★|☆|review|리뷰|rating|best ?seller|sale|할인|@|order|주문/i.test(words), `${card.name}: ${words}`);
  }
});
