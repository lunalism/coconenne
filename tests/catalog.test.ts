// Real catalog facts (DEC-037) and the free-workbook delivery URL policy.
import { koreanJaEntries, koreanJaFreeEntry } from '../lib/i18n/catalog/korean-series.ts';
import { staticCatalogue } from '../lib/commerce/static-catalogue.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freeWorkbook, issues, issuesFromThisMonth, isIssueSlug } from '../lib/catalog.ts';
import { freeWorkbookUrlFrom } from '../lib/delivery/free-workbook.ts';
import { allPreviewSources, freePreviews, issuePreviews } from '../lib/previews.ts';
import { diaryCovers } from '../lib/commerce/diary.ts';
import { koreanFreeWorkbook, koreanIssues } from '../lib/i18n/editions.ts';
import { iconPublicPaths } from '../lib/brand/mark.ts';

const root = join(import.meta.dirname, '..');

// Per-issue values from the re-audit report table (Bimoji_Full_Reaudit_Report.md).
const report = [
  [1, 95, 155, 93, 31], [2, 86, 140, 84, 28], [3, 95, 155, 93, 31], [4, 92, 150, 90, 30],
  [5, 95, 155, 93, 31], [6, 92, 150, 90, 30], [7, 95, 155, 93, 31], [8, 95, 155, 93, 31],
  [9, 92, 150, 90, 30], [10, 95, 155, 93, 31], [11, 92, 150, 90, 30], [12, 95, 155, 93, 31],
];

test('Catalog: 12 monthly issues match the verified page counts and the re-audit report', () => {
  assert.equal(issues.length, 12);
  for (const [month, pages, words, expressions, sentences] of report) {
    const issue = issues[month - 1];
    assert.equal(issue.month, month);
    assert.equal(issue.title, `365일 일본어 바른 글씨 습관 — ${month}월호`);
    assert.deepEqual([issue.pages, issue.words, issue.expressions, issue.sentences], [pages, words, expressions, sentences]);
    // Cover + study guide + three practice pages per day.
    assert.equal(issue.pages, issue.practicePages + 2);
    assert.equal(issue.grammar, month >= 2);
    assert.ok(!('price' in issue), 'no price may be defined in code');
  }
  assert.equal(new Set(issues.map((issue) => issue.slug)).size, 12);
  assert.equal(isIssueSlug('bimoji-monthly-01'), true);
  assert.equal(isIssueSlug('spring'), false);
});

test('Catalog: free workbook keeps its identifiers under the Korean display title', () => {
  assert.equal(freeWorkbook.title, '하루 한 장, 일본어 손글씨 교정');
  assert.equal(freeWorkbook.printedTitle, '大人の美文字練習帳');
  assert.equal(freeWorkbook.file.name, 'Bimoji_Vol01_83p_Free_Optimized.pdf');
  assert.equal(freeWorkbook.cover, '/covers/bimoji-free-workbook.jpg');
});

test('Previews: 4–6 free pages and 3–4 pages per issue, each a whole page that exists in public/previews', () => {
  assert.ok(freePreviews.length >= 4 && freePreviews.length <= 6);
  for (const issue of issues) {
    const previews = issuePreviews(issue);
    assert.ok(previews.length >= 3 && previews.length <= 4, issue.slug);
    for (const preview of previews) {
      assert.equal(preview.total, issue.pages);
      assert.ok(preview.page >= 2 && preview.page <= issue.pages);
      assert.match(preview.src, new RegExp(`^/previews/${issue.slug}-p\\d{2}\\.jpg$`));
    }
  }
  for (const preview of [...freePreviews, ...issues.flatMap(issuePreviews)]) {
    assert.ok(preview.caption.length > 20 && preview.alt.length > 10 && preview.title.length > 0, preview.src);
    assert.ok(!/저장소|supabase|storage/i.test(preview.caption + preview.alt));
  }
  assert.ok(freePreviews.every((preview) => preview.total === 83 && preview.page > 1), 'previews never repeat the cover');
  // Workbook pages only; diary pages live in public/previews/diary (tests/diary-previews.test.ts).
  const files = readdirSync(join(root, 'public/previews'), { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
  assert.deepEqual(files, allPreviewSources.map((src) => src.slice('/previews/'.length)).sort());
  assert.equal(new Set(files).size, files.length);
  for (const file of files) {
    const bytes = readFileSync(join(root, 'public/previews', file));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff', `${file} is a JPEG`);
    // SOF0/SOF2 frame size: the whole A4 page at 150 dpi.
    const sof = bytes.indexOf(Buffer.from([0xff, 0xc2])) >= 0 ? bytes.indexOf(Buffer.from([0xff, 0xc2])) : bytes.indexOf(Buffer.from([0xff, 0xc0]));
    assert.deepEqual([bytes.readUInt16BE(sof + 7), bytes.readUInt16BE(sof + 5)], [1241, 1754], file);
    assert.ok(bytes.length < 400_000, `${file} is a page image, not a PDF`);
  }
});

test('Catalog: covers and interior previews are the only product files in public assets', () => {
  // Besides covers and previews: the IndexNow key (public by design, scripts/indexnow.mjs), the brand icon files and the social cards (DEC-087; tests/seo.test.ts checks them), and the web fonts (tests/i18n.test.ts).
  // shop-pictures: the made sizes of these same pictures; not in the repository, so it may be absent. Images named after their content, each in the list.
  if (existsSync(join(root, 'public/shop-pictures'))) for (const name of readdirSync(join(root, 'public/shop-pictures'))) assert.match(name, /^[0-9a-f]{16}-\d+\.(avif|webp)$/, name);
  assert.deepEqual(readdirSync(join(root, 'public')).filter((name) => name !== 'shop-pictures').sort(), [...iconPublicPaths.map((path) => path.slice(1)), 'd102bebfa777d46adbc715fa5a55cefe.txt', 'covers', 'og', 'portfolio', 'previews', 'vendor', 'webfonts'].sort());
  assert.deepEqual(readdirSync(join(root, 'public/vendor')), ['pdfjs-6.5.438'], 'PDF.js, for Studio alone');
  const files = readdirSync(join(root, 'public/covers')).sort();
  // Diary covers (DEC-067): page 1 of five local diary files, as images only. Korean Handwriting covers (i18n
  // Phase 1): the owner's v1.0 English-edition cover images, resized; their PDFs are not in the repository.
  assert.deepEqual(files, [...issues.map((issue) => issue.cover), freeWorkbook.cover, ...diaryCovers.map((cover) => cover.src), ...staticCatalogue.map((item) => item.cover_path!), // the public catalogue's own covers (migration 24)
   
    ...koreanIssues.map((issue) => issue.cover), koreanFreeWorkbook.cover,
    // The Japanese edition has its own cover in January and in the free workbook; its other months show the owner's English cover.
    ...new Set(koreanJaEntries.map((entry) => entry.cover).filter((path) => path.includes('-ja-'))), koreanJaFreeEntry.cover].map((path) => path.slice('/covers/'.length)).sort());
  for (const file of files) {
    const bytes = readFileSync(join(root, 'public/covers', file));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff', `${file} is a JPEG`);
    assert.ok(bytes.length < 1_000_000, `${file} is an image, not a PDF`);
  }
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
  assert.deepEqual(walk(join(root, 'public')).filter((path) => /\.pdf$/i.test(path)), []);
  assert.equal(existsSync(join(root, 'public/covers', freeWorkbook.file.name)), false);
});

test('Catalog: home shows this month and the next two in Asia/Seoul', () => {
  // 2026-12-31 20:00 UTC is already January 1 in Seoul.
  assert.deepEqual(issuesFromThisMonth(new Date('2026-12-31T20:00:00Z')).map((issue) => issue.month), [1, 2, 3]);
  assert.deepEqual(issuesFromThisMonth(new Date('2026-12-11T03:00:00Z')).map((issue) => issue.month), [12, 1, 2]);
});

test('Free workbook: only an https (or loopback) URL without credentials enables the direct download', () => {
  assert.equal(freeWorkbookUrlFrom({}), null);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: '  ' }), null);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: 'not a url' }), null);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: 'http://example.com/a.pdf' }), null);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: 'https://user:pw@example.com/a.pdf' }), null);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: 'javascript:alert(1)' }), null);
  const url = 'https://ref.supabase.co/storage/v1/object/public/free-workbooks/bimoji-vol01-free-v1.pdf';
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: url }), url);
  assert.equal(freeWorkbookUrlFrom({ COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free.pdf' }), 'http://127.0.0.1:54329/free.pdf');
  assert.ok(freeWorkbook.file.bytes < 45_000_000 && freeWorkbook.file.bytes < freeWorkbook.source.bytes);
});

test('Typography: Pretendard files are the official unmodified 1.3.9 subsets and keep their OFL notice', () => {
  const dir = join(root, 'assets/fonts/pretendard');
  const sha = (name: string) => createHash('sha256').update(readFileSync(join(dir, name))).digest('hex');
  // SHA-256 of the files inside Pretendard-1.3.9.zip (web/static/woff2-subset/) from the official GitHub release.
  assert.deepEqual(Object.fromEntries(readdirSync(dir).filter((name) => name.endsWith('.woff2')).sort().map((name) => [name, sha(name)])), {
    'Pretendard-Medium.subset.woff2': '6f4e897a59138903ae64e814df059790cf0e0ff73b8595810145aee23204469f',
    'Pretendard-Regular.subset.woff2': '01dd73155fdfab7ce9b25224523e85a96927e21aef97f21957d41f1bfa7e3878',
    'Pretendard-SemiBold.subset.woff2': '4247dc5e260b92640c2cbd0e75091154647b71e1d5884116655e2903468c54cc',
  });
  const license = readFileSync(join(dir, 'LICENSE.txt'), 'utf8');
  assert.match(license, /Reserved Font Name Pretendard/);
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
  // Font stacks live in one place; components must not hard-code system font families.
  const css = ['app/site.module.css', 'app/portfolio.module.css', 'components/theme.ts'].map((file) => readFileSync(join(root, file), 'utf8')).join('\n');
  assert.doesNotMatch(css, /-apple-system|BlinkMacSystemFont|system-ui|Noto Sans KR/);
});
