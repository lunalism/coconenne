// Diary catalog (DEC-067): file-name suggestions for the owner's diary series, customer wording and filters.
// File names below follow the real inventory (docs/VALIDATION.md “Diary PDFs”); no file is read here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySuggestion, duplicateSuggestions, parseFilename } from '../lib/admin/filename.ts';
import { emptyDetails } from '../lib/admin/products.ts';
import { colourLabel, diaryFormat, diaryLineup, diarySummary, seriesNote } from '../lib/commerce/diary.ts';
import { diaryFilterOptions, matchesDiary, parseDiaryFilter, saleItems } from '../lib/commerce/readiness.ts';

const categories = [{ code: 'handwriting', kind: 'workbook' }, { code: 'diary', kind: 'diary' }, { code: 'font', kind: 'font' }] as const;
const parse = (name: string) => parseFilename(name, categories);
const colours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'];

/** The 55 names of the inventory: 6 months undated; 1–5 years dated (from 2027) and undated; five colours each. */
function inventory() {
  const names: { file: string; expect: Record<string, string> }[] = [];
  for (const colour of colours) {
    names.push({ file: `coconenne_6month_undated_photo_${colour}.pdf`, expect: { category: 'diary', duration: '6', dated: 'undated', colour } });
    for (let years = 1; years <= 5; years += 1) {
      const range = years === 1 ? '2027' : `2027_${2026 + years}`;
      names.push({ file: `coconenne_${years}year_undated_photo_${colour}.pdf`, expect: { category: 'diary', duration: String(years * 12), dated: 'undated', colour } });
      names.push({ file: `coconenne_${years}year_dated_${range}_photo_${colour}.pdf`,
        expect: { category: 'diary', duration: String(years * 12), dated: 'dated', yearFrom: '2027', ...(years > 1 ? { yearTo: String(2026 + years) } : {}), colour } });
    }
  }
  return names;
}

test('DIARY-01: all 55 real diary names are fully suggested without warnings', () => {
  const list = inventory();
  assert.equal(list.length, 55);
  for (const { file, expect } of list) {
    const result = parse(file);
    assert.deepEqual(result.values, expect, file);
    assert.deepEqual(result.warnings, [], file);
    assert.equal(result.notes[0], 'coconenne 다이어리 파일 이름 형식으로 읽음');
  }
  // Folders in the path are ignored; every edition is distinct, so none is flagged as a duplicate.
  assert.deepEqual(parse('다이어리/1년/coconenne_1year_2027_dated_5colors/coconenne_1year_dated_2027_photo_sage.pdf').values.yearFrom, '2027');
  assert.ok(duplicateSuggestions(list.map((item) => parse(item.file))).every((flag) => !flag));
});

test('DIARY-01: aqua_2027 is a colour, never a year or a dated edition', () => {
  for (const file of ['coconenne_1year_undated_photo_aqua_2027.pdf', 'coconenne_6month_undated_photo_aqua_2027.pdf']) {
    const result = parse(file);
    assert.equal(result.values.dated, 'undated');
    assert.ok(!('yearFrom' in result.values) && !('yearTo' in result.values), file);
    assert.ok(result.notes.includes('색상 이름 ‘aqua_2027’의 숫자는 연도로 쓰지 않음'));
  }
  // The dated aqua 2-year edition takes its years from “dated_2027_2028”, not from the colour.
  assert.deepEqual(parse('coconenne_2year_dated_2027_2028_photo_aqua_2027.pdf').values,
    { category: 'diary', duration: '24', dated: 'dated', yearFrom: '2027', yearTo: '2028', colour: 'aqua_2027' });
  // General rules (other names): the compound colour stays whole and sets no year.
  assert.deepEqual(parse('diary_1y_aqua_2027.pdf').values, { category: 'diary', duration: '12', colour: 'aqua_2027' });
  assert.deepEqual(parse('diary_undated_aqua_2027.pdf').values, { category: 'diary', dated: 'undated', colour: 'aqua_2027' });
  assert.deepEqual(parse('diary_undated_aqua_2027.pdf').warnings, []);
  assert.deepEqual(parse('diary_undated_5y_dusty-blue.pdf').values, { category: 'diary', dated: 'undated', duration: '60', colour: 'dusty_blue' });
  assert.match(parse('diary_sage_rose_beige.pdf').warnings.join(), /색상 후보가 여럿/);
  // A workbook name with the word is not given a colour.
  assert.ok(!('colour' in parse('handwriting_month-01_aqua_2027.pdf').values));
});

test('DIARY-01: ambiguous or inconsistent series names stay blank with 확인 필요', () => {
  // No diary category, or two: nothing is suggested.
  assert.deepEqual(parseFilename('coconenne_1year_undated_photo_sage.pdf', [{ code: 'handwriting', kind: 'workbook' }]).values, {});
  assert.match(parseFilename('coconenne_1year_undated_photo_sage.pdf', [...categories, { code: 'planner', kind: 'diary' }]).warnings.join(), /다이어리 분류가 여럿/);
  // Archived diary categories do not count.
  assert.equal(parseFilename('coconenne_1year_undated_photo_sage.pdf', [{ code: 'handwriting', kind: 'workbook' }, { code: 'diary', kind: 'diary', status: 'archived' }]).values.category, undefined);
  // Duration that disagrees with the years: the duration is left blank, the years kept.
  const conflict = parse('coconenne_3year_dated_2027_2028_photo_sage.pdf');
  assert.ok(!('duration' in conflict.values));
  assert.equal(conflict.values.yearTo, '2028');
  assert.match(conflict.warnings.join(), /기간을 비워 둠/);
  // An unknown colour is suggested verbatim and flagged.
  assert.match(parse('coconenne_1year_undated_photo_lavender.pdf').warnings.join(), /색상 확인 필요/);
  // Not exactly the series shape (no year after “dated”): the general rules apply, so no category is guessed.
  const partial = parse('coconenne_1year_dated_photo_sage.pdf');
  assert.ok(!('category' in partial.values));
  assert.match(partial.warnings.join(), /분류가 없음/);
});

test('DIARY-01: operator edits survive a series suggestion', () => {
  const current = { category: 'diary', ...emptyDetails, colour: '아쿠아', duration: '12' };
  const { patch, kept } = applySuggestion(current, new Set(['colour']), parse('coconenne_1year_dated_2027_photo_aqua_2027.pdf'));
  assert.deepEqual(patch, { dated: 'dated', yearFrom: '2027' });
  assert.deepEqual(kept, [{ field: 'colour', mine: '아쿠아', suggested: 'aqua_2027' }]);
});

const item = (diary: object) => [...saleItems([{ slug: 'diary-000001', price_krw: null, orderable: false, reason: 'no_price', category: 'diary', ...diary }]).values()][0];

test('DIARY-02: product format wording never states dimensions; the series note is scoped to the inspected series', () => {
  // Editable catalog details do not prove which file was uploaded, so every diary product gets the same line.
  assert.equal(diaryFormat, '디지털 다이어리 · PDF');
  assert.doesNotMatch(diaryFormat, /600|800|pt|A4/);
  assert.match(seriesNote, /^coconenne 다이어리 시리즈\(6개월~5년, 55종\)는 600×800pt 페이지의 PDF/);
  assert.doesNotMatch(seriesNote, /준비 중/); // the series is on sale; each product shows its own live state
  assert.doesNotMatch(seriesNote, /GoodNotes|굿노트|iPad|아이패드|검증|확인된/);
});

test('DIARY-02: card summaries and labels show only registered details', () => {
  assert.equal(diarySummary(item({ duration_months: 12, dated: true, year_from: 2027, colour: 'sage' }).diary), '1년 · 2027 날짜형 · 세이지');
  assert.equal(diarySummary(item({ duration_months: 60, dated: true, year_from: 2027, year_to: 2031, colour: 'aqua_2027' }).diary), '5년 · 2027–2031 날짜형 · 아쿠아 2027');
  assert.equal(diarySummary(item({ duration_months: 6, dated: false, colour: 'dusty_blue' }).diary), '6개월 · 만년형 · 더스티 블루');
  assert.equal(diarySummary(item({ dated: true }).diary), '날짜형'); // no year invented
  assert.equal(diarySummary(item({}).diary), '');
  assert.equal(colourLabel('mint'), 'mint');
  // Lineup: six durations, and the 6-month edition is undated only.
  assert.deepEqual(diaryLineup.map((entry) => entry.months), [6, 12, 24, 36, 48, 60]);
  assert.deepEqual(diaryLineup[0], { months: 6, dated: false, undated: true });
});

test('DIARY-02: duration filter with the others', () => {
  const rows = [
    { slug: 'diary-000001', duration_months: 6, dated: false, colour: 'sage' },
    { slug: 'diary-000002', duration_months: 12, dated: true, year_from: 2027, colour: 'sage' },
    { slug: 'diary-000003', duration_months: 12, dated: false, colour: 'oatmeal' },
  ].map((row) => ({ price_krw: 1500, orderable: true, reason: null, category: 'diary', ...row }));
  const items = [...saleItems(rows).values()];
  const pick = (query: Record<string, string>) => items.filter((entry) => matchesDiary(entry, parseDiaryFilter(query))).map((entry) => entry.slug);
  assert.deepEqual(pick({ duration: '12' }), ['diary-000002', 'diary-000003']);
  assert.deepEqual(pick({ duration: '12', format: 'undated' }), ['diary-000003']);
  assert.deepEqual(pick({ duration: '6', colour: 'oatmeal' }), []);
  assert.deepEqual(diaryFilterOptions(items).durations, [6, 12]);
});
