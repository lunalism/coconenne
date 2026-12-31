// i18n Phases 1–2: locale configuration, locale availability, proxy routing decisions, return paths, analytics paths, dictionaries,
// edition/language mapping and font delivery. Pure modules only (node --test).
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { countablePath } from '../lib/analytics/policy.ts';
import { safeNextPath } from '../lib/auth/policy.ts';
import {
  deploymentPreviewLocales, loadLocaleAvailability, resolveAvailability, servedLocalesSync, staticPublicationSource, switcherLocales,
} from '../lib/i18n/availability.ts';
import {
  isTranslatedPath, koreanOnlySections, koreanSections, localeOfPath, localePath, locales, localeSettings, pathLocale, stripLocale,
  switchLocaleHref, translatedRoutes,
} from '../lib/i18n/config.ts';
import { canSell, editionCovers, editions, featuredEdition, koreanIssues, koreanIssuesFromThisMonth } from '../lib/i18n/editions.ts';
import { kleeOneStylesheet, pretendardPreload, pretendardSlice, pretendardSlices } from '../lib/i18n/fonts.ts';
import { diaryWords } from '../lib/i18n/home.ts';
import { fill, messages } from '../lib/i18n/messages/index.ts';
import { catalogMessages } from '../lib/i18n/messages/catalog.ts';
import { showcase, showcaseCovers } from '../lib/i18n/products.ts';
import { routeRequest } from '../lib/i18n/routing.ts';

const root = join(import.meta.dirname, '..');
const both = ['ko', 'en', 'ja'] as const;

test('i18n config: served locales are Korean plus opted-in previews, never previews on Vercel production', () => {
  assert.deepEqual(servedLocalesSync({}), ['ko']);
  assert.deepEqual(servedLocalesSync({ COCONENNE_PREVIEW_LOCALES: 'ja, en' }), ['ko', 'en', 'ja']);
  assert.deepEqual(servedLocalesSync({ COCONENNE_PREVIEW_LOCALES: 'en,fr,ko' }), ['ko', 'en']);
  assert.deepEqual(servedLocalesSync({ COCONENNE_PREVIEW_LOCALES: 'en,ja', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), ['ko']);
  assert.deepEqual(servedLocalesSync({ COCONENNE_PREVIEW_LOCALES: 'en,ja', VERCEL_ENV: 'preview' }), ['ko', 'en', 'ja']);
  assert.deepEqual(deploymentPreviewLocales({ COCONENNE_PREVIEW_LOCALES: 'ko' }), []);
  assert.deepEqual(switcherLocales({ served: ['ko'] }), []);
  assert.deepEqual(switcherLocales({ served: ['ko', 'en'] }), ['ko', 'en']);
  assert.deepEqual(locales.map((code) => localeSettings[code].nativeName), ['한국어', 'English', '日本語']);
});

test('i18n config: path helpers keep Korean unprefixed and round-trip every locale', () => {
  assert.equal(stripLocale('/en/books/x'), '/books/x');
  assert.equal(stripLocale('/ja'), '/');
  assert.equal(stripLocale('/ko/books'), '/books');
  assert.equal(stripLocale('/books'), '/books');
  assert.equal(stripLocale('/english'), '/english');
  assert.equal(pathLocale('/en/x'), 'en');
  assert.equal(pathLocale('/ko/x'), null);
  assert.equal(pathLocale('/enx'), null);
  assert.equal(localePath('ko', '/books'), '/books');
  assert.equal(localePath('en', '/'), '/en');
  assert.equal(localePath('en', '/#books'), '/en#books');
  assert.equal(localePath('ja', '/diaries?duration=12'), '/ja/diaries?duration=12');
  assert.throws(() => localePath('en', '//evil.example'));
  assert.throws(() => localePath('en', 'https://evil.example'));
  for (const locale of both) for (const path of ['/', '/books', '/products/diary-000123']) {
    assert.equal(stripLocale(localePath(locale, path)), path);
  }
  assert.equal(localeOfPath('/ja/library'), 'ja');
  assert.equal(localeOfPath('/library'), 'ko');
});

test('i18n switcher: the same page, product and filters in the other language', () => {
  assert.equal(switchLocaleHref('en', '/products/diary-000123', '?colour=sage', '#buy'), '/en/products/diary-000123?colour=sage#buy');
  assert.equal(switchLocaleHref('ko', '/en/diaries', '?duration=12&format=dated', ''), '/diaries?duration=12&format=dated');
  assert.equal(switchLocaleHref('ja', '/', '', ''), '/ja');
  assert.equal(switchLocaleHref('ko', '/ja', '?', '#'), '/');
  assert.equal(switchLocaleHref('en', '/ko/books'), '/en/books');
});

test('i18n routing: Korean keeps unprefixed URLs, /ko is canonicalised, route handlers are untouched', () => {
  const enabled = ['ko', 'en', 'ja'] as const;
  assert.deepEqual(routeRequest('/', { enabled }), { kind: 'rewrite', route: 'ko', pathname: '/ko', session: true });
  assert.deepEqual(routeRequest('/books/bimoji-monthly-01', { enabled }), { kind: 'rewrite', route: 'ko', pathname: '/ko/books/bimoji-monthly-01', session: true });
  assert.deepEqual(routeRequest('/studio/orders', { enabled }), { kind: 'rewrite', route: 'ko', pathname: '/ko/studio/orders', session: true });
  assert.deepEqual(routeRequest('/demo/login', { enabled }), { kind: 'rewrite', route: 'ko', pathname: '/ko/demo/login', session: false });
  assert.deepEqual(routeRequest('/ko', { enabled }), { kind: 'redirect', pathname: '/', status: 308 });
  assert.deepEqual(routeRequest('/ko/books', { enabled }), { kind: 'redirect', pathname: '/books', status: 308 });
  // Never an open redirect: the target is always a single-slash same-origin path.
  assert.deepEqual(routeRequest('/ko//evil.example', { enabled }), { kind: 'redirect', pathname: '/evil.example', status: 308 });
  assert.deepEqual(routeRequest('/ko///x', { enabled }), { kind: 'redirect', pathname: '/x', status: 308 });
  for (const path of ['/api/downloads', '/auth/callback', '/auth/logout', '/_next/data/x']) {
    assert.deepEqual(routeRequest(path, { enabled }), { kind: 'next', session: true }, path);
  }
});

test('i18n routing: English and Japanese serve only translated pages; commerce shows a Korean-only notice', () => {
  const enabled = ['ko', 'en', 'ja'] as const;
  for (const route of translatedRoutes) {
    const path = route.replace('*', 'diary-000123');
    assert.deepEqual(routeRequest(localePath('en', path), { enabled }), { kind: 'next', session: true }, path);
    assert.deepEqual(routeRequest(localePath('ja', path), { enabled }), { kind: 'next', session: true }, path);
  }
  // `*` is exactly one segment.
  assert.equal(isTranslatedPath('/books/x'), true);
  assert.equal(isTranslatedPath('/books/x/y'), false);
  assert.equal(isTranslatedPath('/books/'), false);
  assert.equal(isTranslatedPath('/products'), false);
  assert.equal(isTranslatedPath('/free-workbook/other'), false);
  assert.deepEqual(routeRequest('/ja/checkout/diary-000123', { enabled }), { kind: 'rewrite', route: 'korean-only', pathname: '/ja/korean-only/checkout/diary-000123', session: true });
  for (const section of koreanOnlySections) {
    const decision = routeRequest(`/en/${section}/x`, { enabled });
    assert.equal(decision.kind === 'rewrite' && decision.route, 'korean-only', section);
  }
  for (const path of ['/en/studio', '/en/studio/orders', '/ja/demo/login', '/en/zzz', '/en/korean-only/books', '/en/unavailable', '/en/books/a/b', '/ja/products']) {
    const decision = routeRequest(path, { enabled });
    assert.equal(decision.kind === 'rewrite' && decision.route, 'unavailable', path);
  }
  assert.equal((routeRequest('/ja/demo', { enabled }) as { session: boolean }).session, false);
});

test('i18n routing: disabled locales and unknown sections are Korean 404s, never a redirect or a preview', () => {
  assert.deepEqual(routeRequest('/en', { enabled: ['ko'] }), { kind: 'rewrite', route: 'ko-unavailable', pathname: '/ko/unavailable/en', session: true });
  assert.deepEqual(routeRequest('/ja/books', { enabled: ['ko', 'en'] }), { kind: 'rewrite', route: 'ko-unavailable', pathname: '/ko/unavailable/ja/books', session: true });
  for (const path of ['/admin', '/admin/mfa', '/zzz', '/korean-only/books', '/unavailable', '/fr']) {
    const decision = routeRequest(path, { enabled: ['ko', 'en', 'ja'] });
    assert.equal(decision.kind === 'rewrite' && decision.route, 'ko-unavailable', path);
  }
  // Every page section the app has is known to the router (a new section must be listed in koreanSections).
  const sections = readdirSync(join(root, 'app/[locale]'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !['korean-only', 'unavailable'].includes(entry.name)).map((entry) => entry.name).sort();
  assert.deepEqual([...koreanSections].sort(), sections);
});

test('i18n routing: a saved choice opens only the bare home page in that language; explicit URLs win', () => {
  const enabled = ['ko', 'en', 'ja'] as const;
  assert.deepEqual(routeRequest('/', { enabled, preferred: 'ja' }), { kind: 'redirect', pathname: '/ja', status: 307 });
  assert.equal(routeRequest('/books', { enabled, preferred: 'ja' }).kind, 'rewrite');
  assert.equal(routeRequest('/en', { enabled, preferred: 'ja' }).kind, 'next');
  assert.equal(routeRequest('/', { enabled, preferred: 'ko' }).kind, 'rewrite');
  assert.equal(routeRequest('/', { enabled: ['ko'], preferred: 'en' }).kind, 'rewrite'); // preview off: no redirect
  assert.equal(routeRequest('/', { enabled, preferred: 'fr' }).kind, 'rewrite');
  // No loop: the redirect target is a prefixed URL, which never redirects again.
  assert.equal(routeRequest('/ja', { enabled, preferred: 'ja' }).kind, 'next');
});

test('i18n routing: every rewrite target is an internal page-tree path that never routes again', () => {
  const enabled = ['ko', 'en', 'ja'] as const;
  for (const path of ['/', '/books', '/books/bimoji-monthly-01', '/admin/orders', '/zzz', '/en/books/a/b', '/ja/checkout/x', '/en/studio', '/ja/zzz', '/en/library']) {
    const decision = routeRequest(path, { enabled });
    assert.equal(decision.kind, 'rewrite', path);
    if (decision.kind !== 'rewrite') continue;
    assert.match(decision.pathname, /^\/(ko|en|ja)(\/|$)/, path);
    assert.ok(!decision.pathname.startsWith('//'), path);
  }
});

test('i18n auth: sign-in return paths accept enabled locale prefixes only', () => {
  const enabled = ['ko', 'en', 'ja'] as const;
  assert.equal(safeNextPath('/en/library', '/library', enabled), '/en/library');
  assert.equal(safeNextPath('/ja/orders/abc?x=1', '/library', enabled), '/ja/orders/abc?x=1');
  assert.equal(safeNextPath('/en/checkout/diary-000123', '/library', enabled), '/en/checkout/diary-000123');
  assert.equal(safeNextPath('/en/library', '/library', ['ko']), '/library');
  assert.equal(safeNextPath('/en/admin', '/library', enabled), '/library');
  assert.equal(safeNextPath('/en//evil.example', '/library', enabled), '/library');
  assert.equal(safeNextPath('//evil.example/en/library', '/library', enabled), '/library');
  assert.equal(safeNextPath('/ko/library', '/library', enabled), '/library');
  assert.equal(safeNextPath('/library', '/library', enabled), '/library');
});

test('i18n analytics: the same public pages count per locale; private and internal paths never do', () => {
  assert.equal(countablePath('/en'), '/en');
  assert.equal(countablePath('/ja/books/bimoji-monthly-03'), '/ja/books/bimoji-monthly-03');
  assert.equal(countablePath('/en/library'), null);
  assert.equal(countablePath('/en/studio'), null);
  assert.equal(countablePath('/ko'), null);
  assert.equal(countablePath('/ko/books'), null);
  assert.equal(countablePath('/books'), '/books');
});

test('i18n dictionaries: every key filled in every language, placeholders match Korean', () => {
  const leaves = (value: unknown, path = ''): [string, string][] => typeof value === 'string' ? [[path, value]]
    : Array.isArray(value) ? value.flatMap((item, index) => leaves(item, `${path}[${index}]`))
    : Object.entries(value as Record<string, unknown>).flatMap(([key, item]) => leaves(item, path ? `${path}.${key}` : key));
  const shape = (value: unknown): unknown => typeof value === 'string' ? 's' : Array.isArray(value) ? 'list'
    : Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, shape(item)]));
  for (const dictionary of [messages, catalogMessages] as Record<(typeof both)[number], unknown>[]) {
  const korean = new Map(leaves(dictionary.ko));
  for (const locale of both) {
    assert.deepEqual(shape(dictionary[locale]), shape(dictionary.ko), locale);
    for (const [path, text] of leaves(dictionary[locale])) {
      assert.ok(text.trim().length > 0, `${locale} ${path} is empty`);
      const holes = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      const base = korean.get(path);
      if (base !== undefined) assert.deepEqual(holes(text), holes(base), `${locale} ${path}`);
    }
  }
  // English and Japanese interface text is not left in Korean (Korean shows only as marked examples elsewhere).
  for (const locale of ['en', 'ja'] as const) for (const [path, text] of leaves(dictionary[locale])) {
    assert.doesNotMatch(text, /[가-힣]/, `${locale} ${path} contains Hangul`);
  }
  }
  assert.equal(fill(messages.en.shell.accountMenu, { name: 'Mina' }), 'Account menu: Mina');
});

test('i18n diary words exist for English and Japanese', () => {
  for (const locale of ['en', 'ja'] as const) {
    assert.equal(diaryWords[locale].coverAlts.length, 5);
    assert.deepEqual(Object.keys(diaryWords[locale].colours).sort(), ['aqua_2027', 'dusty_blue', 'oatmeal', 'rose_beige', 'sage']);
  }
  assert.equal(diaryWords.en.duration(6), '6 months');
  assert.equal(diaryWords.en.duration(12), '1 year');
  assert.equal(diaryWords.en.duration(36), '3 years');
  assert.equal(diaryWords.ja.duration(24), '2年');
});

test('i18n editions: storefront locale, learning, explanation and PDF language stay separate', () => {
  assert.deepEqual([editions['bimoji-ko'].learning, editions['bimoji-ko'].explanation], ['ja', 'ko']);
  assert.deepEqual([editions['korean-handwriting-en'].learning, editions['korean-handwriting-en'].explanation], ['ko', 'en']);
  assert.deepEqual([editions['korean-handwriting-ja'].learning, editions['korean-handwriting-ja'].explanation], ['ko', 'ja']);
  assert.deepEqual(featuredEdition, { ko: 'bimoji-ko', en: 'korean-handwriting-en', ja: 'korean-handwriting-ja' });
  for (const edition of Object.values(editions)) assert.equal(edition.currency, 'KRW');
  // Only the existing Korean storefront edition can be sold; the others never get a price, link or download.
  assert.equal(canSell('bimoji-ko'), true);
  assert.equal(canSell('korean-handwriting-en'), false);
  assert.equal(canSell('korean-handwriting-ja'), false);
});

test('i18n editions: an unavailable edition never shows another edition as its own', () => {
  assert.deepEqual(editionCovers('korean-handwriting-en'), { from: 'korean-handwriting-en', own: true });
  assert.deepEqual(editionCovers('korean-handwriting-ja'), { from: 'korean-handwriting-ja', own: true });
  assert.equal(showcaseCovers('en')?.label, null);
  assert.equal(showcaseCovers('ja')?.label, null);
  assert.doesNotMatch(showcase.ja.coverAlt(koreanIssues[0]), /英語解説版/);
  assert.match(showcase.en.cardMeta(koreanIssues[0]), /Coming soon/);
  for (const locale of ['en', 'ja'] as const) for (const issue of koreanIssues) {
    assert.doesNotMatch(`${showcase[locale].cardMeta(issue)} ${showcase[locale].panelIssue.text(issue)}`, /₩|원|円|\$|price|価格|download|ダウンロード/i);
  }
});

test('i18n editions: Korean Handwriting issues follow the owner catalog and the current month', () => {
  assert.deepEqual(koreanIssues.map((issue) => issue.pages), [95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95]);
  assert.equal(koreanIssues[11].place, 'Pyeongchang');
  assert.deepEqual(koreanIssuesFromThisMonth(new Date('2026-12-15T00:00:00+09:00')).map((issue) => issue.month), [12, 1, 2]);
  assert.deepEqual(koreanIssuesFromThisMonth(new Date('2026-12-31T16:00:00Z')).map((issue) => issue.month), [1, 2, 3]); // Seoul time
  for (const locale of ['en', 'ja'] as const) assert.equal(showcase[locale].topics.length, 12);
});

test('i18n fonts: every font file is in public/ with its licence and matches its stylesheet; Klee One loads only where needed', () => {
  const css = readFileSync(join(root, 'app/fonts.css'), 'utf8');
  assert.match(pretendardPreload, /^\/webfonts\/pretendard-1\.3\.9\//);
  for (let n = 0; n < pretendardSlices; n += 1) assert.equal(readFileSync(join(root, 'public', pretendardSlice(n))).subarray(0, 4).toString('latin1'), 'wOF2');
  for (let n = 0; n < pretendardSlices; n += 1) assert.ok(css.includes(`font-weight: 45 920; font-display: swap; src: url('${pretendardSlice(n)}') format('woff2'); unicode-range: U+`), `slice ${n}`);
  assert.equal((css.match(/font-family: 'Pretendard';/g) ?? []).length, pretendardSlices);
  assert.match(css.split('\n').find((line) => line.includes(pretendardPreload))!, /U\+20-22/); // the preloaded slice has the Latin text
  assert.match(css, /'Pretendard Fallback'; src: local\('Arial'\)/);
  assert.equal(kleeOneStylesheet('ja', true), '/webfonts/klee-one-v14/klee-one.css');
  assert.equal(kleeOneStylesheet('ko', true), '/webfonts/klee-one-v14/label.css');
  for (const file of ['klee-one.css', 'label.css']) for (const [, url] of readFileSync(join(root, 'public/webfonts/klee-one-v14', file), 'utf8').matchAll(/url\(['"]?([^'")]+)/g)) { assert.match(url, /^\/webfonts\/klee-one-v14\//); assert.ok(existsSync(join(root, 'public', url)), url); }
  for (const licence of ['pretendard-1.3.9/LICENSE.txt', 'klee-one-v14/OFL.txt']) assert.match(readFileSync(join(root, 'public/webfonts', licence), 'utf8'), /SIL OPEN FONT LICENSE/i);
  assert.equal(kleeOneStylesheet('ko', false), null); // production Korean: no second typeface at all
  assert.equal(kleeOneStylesheet('en', false), null);
  // Local Pretendard files stay as the rollback path.
  assert.ok(readFileSync(join(root, 'lib/typography.ts'), 'utf8').includes('Pretendard-SemiBold.subset.woff2'));
});

test('the old address of the free workbook moves for good on every host, in the proxy itself', () => {
  assert.deepEqual(routeRequest('/samples', { enabled: ['ko', 'en'] }), { kind: 'redirect', pathname: '/free-workbook', status: 308 });
});
