// Real catalog facts (DEC-037) and the free-workbook delivery URL policy.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freeWorkbook, issues, issuesFromThisMonth, isIssueSlug } from '../lib/catalog.ts';
import { freeWorkbookUrlFrom } from '../lib/delivery/free-workbook.ts';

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
    assert.equal(issue.title, `365日の美文字習慣 — ${month}월호`);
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

test('Catalog: covers are the only workbook files in public assets', () => {
  const files = readdirSync(join(root, 'public/covers')).sort();
  assert.deepEqual(files, [...issues.map((issue) => issue.cover), freeWorkbook.cover].map((path) => path.slice('/covers/'.length)).sort());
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
