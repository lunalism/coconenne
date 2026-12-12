// CSV import for bulk registration (DEC-068). Synthetic data only; the header matches the registration manifest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { affectedRows, duplicateNames, mergeSelection } from '../lib/admin/file-selection.ts';
import { CSV_MAX_ROWS, exactFile, parseCsv, planImport, readManifest, type ImportEntry, type MergeRow } from '../lib/admin/csv-import.ts';

const categories = [{ code: 'handwriting', kind: 'workbook', status: 'active' }, { code: 'diary', kind: 'diary', status: 'active' },
  { code: 'font', kind: 'font', status: 'active' }, { code: 'old', kind: 'diary', status: 'archived' }] as const;
const header = 'pdf_file,source_path,cover_file,category,duration_months,duration_label,dated,year_from,year_to,month_from,month_to,colour,colour_label,title,description,price_krw,price_status,cover_record_period,notes';
const line = (cells: Record<string, string>) => {
  const base: Record<string, string> = { pdf_file: 'a.pdf', source_path: '1년/a.pdf', cover_file: 'a.jpg', category: 'diary', duration_months: '12', duration_label: '1년',
    dated: 'undated', year_from: '', year_to: '', month_from: '', month_to: '', colour: 'sage', colour_label: '세이지', title: '합성 다이어리', description: '합성 소개',
    price_krw: '', price_status: '가격 확인 필요', cover_record_period: '', notes: '', ...cells };
  return header.split(',').map((name) => (/[",\n]/.test(base[name]) ? `"${base[name].replaceAll('"', '""')}"` : base[name])).join(',');
};
const csv = (...rows: string[]) => [header, ...rows].join('\r\n') + '\r\n';
const read = (text: string) => readManifest(text, categories);

test('CSV-01: RFC 4180 parsing — BOM, quotes, escaped quotes, commas, multiline cells, CRLF and LF', () => {
  const parsed = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line 1\r\nline 2"\n1,,3\n\n');
  assert.equal(parsed.error, null);
  assert.deepEqual(parsed.records.map((record) => record.cells), [['a', 'b', 'c'], ['x, y', 'say "hi"', 'line 1\r\nline 2'], ['1', '', '3']]);
  assert.deepEqual(parsed.records.map((record) => record.line), [1, 2, 4]); // the multiline cell spans lines 2–3
  assert.match(parseCsv('a\n"open').error!, /따옴표가 닫히지 않았습니다/);
  assert.match(parseCsv('a\nab"c').error!, /따옴표가 값 중간에/);
  assert.match(parseCsv('a\n"ab"c').error!, /닫는 따옴표 뒤에/);
  // A multiline description keeps its line breaks (normalised to \n); a multiline title is rejected.
  const result = read(csv(line({ description: '첫 줄\r\n둘째 줄, "인용"' })));
  assert.equal(result.entries[0].values.description, '첫 줄\n둘째 줄, "인용"');
  assert.match(read(csv(line({ title: '두\n줄' }))).errors[0].message, /제목에 쓸 수 없는/);
});

test('CSV-02: manifest columns, values, blank prices, dates and the aqua_2027 colour', () => {
  const result = read(csv(
    line({ pdf_file: 'coconenne_1year_dated_2027_photo_sage.pdf', cover_file: 'coconenne_1year_dated_2027_photo_sage.jpg', dated: 'dated', year_from: '2027', year_to: '2027', month_from: '1', month_to: '12' }),
    line({ pdf_file: 'coconenne_6month_undated_photo_aqua_2027.pdf', cover_file: 'coconenne_6month_undated_photo_aqua_2027.jpg', duration_months: '6', colour: 'aqua_2027' }),
    line({ pdf_file: 'c.pdf', cover_file: '', price_krw: '1,500' }),
  ));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.columns.reference, ['source_path', 'duration_label', 'colour_label', 'price_status', 'cover_record_period', 'notes']);
  assert.deepEqual(result.columns.unknown, []);
  const [dated, aqua, priced] = result.entries;
  assert.deepEqual([dated.values.yearFrom, dated.values.monthFrom, dated.values.yearTo, dated.values.monthTo], ['2027', '1', '2027', '12']);
  assert.equal(dated.values.price, ''); // blank stays unset, never 0
  // aqua_2027 is only a colour: the import takes dated/years from their own columns and adds nothing.
  assert.deepEqual([aqua.values.colour, aqua.values.dated, aqua.values.yearFrom, aqua.values.yearTo, aqua.values.monthFrom], ['aqua_2027', 'undated', '', '', '']);
  assert.equal(priced.values.price, '1,500'); // the form's own price rules apply when saving
  assert.equal(priced.cover, '');
  assert.deepEqual(read(csv(line({ price_krw: '0' }))).errors.map((item) => item.message), ['가격: 가격은 1원~1,000만 원 정수']);
  // Unknown columns are reported, not imported; required columns are enforced.
  assert.deepEqual(read('pdf_file,category,title,mystery\na.pdf,diary,제목,x\n').columns.unknown, ['mystery']);
  assert.match(read('pdf_file,title\na.pdf,제목\n').errors[0].message, /필수 열이 없습니다: category/);
});

test('CSV-03: malformed and invalid rows are reported with their line and not imported', () => {
  const result = read(csv(
    line({ pdf_file: 'ok.pdf', cover_file: 'ok.jpg' }),
    line({ pdf_file: '../etc/a.pdf', cover_file: 'x.jpg' }),
    line({ pdf_file: 'b.pdf', cover_file: 'https://example.test/c.jpg' }),
    line({ pdf_file: 'c.txt', cover_file: 'c.jpg' }),
    line({ pdf_file: 'd.pdf', cover_file: 'd.gif' }),
    line({ pdf_file: 'e.pdf', cover_file: 'e.jpg', category: 'planner' }),
    line({ pdf_file: 'f.pdf', cover_file: 'f.jpg', category: 'old' }),
    line({ pdf_file: 'g.pdf', cover_file: 'g.jpg', dated: 'sometimes' }),
    line({ pdf_file: 'h.pdf', cover_file: 'h.jpg', year_from: '2027' }), // undated with a year
    line({ pdf_file: 'i.pdf', cover_file: 'i.jpg', dated: 'dated', year_from: '2027', year_to: '2027', month_from: '1', month_to: '6' }), // 12 months ≠ Jan–Jun
    line({ pdf_file: 'j.pdf', cover_file: 'j.jpg', title: '' }),
    line({ pdf_file: 'k.pdf', cover_file: 'k.jpg', title: '제어\u0007문자' }),
    'only,three,cells',
  ));
  assert.deepEqual(result.entries.map((entry) => entry.pdf), ['ok.pdf']);
  const at = (lineNo: number) => result.errors.filter((item) => item.line === lineNo).map((item) => item.message).join(' / ');
  assert.match(at(3), /경로 없이 파일 이름만/);
  assert.match(at(4), /cover_file에는 경로 없이/);
  assert.match(at(5), /\.pdf 파일이 아닙니다/);
  assert.match(at(6), /JPEG·PNG·WebP/);
  assert.match(at(7), /알 수 없는 분류 ‘planner’/);
  assert.match(at(8), /보관한 분류/);
  assert.match(at(9), /dated, undated 또는 빈칸/);
  assert.match(at(10), /날짜/);
  assert.match(at(11), /기간/);
  assert.match(at(12), /제목 없음/);
  assert.match(at(13), /제어 문자/);
  assert.match(at(14), /열 개수가 머리글과 다릅니다/);
  // Formula-like text is kept as plain text, with a warning.
  const formula = read(csv(line({ title: '=HYPERLINK("x")' })));
  assert.equal(formula.entries[0].values.title, '=HYPERLINK("x")');
  assert.match(formula.entries[0].warnings.join(), /수식이 아니라 글자 그대로/);
  // Limits.
  assert.match(read(csv(...Array.from({ length: CSV_MAX_ROWS + 1 }, (_, i) => line({ pdf_file: `${i}.pdf`, cover_file: `${i}.jpg` })))).errors[0].message, /행/);
  assert.match(read('x'.repeat(1024 * 1024 + 1)).errors[0].message, /1MB/);
});

test('CSV-04: duplicate PDF or cover names reject every row involved; duplicate titles warn', () => {
  const result = read(csv(
    line({ pdf_file: 'same.pdf', cover_file: 'one.jpg' }),
    line({ pdf_file: 'SAME.pdf', cover_file: 'two.jpg' }),
    line({ pdf_file: 'x.pdf', cover_file: 'shared.jpg' }),
    line({ pdf_file: 'y.pdf', cover_file: 'shared.jpg' }),
    line({ pdf_file: 'z.pdf', cover_file: 'z.jpg', title: '같은 제목' }),
    line({ pdf_file: 'w.pdf', cover_file: 'w.jpg', title: '같은 제목' }),
  ));
  assert.deepEqual(result.entries.map((entry) => entry.pdf), ['z.pdf', 'w.pdf']);
  assert.match(result.errors.find((item) => item.line === 2)!.message, /같은 PDF 파일 이름이 2, 3행/);
  assert.match(result.errors.find((item) => item.line === 4)!.message, /같은 표지 파일 이름이 4, 5행/);
  assert.match(result.entries[0].warnings.join(), /제목이 7행과 같습니다/);
});

const entry = (pdf: string, values: Partial<ImportEntry['values']> = {}): ImportEntry => ({ line: 2, pdf, cover: pdf.replace('.pdf', '.jpg'), warnings: [],
  values: { category: 'diary', title: `제목 ${pdf}`, description: '소개', price: '', order: '', duration: '12', dated: 'undated', yearFrom: '', monthFrom: '', yearTo: '',
    monthTo: '', colour: 'sage', issueYear: '', issueMonth: '', ...values } });
const rowFrom = (key: number, e: ImportEntry, extra: Partial<MergeRow> = {}): MergeRow => ({ key, csvPdf: e.pdf, pdfName: null, locked: false, values: { ...e.values }, edited: [], ...extra });

test('CSV-05: re-import, matching by exact PDF name, manual edits and saved rows', () => {
  const a = entry('a.pdf'); const b = entry('b.pdf');
  // First import: every entry is new.
  assert.deepEqual(planImport([], [a, b]).added.map((item) => item.pdf), ['a.pdf', 'b.pdf']);
  // The same CSV again: no new rows, nothing to change.
  const rows = [rowFrom(1, a), rowFrom(2, b)];
  const again = planImport(rows, [a, b]);
  assert.equal(again.added.length, 0);
  assert.deepEqual(again.updates.map((item) => [item.key, Object.keys(item.patch).length, item.conflicts.length]), [[1, 0, 0], [2, 0, 0]]);
  // Row order in the CSV never matters: b first, a second, same rows matched.
  assert.deepEqual(planImport(rows, [b, a]).updates.map((item) => item.key), [2, 1]);
  // A row made from a picked PDF (no CSV yet) matches by the file's exact name; another case does not.
  assert.deepEqual(planImport([{ key: 7, pdfName: 'a.pdf', locked: false, values: { ...a.values, title: '' }, edited: [] }], [a]).updates[0].patch, { title: '제목 a.pdf' });
  assert.equal(planImport([{ key: 7, pdfName: 'A.pdf', locked: false, values: a.values, edited: [] }], [a]).added.length, 1);
  // The operator edited the title and the price: a changed CSV does not replace them; it reports the difference.
  const edited = [rowFrom(1, a, { values: { ...a.values, title: '내 제목', price: '2000' }, edited: ['title', 'price'] })];
  const changed = entry('a.pdf', { title: '새 제목', description: '새 소개', price: '' });
  const plan = planImport(edited, [changed]);
  assert.deepEqual(plan.updates[0].patch, { description: '새 소개' });
  assert.deepEqual(plan.updates[0].conflicts, [{ field: 'title', mine: '내 제목', imported: '새 제목' }, { field: 'price', mine: '2000', imported: '' }]);
  // Saved rows are never changed; two rows for one PDF are reported, not guessed.
  assert.match(planImport([rowFrom(1, a, { locked: true })], [changed]).skipped[0].reason, /이미 저장된 행/);
  assert.match(planImport([rowFrom(1, a), rowFrom(2, a)], [a]).skipped[0].reason, /행이 여럿/);
});

test('CSV-06: files are linked only by exactly the same name', () => {
  const files = [{ name: 'coconenne_1year_undated_photo_sage.pdf' }, { name: 'copy.pdf' }, { name: 'copy.pdf' }];
  assert.equal(exactFile('coconenne_1year_undated_photo_sage.pdf', files).file, files[0]);
  assert.equal(exactFile('Coconenne_1year_undated_photo_sage.pdf', files).reason, '선택한 파일 중에 없음');
  assert.equal(exactFile('coconenne_1year_undated_photo_sage', files).file, null); // no extension guessing
  assert.equal(exactFile('copy.pdf', files).reason, '이름이 같은 파일이 2개 선택됨');
  assert.deepEqual(exactFile('', files), { file: null, reason: null });
});

// Accumulating file selection (DEC-068, session 43). Contents are compared by a supplied function (SHA-256 in the browser).

type F = { key: string; name: string; size: number; lastModified: number; body: string };
const file = (key: string, name: string, body = name, size = body.length, lastModified = 1) => ({ key, name, size, lastModified, body });
const sameBody = async (a: F, b: F) => a.body === b.body;

test('SELECT-01: picks from several folders accumulate; repeats are skipped; same-name different files are kept and flagged', async () => {
  // Folder 1, then folder 2: everything is added, nothing replaced.
  const first = await mergeSelection<F>([], [file('p1', 'coconenne_6month_undated_photo_sage.pdf'), file('p2', 'coconenne_6month_undated_photo_oatmeal.pdf')], sameBody);
  const selected = first.added;
  const second = await mergeSelection<F>(selected, [file('p3', 'coconenne_1year_undated_photo_sage.pdf')], sameBody);
  assert.deepEqual([...selected, ...second.added].map((item) => item.key), ['p1', 'p2', 'p3']);
  assert.deepEqual(second.ambiguous, []);
  // The same folder again: the same files (name, size, time and contents) are not added twice.
  const again = await mergeSelection<F>([...selected, ...second.added], [file('p4', 'coconenne_6month_undated_photo_sage.pdf'), file('p5', 'coconenne_6month_undated_photo_oatmeal.pdf')], sameBody);
  assert.deepEqual([again.added.length, again.repeated.map((item) => item.key)], [0, ['p4', 'p5']]);
  // Same name, different contents (same size and time): kept as a second file and reported, never merged.
  const other = await mergeSelection<F>(selected, [file('p6', 'coconenne_6month_undated_photo_sage.pdf', 'different bytes!!!!!!!!!!!!!!!!!!!!!!!', 39)], sameBody);
  assert.deepEqual([other.added.map((item) => item.key), other.ambiguous], [['p6'], ['coconenne_6month_undated_photo_sage.pdf']]);
  // Same name and contents but another modification time: not treated as the same selection (name alone proves nothing).
  const touched = await mergeSelection<F>(selected, [file('p7', 'coconenne_6month_undated_photo_sage.pdf', 'coconenne_6month_undated_photo_sage.pdf', 39, 2)], sameBody);
  assert.deepEqual(touched.ambiguous, ['coconenne_6month_undated_photo_sage.pdf']);
  // Contents that cannot be compared (e.g. too large to hash) are never merged.
  const unknown = await mergeSelection<F>(selected, [file('p8', 'coconenne_6month_undated_photo_sage.pdf')], async () => false);
  assert.deepEqual(unknown.ambiguous, ['coconenne_6month_undated_photo_sage.pdf']);
  // Duplicates inside one pick are handled the same way.
  const inPick = await mergeSelection<F>([], [file('a', 'x.pdf'), file('b', 'x.pdf'), file('c', 'x.pdf', 'other')], sameBody);
  assert.deepEqual([inPick.added.map((item) => item.key), inPick.repeated.map((item) => item.key), inPick.ambiguous], [['a', 'c'], ['b'], ['x.pdf']]);
  // A cancelled picker adds nothing.
  assert.deepEqual(await mergeSelection<F>(selected, [], sameBody), { added: [], repeated: [], ambiguous: [] });
});

test('SELECT-02: removal names only the unfinished rows it would unlink; duplicate names are detected', () => {
  const rows = [{ key: 1, file: 'p1', done: false }, { key: 2, file: 'p2', done: true }, { key: 3, file: null, done: false }, { key: 4, file: 'p3', done: false }];
  assert.deepEqual(affectedRows(rows, new Set(['p1', 'p2'])).map((row) => row.key), [1]);
  assert.deepEqual(affectedRows(rows, new Set(['p9'])), []);
  assert.deepEqual([...duplicateNames([{ name: 'a.pdf' }, { name: 'b.pdf' }, { name: 'a.pdf' }])], ['a.pdf']);
});
