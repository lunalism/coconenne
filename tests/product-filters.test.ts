// DEC-072: Studio → 상품 filters, canonical URLs and selection scope (pure module).
import assert from 'node:assert/strict';
import test from 'node:test';
import { activeKeys, canonicalQuery, emptyFilter, isEditSlug, listUrl, matches, parseFilter, selectionScope } from '../lib/admin/product-filters.ts';

const categories = [{ code: 'handwriting', kind: 'workbook' as const }, { code: 'diary', kind: 'diary' as const }, { code: 'font', kind: 'font' as const }];
const diary = { category: 'diary', duration_months: 12, dated: true, year_from: 2027, year_to: 2027, colour: 'sage', series: 'coconenne-diary', issue_month: null, target_language: null, explanation_language: null };
const workbook = { category: 'handwriting', duration_months: null, dated: null, year_from: null, year_to: null, colour: null, series: null, issue_month: 3, target_language: 'ja', explanation_language: 'ko' };
const unset = { ...workbook, issue_month: null, target_language: null, explanation_language: null };
const draft = { status: 'draft', price_krw: null, ready: false };
const live = { status: 'published', price_krw: 1500, ready: true };

test('FILTER-01: parse keeps only valid values; kind-specific keys only for that kind (or with no category); nothing is guessed', () => {
  const f = parseFilter({ category: 'handwriting', status: 'archived', price: 'none', ready: 'maybe', duration: '12', target: 'ja', explain: 'none', month: '03', colour: 'sage' }, categories);
  assert.deepEqual(activeKeys(f), ['category', 'status', 'price', 'target', 'explain', 'month']);
  assert.equal(f.month, '3');
  // Unknown category, bad status, bad language code, out-of-range month, over-long colour: dropped.
  assert.deepEqual(activeKeys(parseFilter({ category: 'books', status: 'deleted', target: 'japanese', month: '13', colour: 'x'.repeat(41) }, categories)), []);
  // No category: a diary key stays (it means "diaries with this duration").
  assert.deepEqual(activeKeys(parseFilter({ duration: '6' }, categories)), ['duration']);
  // A repeated key uses its first value.
  assert.equal(parseFilter(new URLSearchParams('status=draft&status=published'), categories).status, 'draft');
});

test('FILTER-02: matching uses structured fields; 미설정 is explicit; products without details match common filters only', () => {
  const f = (query: Record<string, string>) => parseFilter(query, categories);
  assert.equal(matches(draft, workbook, f({ category: 'handwriting', target: 'ja', explain: 'ko', month: '3' })), true);
  assert.equal(matches(draft, workbook, f({ target: 'none' })), false);
  assert.equal(matches(draft, unset, f({ category: 'handwriting', target: 'none', explain: 'none', month: 'none' })), true);
  assert.equal(matches(draft, diary, f({ category: 'diary', duration: '12', format: 'dated', year: '2027', colour: 'SAGE', series: 'coconenne-diary' })), true);
  assert.equal(matches(draft, diary, f({ series: 'none' })), false);
  assert.equal(matches(draft, { ...diary, series: null }, f({ series: 'none' })), true);
  assert.equal(matches(live, undefined, f({ status: 'published', price: 'set', ready: 'ready' })), true);
  assert.equal(matches(live, undefined, f({ category: 'diary' })), false);
  assert.equal(matches(draft, diary, f({ price: 'none', ready: 'blocked' })), true);
  // A title never decides anything: the filter has no text field at all.
  assert.ok(!('q' in emptyFilter) && !('title' in emptyFilter));
  // Faceting: the skipped key is ignored.
  assert.equal(matches(draft, diary, f({ category: 'diary', colour: 'rose' }), 'colour'), true);
});

test('FILTER-03: one canonical URL per list state; edit route; reserved pages are never slugs; selection scope ignores page, period and drawer', () => {
  const f = parseFilter({ colour: 'sage', category: 'diary', status: 'draft' }, categories);
  assert.equal(canonicalQuery(f, { range: { range: '30d' }, page: 1, tab: 'basic' }).toString(), 'category=diary&status=draft&colour=sage');
  assert.equal(canonicalQuery(f, { range: { range: '7d' }, page: 3, tab: 'pdf' }).toString(), 'category=diary&status=draft&colour=sage&range=7d&page=3&tab=pdf');
  assert.equal(canonicalQuery(f, { range: { from: '2026-12-01', to: '2026-12-11' } }).toString(), 'category=diary&status=draft&colour=sage&from=2026-12-01&to=2026-12-11');
  assert.equal(listUrl(canonicalQuery(f), 'diary-000001'), '/studio/products/diary-000001?category=diary&status=draft&colour=sage');
  assert.equal(listUrl(new URLSearchParams()), '/studio/products');
  assert.equal(listUrl(new URLSearchParams(), 'bulk'), '/studio/products');
  for (const bad of ['new', 'bulk', 'series', '../x', 'A', '', 'x'.repeat(64), '//evil.example']) assert.equal(isEditSlug(bad), false, bad);
  // Korean colour labels and other values are percent-encoded by URLSearchParams.
  assert.equal(canonicalQuery(parseFilter({ colour: '세이지 그린' }, categories)).toString(), 'colour=%EC%84%B8%EC%9D%B4%EC%A7%80+%EA%B7%B8%EB%A6%B0');
  assert.equal(selectionScope(f), 'category=diary&status=draft&colour=sage');
  assert.equal(selectionScope(emptyFilter), 'all');
  assert.notEqual(selectionScope(f), selectionScope(parseFilter({ category: 'diary', status: 'draft' }, categories)));
});

test('FILTER-04: status and language labels use the right particle (공개로, 준비 중으로, 보관으로, 일본어로)', async () => {
  const { ro } = await import('../lib/korean.ts');
  assert.deepEqual(['공개', '준비 중', '보관', '일본어', '한국어', '서울', 'PDF'].map(ro), ['공개로', '준비 중으로', '보관으로', '일본어로', '한국어로', '서울로', 'PDF로']);
});
