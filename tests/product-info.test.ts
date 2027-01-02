// The tool that writes registration information beside finished books (scripts/product-info.mjs). Invented books in a folder of their own.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pickOne, run } from '../scripts/product-info.mjs';
import { bookPdf, testPdf } from './support/pdf.mjs';
import { readInfo, sortFolder } from '../lib/goods/folder.ts';

const quiet = { say: () => {} }, print = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const workshop = () => { const top = mkdtempSync(join(tmpdir(), 'cn-info-')), from = join(top, 'Kitchen'), out = join(top, 'out'); for (const part of ['PDF', 'Production', 'QA']) mkdirSync(join(from, part), { recursive: true }); for (const n of [1, 2]) writeFileSync(join(from, 'PDF', `Kitchen_Korean_EN_Vol0${n}_Final.pdf`), bookPdf({ volume: n })); writeFileSync(join(from, 'PDF', 'Kitchen_Korean_EN_Vol02_Draft.pdf'), bookPdf({ volume: 2, mark: 'draft' })); writeFileSync(join(from, 'QA', 'Kitchen_Korean_EN_Vol01_Check.pdf'), testPdf('check', 2)); writeFileSync(join(from, 'PDF', 'Torn_Vol09.pdf'), '%PDF-1.4 torn'); return { top, from, out }; };

test('INFO-01: a workshop folder gives one folder for each finished volume, and is left as it was', async () => {
  const { from, out } = workshop(), all = readdirSync(from, { recursive: true }).map(String).filter((path) => /pdf$/.test(path)), before = all.map((path) => print(join(from, path)));
  const { results, left } = await run({ inputs: [from], out, pdf: true, ...quiet }); assert.equal(results.length, 2); assert.equal(left.length, 3);
  assert.deepEqual(readdirSync(out).sort(), ['.product-info.json', 'Registration_Report.html', 'Vol01', 'Vol02']); assert.deepEqual(readdirSync(join(out, 'Vol02')).sort(), ['Description_EN.txt', 'Kitchen_Korean_EN_Vol02_Final.pdf', 'product.json']);
  const text = readFileSync(join(out, 'Vol01', 'product.json'), 'utf8'), { infos: [info], problems, notes } = readInfo(text, 'product.json'); assert.deepEqual([problems, notes], [[], []], 'Studio reads every field of it');
  assert.deepEqual([info.series, info.volume, info.learning, info.explanation, info.titles.en, info.pages, info.total, info.paper], ['kitchen-korean-en', 1, 'ko', 'en', 'Kitchen Korean Workbook Vol. 01: Ordering and Serving', [4, 5, 7], 10, 'A4']); assert.doesNotMatch(text, /price|sale|publish|status|licen[cs]e/i);
  assert.deepEqual(all.map((path) => print(join(from, path))), before); assert.deepEqual(readdirSync(from, { recursive: true }).filter((path) => /pdf$/.test(String(path))).length, all.length); assert.equal(print(join(out, 'Vol01', 'Kitchen_Korean_EN_Vol01_Final.pdf')), print(join(from, 'PDF', 'Kitchen_Korean_EN_Vol01_Final.pdf')));
  // The whole folder can be given to Studio: each book with its own information, and the report is no product.
  const paths = readdirSync(out, { recursive: true }).map(String).filter((path) => /\.\w+$/.test(path)).map((path) => ({ file: path, path: `out/${path}` })), set = sortFolder(paths, new Map([['out/Vol01/product.json', [info]]])); assert.equal(set.books.length, 2); assert.equal(set.books[0].info?.volume, 1); assert.ok(set.books[0].texts.en);
});
test('INFO-02: again on the same books nothing differs; what was changed by hand is kept', async () => {
  const { from, out } = workshop(), args = { inputs: [join(from, 'PDF')], out, ...quiet }, snap = () => readdirSync(out, { recursive: true }).map(String).filter((path) => /\.\w+$/.test(path)).sort().map((path) => `${path} ${print(join(out, path))}`);
  await run(args); const first = snap(); await run(args); assert.deepEqual(snap(), first);
  const mine = join(out, 'Vol01', 'product.json'), text = readFileSync(mine, 'utf8').replace('Ordering and Serving"', 'My own words"'); writeFileSync(mine, text); writeFileSync(join(out, 'Vol02', 'Description_EN.txt'), 'Mine.');
  // One book alone in between: what is known of the others is not forgotten.
  await run({ ...args, inputs: [join(from, 'PDF', 'Kitchen_Korean_EN_Vol01_Final.pdf')] });
  for (let n = 0; n < 2; n += 1) { const { results } = await run({ ...args, defaults: { category: 'conversation', introduction: { en: '{subtitle}, {pages} pages.' } } }); assert.equal(readFileSync(mine, 'utf8'), text); assert.equal(readFileSync(join(out, 'Vol02', 'Description_EN.txt'), 'utf8'), 'Mine.'); assert.match(results[0].check.join(), /직접 고친 파일/); }
  assert.match(readFileSync(join(out, 'Vol02', 'product.json'), 'utf8'), /"category": "conversation"/); assert.equal(readFileSync(join(out, 'Vol01', 'Description_EN.txt'), 'utf8'), 'Ordering and Serving, 10 pages.\n');
});
test('INFO-04: what was decided for one volume comes before the recommendation, with its captions; a page of answers is named', async () => {
  const { from, out } = workshop(), { results } = await run({ inputs: [join(from, 'PDF')], out, ...quiet, defaults: { volumes: { 2: { previewPages: [5, 6, 9], why: { 5: 'the counter' } } } } });
  assert.deepEqual(results.map((one: { info: { previewPages: number[] } }) => one.info.previewPages), [[4, 5, 7], [5, 6, 9]]); assert.equal(results[1].offers[0].why, 'the counter'); assert.match(results[1].info.pageNotes[5].en, /^Dialogue\|/); assert.match(results[1].check.join(), /9쪽: 정답 쪽으로 보임/);
});
test('INFO-05: a volume may have its own introduction and captions; the others keep the one of the series, and the order given is kept', async () => {
  const { from, out } = workshop(), { results } = await run({ inputs: [join(from, 'PDF')], out, ...quiet, defaults: { introduction: { en: '{subtitle}, {pages} pages.' }, volumes: { 2: { previewPages: [6, 4, 5], introduction: { en: 'Only here: {subtitle}.' }, pageNotes: { 6: { en: 'At the counter|Asking for the bill.' } } } } } });
  const text = (volume: string) => readFileSync(join(out, volume, 'Description_EN.txt'), 'utf8'); assert.match(text('Vol01'), /, 10 pages\.\n$/); assert.match(text('Vol02'), /^Only here: /); assert.doesNotMatch(text('Vol02'), /\{|pages/);
  assert.deepEqual(results[1].info.previewPages, [6, 4, 5]); assert.equal(results[1].info.pageNotes[6].en, 'At the counter|Asking for the bill.');
});
test('INFO-03: never into the folder of the books; two that could be the one are left to the operator', async () => {
  const { from } = workshop(); await assert.rejects(run({ inputs: [from], out: join(from, 'new'), ...quiet }), /원본 폴더에는 쓰지 않습니다/); assert.ok(!existsSync(join(from, 'new'))); await assert.rejects(run({ inputs: [join(from, 'PDF', 'Kitchen_Korean_EN_Vol01_Final.pdf')], out: join(from, 'PDF'), ...quiet }), /원본 폴더에는/);
  const { chosen, left } = pickOne(['a/Kitchen_Vol01_Draft.pdf', 'a/Kitchen_Vol01_Print.pdf', 'a/Kitchen_Vol10.pdf', 'a/Kitchen_Vol02.pdf']); assert.deepEqual(chosen, ['a/Kitchen_Vol02.pdf', 'a/Kitchen_Vol10.pdf']); assert.equal(left.length, 2);
});
