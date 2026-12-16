// English-explained free workbook (Beautiful Korean Handwriting v1.0): review-only delivery rules, page manifest and
// strings. Pure modules only (node --test). The browser test (tests/i18n.spec.ts I15) covers delivery itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { koreanFreeAccessFrom, koreanFreePageCount, koreanFreePageFile } from '../lib/delivery/korean-free-access.ts';
import { koreanFreeBookmarks, koreanFreeDownloadUrl, koreanFreeInline, koreanFreePages, koreanFreeSection, koreanFreeTotal } from '../lib/i18n/catalog/korean-free-pages.ts';
import { koreanFreeEntry } from '../lib/i18n/catalog/korean-series.ts';
import { catalogMessages } from '../lib/i18n/messages/catalog.ts';

const root = join(import.meta.dirname, '..');
const app = '/srv/app';
const file = '/Users/owner/Documents/workbook.pdf';
const pages = '/srv/app/.coconenne/review/pages';

test('free workbook access: off unless both review paths are set; never on Vercel production', () => {
  assert.deepEqual(koreanFreeAccessFrom({}, app), { state: 'off', reason: 'unset' });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file }, app), { state: 'off', reason: 'unset' });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages }, app), { state: 'preview', file, pages });
  assert.deepEqual(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages, VERCEL_ENV: 'production' }, app),
    { state: 'off', reason: 'production' });
  // A Vercel preview deployment may review it (no public state exists yet).
  assert.equal(koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: file, COCONENNE_KOREAN_FREE_REVIEW_PAGES: pages, VERCEL_ENV: 'preview' }, app).state, 'preview');
});

test('free workbook access: refuses relative paths, non-PDF files and anything inside public/', () => {
  const off = (f: string, p: string) => koreanFreeAccessFrom({ COCONENNE_KOREAN_FREE_REVIEW_FILE: f, COCONENNE_KOREAN_FREE_REVIEW_PAGES: p }, app);
  assert.deepEqual(off('workbook.pdf', pages), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off(file, 'pages'), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off('/Users/owner/workbook.txt', pages), { state: 'off', reason: 'invalid-path' });
  assert.deepEqual(off('/srv/app/public/workbook.pdf', pages), { state: 'off', reason: 'public-folder' });
  assert.deepEqual(off(file, '/srv/app/public'), { state: 'off', reason: 'public-folder' });
  assert.deepEqual(off(file, '/srv/app/public/review/../pages'), { state: 'off', reason: 'public-folder' });
  assert.equal(off(file, '/srv/app/publicity').state, 'preview');
});

test('free workbook pages: only p01–p83 and t01–t83 exist; nothing else is a page name', () => {
  assert.equal(koreanFreePageCount, 83);
  assert.equal(koreanFreePageFile('p01.jpg'), 'p01.jpg');
  assert.equal(koreanFreePageFile('t83.jpg'), 't83.jpg');
  for (const name of ['p00.jpg', 'p84.jpg', 'p1.jpg', 'p001.jpg', '../p01.jpg', 'p01.jpg/..', 'x01.jpg', 'p01.png', 'p01.jpg?x', '..%2Fp01.jpg', '']) {
    assert.equal(koreanFreePageFile(name), null, name);
  }
});

test('free workbook manifest: all 83 pages through the gated route, titled by the PDF bookmarks', () => {
  assert.equal(koreanFreeTotal, koreanFreeEntry.pages);
  assert.equal(koreanFreeBookmarks.length, 20);
  assert.equal(koreanFreeSection(1), null);
  assert.equal(koreanFreeSection(2), 'How to use this workbook');
  assert.equal(koreanFreeSection(13), 'Basic consonants');
  assert.equal(koreanFreeSection(83), 'Progress');
  const items = koreanFreePages(catalogMessages.en.koreanSeries, 'Beautiful Korean Handwriting');
  assert.equal(items.length, 83);
  items.forEach((item, index) => {
    const page = String(index + 1).padStart(2, '0');
    assert.equal(item.page, index + 1);
    assert.equal(item.total, 83);
    assert.equal(item.src, `/api/free-workbook/korean-handwriting/pages/p${page}.jpg`);
    assert.equal(item.thumb, `/api/free-workbook/korean-handwriting/pages/t${page}.jpg`);
    assert.equal(item.unoptimized, true); // the image optimizer would keep copies after access is turned off
    assert.ok(item.alt.includes(`Page ${index + 1} of 83`));
    assert.doesNotMatch(item.title + item.caption + item.alt, /[가-힣{}]/);
  });
  assert.equal(items[0].title, 'Cover');
  assert.deepEqual(koreanFreeInline.map((index) => items[index].page), [2, 7, 28, 48, 83]);
  assert.equal(koreanFreeDownloadUrl, '/api/free-workbook/korean-handwriting');
});

test('free workbook: no source PDF, review folder or page image is inside public/ or tracked by Git', () => {
  const ignore = readFileSync(join(root, '.gitignore'), 'utf8');
  assert.match(ignore, /^\.coconenne\/$/m);
  const route = readFileSync(join(root, 'app/api/free-workbook/korean-handwriting/route.ts'), 'utf8');
  assert.match(route, /koreanFreeAvailable\(\)/);
  assert.match(route, /'Cache-Control': 'private, no-store'/);
  const pagesRoute = readFileSync(join(root, 'app/api/free-workbook/korean-handwriting/pages/[file]/route.ts'), 'utf8');
  assert.match(pagesRoute, /koreanFreePageFile\(/);
  assert.match(pagesRoute, /koreanFreeAvailable\(\)/);
});
