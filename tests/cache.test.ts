// Which visits are answered from stored pages (lib/cache/routes.ts), and what no stored page may hold.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { diaryFilterPath, diaryFilterQuery, pageCacheOn, storedMissing, storedPage } from '../lib/cache/routes.ts';
import { localePath, stripLocale, visitorPath } from '../lib/i18n/config.ts';

const on = { COCONENNE_PAGE_CACHE: 'on', COCONENNE_SALES_MODE: 'external' };
const page = (locale: 'ko' | 'en' | 'ja', path: string, query = '') => storedPage(locale, path, new URLSearchParams(query));
const root = join(import.meta.dirname, '..');

test('CACHE-01: stored pages need the setting and a site on which only the operator signs in', () => {
  assert.equal(pageCacheOn({}), false);
  assert.equal(pageCacheOn({ ...on, COCONENNE_SALES_MODE: 'commerce' }), false);
  assert.equal(pageCacheOn(on), true);
  assert.equal(pageCacheOn({ ...on, COCONENNE_PAGE_CACHE: 'yes' }), false);
});

test('CACHE-02: public pages are stored per language; anything of a person or of Studio never is', () => {
  assert.equal(page('ko', '/'), '/site-cache/ko');
  assert.equal(page('en', '/projects/on-the-frame'), '/site-cache/en/projects/on-the-frame');
  assert.equal(page('ko', '/products/diary-1'), '/site-cache/ko/products/diary-1');
  for (const path of ['/studio', '/studio/login', '/studio/products', '/login', '/auth/callback', '/library', '/orders/1', '/api/media/1', '/account', '/checkout/x', '/site-cache/ko', '/books/../studio', '/books/A', '/demo/studio'])
    assert.equal(page('ko', path), null, path);
});

test('CACHE-03: tracking parameters do not make a page of their own; an unknown one is answered per request', () => {
  assert.equal(page('ko', '/books', 'utm_source=x&fbclid=1&_rsc=abc'), '/site-cache/ko/books');
  for (const query of ['live=1', 'version=2', 'error=x', 'preview=1']) assert.equal(page('ko', '/terms', query), null, query);
});

test('CACHE-04: a diary filter is one stored view whatever the order of its parts, and only our own links count', () => {
  const one = page('ko', '/diaries', 'colour=sage&duration=12'), two = page('ko', '/diaries', 'duration=12&colour=sage');
  assert.equal(one, two);
  assert.equal(one, '/site-cache/ko/diaries/duration-12/colour-sage');
  assert.deepEqual(diaryFilterQuery(['duration-12', 'colour-dusty_blue']), { duration: '12', colour: 'dusty_blue' });
  assert.equal(diaryFilterPath(new URLSearchParams('colour=../x')), null);
  assert.equal(diaryFilterPath(new URLSearchParams('duration=12&duration=24')), null);
});

test('CACHE-PATH: the address a stored page is made under leads back to the visitor\'s, in every language', () => {
  for (const locale of ['ko', 'en', 'ja'] as const) {
    for (const path of ['/', '/projects', '/projects/on-the-frame', '/about', '/apps/mellow', '/apps/mellow/privacy', '/fonts/fumiune', '/books', '/books/bimoji-monthly-03', '/products/diary-1', '/diaries', '/free-workbook/korean-handwriting', '/terms', '/faq']) {
      assert.equal(visitorPath(page(locale, path)!), path, `${locale} ${path}`);
      assert.equal(visitorPath(localePath(locale, path)), path);
    }
    assert.equal(visitorPath(page(locale, '/diaries', 'duration=12&colour=sage')!), '/diaries');
    assert.equal(visitorPath(storedMissing(locale)), '/');
  }
  for (const path of ['/site-cached/ko', '/site-cache/xx/books']) assert.equal(visitorPath(path), path);
  assert.equal(page('ko', stripLocale('/site-cache/ko')), null, 'the inner address stays closed');
  // usePathname() may be the inner address on the server: what is rendered from it goes through components/visitor-path.ts. These use it in effects only.
  const effects = ['nav-section.tsx', 'navigation-progress.tsx', 'visitor-path.ts', 'visitor-tracker.tsx'];
  const users = ['app', 'components', 'lib'].flatMap((folder) => readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && /import \{[^}]*\busePathname\b/.test(readFileSync(join(root, folder, name), 'utf8'))));
  assert.deepEqual(users.sort(), effects);
});

test('CACHE-05: nothing in the stored tree reads a cookie, a header or a session', () => {
  const base = join(root, 'app/site-cache');
  const files = readdirSync(base, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name));
  assert.ok(files.length > 10);
  for (const name of files) {
    const text = readFileSync(join(base, name), 'utf8');
    assert.doesNotMatch(text, /next\/headers|auth\/session|createSupabaseServerClient|service/, name);
    if (/page\.tsx$/.test(name) && name !== '[edition]/missing/page.tsx') assert.match(text, /openEdition\(\)/, name);
  }
});

test('CACHE-ACTION: no server action reaches code that asks which page it is on (Next.js ends such an action, caught or not)', () => {
  const files = readdirSync(join(root, 'app'), { recursive: true, encoding: 'utf8' }).map((name) => join('app', name)).filter((name) => name.endsWith('actions.ts'));
  assert.ok(files.length > 5);
  const pageOnly = /\b(saleState|offersMark|currentLocale|currentMessages|currentAvailability|openEdition|isStoredRender|perRequest|publicRead|hiddenProducts|productTexts|homeCopy|contentMark)\s*\(/;
  for (const name of files) assert.doesNotMatch(readFileSync(join(root, name), 'utf8').replace(/^import.*$/gm, ''), pageOnly, name);
});

test('CACHE-AGE: stored pages are kept for a day (a visitor waits when one is too old), and planned changes do not depend on that age', () => {
  const base = join(root, 'app/site-cache');
  for (const name of readdirSync(base, { recursive: true, encoding: 'utf8' }).filter((item) => item.endsWith('page.tsx'))) assert.match(readFileSync(join(base, name), 'utf8'), /export const revalidate = 86400;/, name);
  // The shortest read inside a page decides for the whole page. The sitemap is made per request and may be shorter.
  for (const name of readdirSync(join(root, 'lib'), { recursive: true, encoding: 'utf8' }).filter((item) => item.endsWith('.ts') && item !== 'seo/catalog.ts')) assert.doesNotMatch(readFileSync(join(root, 'lib', name), 'utf8'), /next: \{ revalidate: \d/, name);
  const due = readFileSync(join(root, 'app/api/content/due/route.ts'), 'utf8');
  assert.match(due, /unstable_cache\(.*\['due', last\]\)/);
  assert.doesNotMatch(due, /revalidate: \d/);
});

test('CACHE-JA: Japanese pages are stored apart from the other languages, and every fixed page has its stored twin', () => {
  const none = new URLSearchParams();
  for (const path of ['/', '/books', '/diaries', '/free-workbook/korean-handwriting-ja', '/books/korean-handwriting-ja-01', '/products/diary-000001']) {
    const stored = (['ko', 'en', 'ja'] as const).map((locale) => storedPage(locale, path, none));
    assert.equal(new Set(stored).size, 3, path);
    assert.ok(stored.every((item, index) => item?.startsWith(`/site-cache/${['ko', 'en', 'ja'][index]}`)), path);
  }
  const root = new URL('../app/', import.meta.url);
  const pages = readdirSync(new URL('[locale]/free-workbook/', root), { withFileTypes: true }).filter((item) => item.isDirectory()).map((item) => item.name);
  for (const name of pages) { assert.ok(existsSync(new URL(`site-cache/[edition]/free-workbook/${name}/page.tsx`, root)), name); assert.ok(storedPage('ja', `/free-workbook/${name}`, none), name); }
});
