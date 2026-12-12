// Filename-assisted classification (DEC-054): suggestions only, never from dates outside the name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySuggestion, duplicateSuggestions, parseFilename, suggestCover } from '../lib/admin/filename.ts';
import { emptyDetails } from '../lib/admin/products.ts';
import { matchesDiary, parseDiaryFilter, diaryFilterOptions, saleItems } from '../lib/commerce/readiness.ts';

const categories = [{ code: 'handwriting', kind: 'workbook' }, { code: 'diary', kind: 'diary' }, { code: 'font', kind: 'font' },
  { code: 'old', kind: 'workbook', status: 'archived' }] as const;
const parse = (name: string) => parseFilename(name, categories);

test('filename conventions: the five documented forms', () => {
  assert.deepEqual(parse('diary_dated_2027-2031_sage.pdf').values, { category: 'diary', dated: 'dated', yearFrom: '2027', yearTo: '2031', colour: 'sage' });
  // A year range alone does not establish months, so no duration is derived.
  assert.match(parse('diary_dated_2027-2031_sage.pdf').warnings.join(), /정확한 개월 수를 알 수 없어/);
  assert.deepEqual(parse('diary_undated_5y_sage.pdf').values, { category: 'diary', dated: 'undated', duration: '60', colour: 'sage' });
  assert.deepEqual(parse('diary_undated_5y_sage.pdf').warnings, []);
  assert.deepEqual(parse('diary_dated_2027-01_2027-06_oatmeal.pdf').values,
    { category: 'diary', dated: 'dated', yearFrom: '2027', monthFrom: '1', yearTo: '2027', monthTo: '6', colour: 'oatmeal' });
  assert.deepEqual(parse('handwriting_2027-01.pdf').values, { category: 'handwriting', issueMonth: '1', issueYear: '2027' });
  assert.deepEqual(parse('handwriting_month-01.pdf').values, { category: 'handwriting', issueMonth: '1' });
  assert.deepEqual(parse('handwriting_month-01.pdf').notes, ['분류 handwriting', '1월호 (연도 없음)']);
});

test('filename separators, case, full-width digits and folders', () => {
  const expected = { category: 'diary', dated: 'dated', yearFrom: '2027', yearTo: '2031', colour: 'sage' };
  for (const name of ['diary-dated-2027-2031-sage.PDF', 'diary dated 2027~2031 sage.pdf', 'Diary.Dated.2027–2031.Sage.pdf', 'diary_dated_２０２７-２０３１_sage.pdf', 'folder/sub/diary_dated_2027-2031_sage.pdf'])
    assert.deepEqual(parse(name).values, expected, name);
  assert.deepEqual(parse('diary_dated_2027-01~2027-06_oatmeal.pdf').values.monthTo, '6');
});

test('existing file names: the 12 monthly issues get a month and never a year', () => {
  for (let month = 1; month <= 12; month += 1) {
    const korean = parse(`${month}월.pdf`);
    assert.deepEqual(korean.values, { issueMonth: String(month) }, `${month}월`);
    assert.ok(korean.warnings.includes('파일 이름에 분류가 없음'));
    assert.deepEqual(parse(`bimoji-monthly-${String(month).padStart(2, '0')}.pdf`).values, { category: 'handwriting', issueMonth: String(month) });
  }
  const japanese = parse('365日の美文字習慣_1月号.pdf');
  assert.deepEqual(japanese.values, { category: 'handwriting', issueMonth: '1' });
  assert.ok(!('issueYear' in japanese.values));
  assert.deepEqual(parse('365日の美文字習慣12月号.pdf').values, { category: 'handwriting', issueMonth: '12' });
  // The free workbook's name says nothing usable beyond the word "bimoji".
  const free = parse('Bimoji_Vol01_83p_Full_Reaudit.pdf');
  assert.deepEqual(free.values, { category: 'handwriting' });
  assert.match(free.warnings.join(), /알 수 없는 부분: vol01, 83p, full, reaudit/);
});

test('Korean and Japanese diary names', () => {
  assert.deepEqual(parse('다이어리_만년형_5년_세이지.pdf').values, { category: 'diary', dated: 'undated', duration: '60', colour: '세이지' });
  assert.deepEqual(parse('手帳_日付あり_2027-01_2027-12_オートミール.pdf').values,
    { category: 'diary', dated: 'dated', yearFrom: '2027', monthFrom: '1', yearTo: '2027', monthTo: '12', colour: 'オートミール' });
  assert.deepEqual(parse('다이어리_6개월_날짜없음.pdf').values, { category: 'diary', duration: '6', dated: 'undated' });
});

test('invalid, reversed, ambiguous and conflicting names stay blank with 확인 필요', () => {
  const cases: [string, RegExp, string[]][] = [
    ['diary_dated_2027-13_2027-06_sage.pdf', /없는 월/, ['yearFrom', 'monthFrom']],
    ['diary_dated_2027-06_2027-01_sage.pdf', /끝이 시작보다 앞서/, ['yearFrom']],
    ['diary_dated_2031-2027_sage.pdf', /끝 연도가 시작 연도보다 앞서/, ['yearFrom', 'yearTo']],
    ['diary_dated_2027-2040_sage.pdf', /10년을 넘어/, ['yearFrom']],
    ['diary_dated_1999-2001.pdf', /2000~2100/, ['yearFrom']],
    ['diary_dated_2027-01_sage.pdf', /시작 월.*만 있어/, ['yearFrom', 'monthFrom']],
    ['diary_dated_2027-2028_30m.pdf', /맞지 않음: 기간을 비워 둠/, ['duration']],
    ['diary_dated_2027-01_2027-06_12m.pdf', /날짜 범위\(6개월\)와 다름/, ['duration']],
    ['diary_undated_2027_sage.pdf', /undated인데 날짜 범위/, ['yearFrom']],
    ['diary_dated_undated_sage.pdf', /dated와 undated가 함께/, ['dated']],
    ['diary_3y_5y.pdf', /기간 표기가 여럿/, ['duration']],
    ['diary_dated_2027-2028_2029-2030.pdf', /날짜 표기가 여럿/, ['yearFrom']],
    ['diary_dated_2027_sage_green.pdf', /색상 후보가 여럿/, ['colour']],
    ['handwriting_27-01.pdf', /두 자리 연도/, ['issueMonth', 'issueYear']],
    ['handwriting_month-01_month-02.pdf', /월 후보가 여럿/, ['issueMonth']],
    ['handwriting_2027-13.pdf', /없는 월/, ['issueMonth']],
    ['handwriting_2027.pdf', /연도\(2027\)만 있고/, ['issueYear']],
    ['diary_handwriting_2027.pdf', /분류 후보가 여럿/, ['category']],
    ['sample_2027-2031.pdf', /분류를 알 수 없어/, ['yearFrom', 'category']],
    ['old_month-01.pdf', /분류가 없음/, ['category']], // archived categories are never suggested
  ];
  for (const [name, warning, blank] of cases) {
    const result = parse(name);
    assert.match(result.warnings.join(' / '), warning, name);
    for (const field of blank) assert.ok(!(field in result.values), `${name}: ${field} should be blank, got ${JSON.stringify(result.values)}`);
  }
  // Notes describe only what is kept: a cleared value is never shown as recognised.
  assert.deepEqual(parse('diary_dated_2027-2028_30m.pdf').notes, ['분류 diary', '날짜 있음', '2027~2028년 (시작·끝 월은 파일 이름에 없음)']);
  // A dated diary without the word "dated": suggested as dated, and flagged.
  const implied = parse('diary_2027-2028_sage.pdf');
  assert.equal(implied.values.dated, 'dated');
  assert.match(implied.warnings.join(), /dated 표기는 없지만/);
});

test('no date is taken from anywhere but the name', () => {
  // Same name, different clocks: identical suggestion, and nothing year-like appears without a year in the name.
  const realNow = Date.now;
  try {
    Date.now = () => Date.UTC(2031, 5, 1);
    const later = parse('handwriting_month-03.pdf');
    Date.now = () => Date.UTC(2026, 0, 1);
    assert.deepEqual(parse('handwriting_month-03.pdf'), later);
    assert.deepEqual(later.values, { category: 'handwriting', issueMonth: '3' });
  } finally { Date.now = realNow; }
});

test('duplicates, cover pairing and manual overrides', () => {
  const list = ['handwriting_month-01.pdf', 'bimoji-monthly-01.pdf', 'handwriting_month-02.pdf', 'diary_x.pdf', 'diary_y.pdf'].map(parse);
  assert.deepEqual(duplicateSuggestions(list), [true, true, false, false, false]); // category alone is not a duplicate
  assert.deepEqual(suggestCover('diary_dated_2027-2031_sage.pdf', ['other.png', 'diary_dated_2027-2031_sage_cover.jpg']), { index: 1, reason: '파일 이름이 같음' });
  assert.deepEqual(suggestCover('a.pdf', ['a.jpg', 'a-표지.png']).index, null); // two candidates → none
  assert.equal(suggestCover('a.pdf', ['b.jpg']).index, null);
  // Re-applying (or changing the file) never overwrites a field the operator edited; it reports the difference.
  const current = { category: 'diary', ...emptyDetails, colour: '직접 고른 색', dated: 'dated', yearFrom: '2027', yearTo: '2031' };
  const { patch, kept } = applySuggestion(current, new Set(['colour', 'yearTo']), parse('diary_undated_5y_sage.pdf'));
  assert.deepEqual(patch, { dated: 'undated', yearFrom: '', duration: '60' }); // yearTo was edited: kept as typed
  assert.deepEqual(kept, [{ field: 'colour', mine: '직접 고른 색', suggested: 'sage' }]);
  // A field the operator emptied stays empty.
  assert.deepEqual(applySuggestion({ ...current, colour: '' }, new Set(['colour']), parse('diary_undated_5y_sage.pdf')).kept,
    [{ field: 'colour', mine: '', suggested: 'sage' }]);
});

test('customer diary filters', () => {
  const row = (slug: string, extra: object) => ({ slug, price_krw: 1500, orderable: true, reason: null, category: 'diary', ...extra });
  const items = [...saleItems([row('diary-000001', { dated: true, year_from: 2027, year_to: 2031, colour: 'sage' }),
    row('diary-000002', { dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 6, colour: 'oatmeal' }),
    row('diary-000003', { dated: false, duration_months: 60, colour: 'sage' })]).values()];
  const pick = (query: Record<string, string>) => items.filter((item) => matchesDiary(item, parseDiaryFilter(query))).map((item) => item.slug);
  assert.deepEqual(pick({ format: 'undated' }), ['diary-000003']);
  assert.deepEqual(pick({ year: '2029' }), ['diary-000001']);
  assert.deepEqual(pick({ year: '2027', colour: 'SAGE' }), ['diary-000001']);
  assert.deepEqual(pick({ year: 'abc', format: 'weird' }), ['diary-000001', 'diary-000002', 'diary-000003']);
  assert.deepEqual(pick({ duration: '60' }), ['diary-000003']);
  assert.deepEqual(pick({ duration: '99' }), ['diary-000001', 'diary-000002', 'diary-000003']); // out of range: ignored
  assert.deepEqual(diaryFilterOptions(items), { durations: [60], formats: ['dated', 'undated'], years: [2027, 2028, 2029, 2030, 2031], colours: ['oatmeal', 'sage'] });
});
