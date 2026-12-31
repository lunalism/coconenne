// English-explained free workbook (Beautiful Korean Handwriting, owner file v1.1): delivery rules (off / local review /
// published in public Storage), page manifest and strings. Pure modules only (node --test). Browser tests
// (tests/i18n.spec.ts I15–I17) cover delivery itself.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { koreanFreeAccessFrom, koreanFreePageFile, manifestMatches } from '../lib/delivery/korean-free-access.ts';
import { koreanFreeBookmarks, koreanFreeInline, koreanFreePages, koreanFreeSection, koreanFreeTotal } from '../lib/i18n/catalog/korean-free-pages.ts';
import { koreanFreeEntry, koreanSeriesEntries } from '../lib/i18n/catalog/korean-series.ts';
import { koreanSeriesSource } from '../lib/i18n/catalog/korean-series-data.ts';
import { catalogMessages } from '../lib/i18n/messages/catalog.ts';

const root = join(import.meta.dirname, '..');
const app = '/srv/app';
const file = '/Users/owner/Documents/workbook.pdf';
const pages = '/srv/app/.coconenne/review/pages';
const current = { file: 'COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf', version: '1.1' };
const storage = 'https://example-ref.supabase.co/storage/v1/object/public';
const pdfUrl = `${storage}/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf`;
const pagesUrl = `${storage}/free-workbook-pages/korean-handwriting-en/v1.1/`;

test('free workbook catalog: v1.1 of the free workbook (owner file), the 12 monthly issues v1.0, all facts generated from the files', () => {
  const free = koreanFreeEntry.source;
  assert.deepEqual({ file: free.file, version: free.version, pages: free.pages, bytes: free.bytes, sha256: free.sha256 }, {
    file: 'COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf', version: '1.1', pages: 83, bytes: 11388887,
    sha256: '76e6b37e29d3a8b3da543faf5d89385f7270dd8992e9ad53aed3903dc70d859f',
  });
  // No reference to the replaced v1.0 free file remains in the catalog data, the delivery code or the pages.
  for (const path of ['lib/i18n/catalog/korean-series-data.ts', 'lib/delivery/korean-free-access.ts', 'lib/delivery/korean-free-workbook.ts',
    'lib/i18n/catalog/korean-free-pages.ts', 'app/api/free-workbook/korean-handwriting/route.ts', 'app/[locale]/free-workbook/korean-handwriting/page.tsx']) {
    const text = readFileSync(join(root, path), 'utf8');
    assert.doesNotMatch(text, /00_Free_v1\.0|2d38c1a940fd|11386888/, path);
  }
  // Monthly issues: their own v1.0 files, page counts as the catalog, months in order, each with its own cover and preview.
  assert.equal(koreanSeriesEntries.length, 12);
  koreanSeriesEntries.forEach((entry, index) => {
    const month = String(index + 1).padStart(2, '0');
    assert.match(entry.source.file, new RegExp(`^COCONENNE_Korean_Handwriting_${month}_[A-Z][a-z]+_v1\\.0\\.pdf$`));
    assert.equal(entry.source.version, '1.0');
    assert.equal(entry.issue!.month, index + 1);
    assert.equal(entry.pages, entry.source.pages);
    assert.equal(entry.cover, `/covers/korean-handwriting-en-${month}.jpg`);
    assert.equal(entry.preview, `/previews/korean-handwriting/en-${month}.jpg`);
    assert.ok(existsSync(join(root, 'public', entry.cover)) && existsSync(join(root, 'public', entry.preview)));
  });
  assert.equal(new Set(koreanSeriesSource.map((entry) => entry.sha256)).size, 13);
  assert.deepEqual(koreanSeriesSource.map((entry) => entry.pages), [83, 95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95]);
});

test('free workbook access: off unless both review paths are set; never on a deployment', () => {
  assert.deepEqual(koreanFreeAccessFrom({}, app, current), { state: 'off', reason: 'unset' });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file }, app, current), { state: 'off', reason: 'unset' });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages }, app, current), { state: 'preview', file, pages });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages, VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }, app, current),
    { state: 'off', reason: 'production' });
  assert.equal(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages, VERCEL_ENV: 'preview' }, app, current).state, 'off');
});

test('free workbook access: refuses relative paths, non-PDF files and anything inside public/', () => {
  const off = (f: string, p: string) => koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: f, COCONENNE_KOREAN_FREE_REVIEW_PAGES: p }, app, current);
  assert.deepEqual(off('workbook.pdf', pages), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off(file, 'pages'), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off('/Users/owner/workbook.txt', pages), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off('/srv/app/public/workbook.pdf', pages), { state: 'off', reason: 'public-folder' });
  assert.deepEqual(off(file, '/srv/app/public'), { state: 'off', reason: 'public-folder' });
  assert.deepEqual(off(file, '/srv/app/public/review/../pages'), { state: 'off', reason: 'public-folder' });
  assert.equal(off(file, '/srv/app/publicity').state, 'preview');
});

test('free workbook published: both public Storage URLs, https, naming the current version; local paths never needed', () => {
  const env = (pdf?: string, folder?: string, extra: Record<string, string> = {}) =>
    koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_URL: pdf, COCONENNE_KOREAN_FREE_PAGES_URL: folder, ...extra }, app, current);
  assert.deepEqual(env(pdfUrl, pagesUrl), { state: 'public', pdf: pdfUrl, pages: pagesUrl });
  // On Vercel production: the published state works there (it is the only one that does), without any file path.
  assert.deepEqual(env(pdfUrl, pagesUrl.slice(0, -1), { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), { state: 'public', pdf: pdfUrl, pages: pagesUrl });
  // Published wins over a local review setting.
  assert.equal(env(pdfUrl, pagesUrl, { COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages }).state, 'public');
  // Both or nothing; https only (http only on loopback); no credentials, query or fragment.
  assert.deepEqual(env(pdfUrl), { state: 'off', reason: 'invalid-url' });
  assert.deepEqual(env(undefined, pagesUrl), { state: 'off', reason: 'invalid-url' });
  for (const bad of [pdfUrl.replace('https:', 'http:'), `${pdfUrl}?x=1`, `${pdfUrl}#top`, pdfUrl.replace('https://', 'https://user:pw@'), 'javascript:alert(1)', 'not a url']) {
    assert.deepEqual(env(bad, pagesUrl), { state: 'off', reason: 'invalid-url' }, bad);
  }
  assert.equal(env('http://127.0.0.1:54329/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf',
    'http://127.0.0.1:54329/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v1.1/').state, 'public');
  // A file or folder of another version is refused (no stale v1.0 delivery with v1.1 facts).
  assert.deepEqual(env(pdfUrl.replace(/v1\.1\.pdf$/, 'v1.0.pdf'), pagesUrl), { state: 'off', reason: 'stale-version' });
  assert.deepEqual(env(pdfUrl, pagesUrl.replace('/v1.1/', '/v1.0/')), { state: 'off', reason: 'stale-version' });
  assert.deepEqual(env(pdfUrl, `${storage}/free-workbook-pages/korean-handwriting-en/`), { state: 'off', reason: 'stale-version' });
});

test('free workbook review images: accepted only with a manifest rendered from exactly the catalog file', () => {
  const free = koreanFreeEntry.source;
  const facts = { file: free.file, version: free.version, pages: free.pages, bytes: free.bytes, sha256: free.sha256 };
  const images = Array.from({ length: 166 }, (_, i) => ({ name: `x${i}` }));
  assert.equal(manifestMatches({ source: { ...facts }, images }, facts), true);
  assert.equal(manifestMatches({ source: { ...facts, sha256: '2d38c1a940fd6225eb6239d9a087f6f1dd8afdf3b5d4f64310f6b8498e45d011' }, images }, facts), false);
  assert.equal(manifestMatches({ source: { ...facts, file: 'COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf' }, images }, facts), false);
  assert.equal(manifestMatches({ source: { ...facts }, images: images.slice(1) }, facts), false);
  for (const bad of [null, 'x', {}, { source: facts }]) assert.equal(manifestMatches(bad, facts), false);
});

test('free workbook pages: only p01–p83 and t01–t83 exist; nothing else is a page name', () => {
  assert.equal(koreanFreePageFile('p01.jpg', 83), 'p01.jpg');
  assert.equal(koreanFreePageFile('t83.jpg', 83), 't83.jpg');
  for (const name of ['p00.jpg', 'p84.jpg', 'p1.jpg', 'p001.jpg', '../p01.jpg', 'p01.jpg/..', 'x01.jpg', 'p01.png', 'p01.jpg?x', '..%2Fp01.jpg', '', 'manifest.json']) {
    assert.equal(koreanFreePageFile(name, 83), null, name);
  }
});

test('free workbook manifest: all 83 pages from the given base (review route or public Storage), titled by the PDF bookmarks', () => {
  assert.equal(koreanFreeTotal, koreanFreeEntry.pages);
  assert.equal(koreanFreeBookmarks.length, 20);
  assert.equal(koreanFreeSection(1), null);
  assert.equal(koreanFreeSection(2), 'How to use this workbook');
  assert.equal(koreanFreeSection(13), 'Basic consonants');
  assert.equal(koreanFreeSection(83), 'Progress');
  for (const base of ['/api/free-workbook/korean-handwriting/pages/', pagesUrl]) {
    const items = koreanFreePages(catalogMessages.en.koreanSeries, 'Beautiful Korean Handwriting', base);
    assert.equal(items.length, 83);
    items.forEach((item, index) => {
      const page = String(index + 1).padStart(2, '0');
      assert.equal(item.page, index + 1);
      assert.equal(item.total, 83);
      assert.equal(item.src, `${base}p${page}.jpg`);
      assert.equal(item.thumb, `${base}t${page}.jpg`);
      assert.equal(item.unoptimized, true); // the image optimizer would keep copies after access is turned off
      assert.ok(item.alt.includes(`Page ${index + 1} of 83`));
      assert.doesNotMatch(item.title + item.caption + item.alt, /[가-힣{}]/);
    });
    assert.equal(items[0].title, 'Cover');
    assert.deepEqual(koreanFreeInline.map((index) => items[index].page), [2, 7, 28, 48, 83]);
  }
});

test('free workbook: no source PDF, review folder or page image is inside public/ or tracked by Git; routes are gated', () => {
  const ignore = readFileSync(join(root, '.gitignore'), 'utf8');
  assert.match(ignore, /^\.coconenne\/$/m);
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
  const publicFiles = walk(join(root, 'public'));
  assert.ok(!publicFiles.some((path) => /\.pdf$/i.test(path)), 'no PDF in public/');
  assert.ok(!publicFiles.some((path) => /korean-handwriting.*\/[pt]\d{2}\.jpg$/.test(path)), 'no viewer page image in public/');
  const route = readFileSync(join(root, 'app/api/free-workbook/korean-handwriting/route.ts'), 'utf8');
  assert.match(route, /koreanFreeReview\(\)/);
  assert.match(route, /'Cache-Control': 'private, no-store'/);
  const pagesRoute = readFileSync(join(root, 'app/api/free-workbook/korean-handwriting/pages/[file]/route.ts'), 'utf8');
  assert.match(pagesRoute, /koreanFreePage\(/);
  assert.match(pagesRoute, /koreanFreeReview\(\)/);
});
