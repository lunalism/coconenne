// CSV import for Studio bulk registration (DEC-068). Pure and deterministic: it reads text the operator chose
// in the browser and returns values for editable preview rows. Cell content is plain data only (never markup,
// never a formula, never a path to open or a URL to fetch); file names are matched exactly by basename.
// Relative imports so node --test can load it.
import { draftIssues, emptyDetails, type CategoryRow, type ProductDraft } from './products.ts';

export const CSV_MAX_BYTES = 1024 * 1024;
export const CSV_MAX_ROWS = 300;
const CELL_MAX = 5000;

/** Fields a CSV row can set on a preview row. */
export const importFields = ['category', 'title', 'description', 'price', 'order', 'duration', 'dated', 'yearFrom', 'monthFrom', 'yearTo', 'monthTo',
  'colour', 'issueYear', 'issueMonth'] as const;
export type ImportField = (typeof importFields)[number];
export type ImportValues = Record<ImportField, string>;

/** Header → field. The registration manifest's names plus a few plain aliases. */
const headerMap: Record<string, ImportField | 'pdf' | 'cover'> = {
  pdf_file: 'pdf', pdf: 'pdf', cover_file: 'cover', cover: 'cover',
  category: 'category', title: 'title', description: 'description', price_krw: 'price', price: 'price', sort_order: 'order', order: 'order',
  duration_months: 'duration', dated: 'dated', year_from: 'yearFrom', month_from: 'monthFrom', year_to: 'yearTo', month_to: 'monthTo',
  colour: 'colour', color: 'colour', issue_year: 'issueYear', issue_month: 'issueMonth',
};
/** Columns of the registration manifest that are for people only. Reported, never imported. */
const referenceHeaders = new Set(['source_path', 'duration_label', 'colour_label', 'color_label', 'price_status', 'cover_record_period', 'notes']);
export const fieldLabel: Record<ImportField, string> = {
  category: '분류', title: '제목', description: '소개', price: '가격', order: '표시 순서', duration: '기간', dated: '날짜', yearFrom: '시작 연도',
  monthFrom: '시작 월', yearTo: '끝 연도', monthTo: '끝 월', colour: '색상', issueYear: '연도', issueMonth: '월호',
};

export type CsvParse = { records: { line: number; cells: string[] }[]; error: string | null };

/**
 * RFC 4180 CSV: optional UTF-8 BOM, comma separator, double-quoted fields with "" escapes, commas and line
 * breaks inside quotes, CRLF or LF. `line` is the 1-based line where each record starts. Blank lines are skipped.
 */
export function parseCsv(input: string): CsvParse {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const records: CsvParse['records'] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  let afterQuote = false;
  const endCell = () => { cells.push(cell); cell = ''; afterQuote = false; };
  const endRecord = () => {
    endCell();
    if (!(cells.length === 1 && cells[0] === '')) records.push({ line: start, cells });
    cells = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; } else { quoted = false; afterQuote = true; }
      } else { if (ch === '\n') line += 1; cell += ch; }
      continue;
    }
    if (ch === '"') {
      if (cell !== '' || afterQuote) return { records, error: `${line}행: 따옴표가 값 중간에 있습니다 (값 전체를 따옴표로 감싸고 안의 따옴표는 두 번 씁니다)` };
      quoted = true;
    } else if (ch === ',') endCell();
    else if (ch === '\r' && text[i + 1] === '\n') { /* CRLF: handled by \n */ }
    else if (ch === '\n' || ch === '\r') { endRecord(); line += 1; start = line; }
    else {
      if (afterQuote) return { records, error: `${line}행: 닫는 따옴표 뒤에 글자가 있습니다` };
      cell += ch;
    }
    if (records.length > CSV_MAX_ROWS + 1) return { records, error: `행이 ${CSV_MAX_ROWS}개를 넘습니다` };
  }
  if (quoted) return { records, error: `${start}행에서 시작한 따옴표가 닫히지 않았습니다` };
  if (cell !== '' || cells.length || afterQuote) endRecord();
  return { records, error: null };
}

export type ImportEntry = { line: number; pdf: string; cover: string; values: ImportValues; warnings: string[] };
export type ImportProblem = { line: number | null; message: string };
export type ManifestRead = {
  entries: ImportEntry[];
  /** Rows not imported, and file-level problems (line null). */
  errors: ImportProblem[];
  /** Columns read, columns kept for people only, columns not recognised. */
  columns: { used: string[]; reference: string[]; unknown: string[] };
};

const basenameOk = (name: string) => name !== '' && !/[\\/]/.test(name) && name !== '.' && name !== '..' && name.length <= 255;
// Control characters other than tab and line breaks (line breaks only where the field allows them).
const control = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/;

/** Reads a registration CSV against the categories Studio knows. Invalid rows are reported with their line, never dropped silently. */
export function readManifest(text: string, categories: readonly Pick<CategoryRow, 'code' | 'kind' | 'status'>[]): ManifestRead {
  const out: ManifestRead = { entries: [], errors: [], columns: { used: [], reference: [], unknown: [] } };
  if (text.length > CSV_MAX_BYTES) { out.errors.push({ line: null, message: `CSV가 ${CSV_MAX_BYTES / 1024 / 1024}MB를 넘습니다` }); return out; }
  const parsed = parseCsv(text);
  if (parsed.error) { out.errors.push({ line: null, message: parsed.error }); return out; }
  const [head, ...body] = parsed.records;
  if (!head) { out.errors.push({ line: null, message: 'CSV가 비어 있습니다' }); return out; }
  if (body.length > CSV_MAX_ROWS) { out.errors.push({ line: null, message: `상품 행은 ${CSV_MAX_ROWS}개까지 가져올 수 있습니다` }); return out; }
  const headers = head.cells.map((cell) => cell.trim().toLowerCase());
  const index = new Map<ImportField | 'pdf' | 'cover', number>();
  headers.forEach((name, i) => {
    const field = headerMap[name];
    if (field && !index.has(field)) { index.set(field, i); out.columns.used.push(name); }
    else if (field) out.errors.push({ line: head.line, message: `‘${name}’ 열이 두 번 있습니다 (앞의 열만 씁니다)` });
    else if (referenceHeaders.has(name)) out.columns.reference.push(name);
    else out.columns.unknown.push(name || `(이름 없는 ${i + 1}번째 열)`);
  });
  const missing = (['pdf', 'category', 'title'] as const).filter((field) => !index.has(field));
  if (missing.length) {
    out.errors.push({ line: head.line, message: `필수 열이 없습니다: ${missing.map((field) => (field === 'pdf' ? 'pdf_file' : field)).join(', ')}` });
    return out;
  }
  const known = new Map(categories.map((item) => [item.code, item]));
  const candidates: (ImportEntry & { problems: string[] })[] = [];
  for (const record of body) {
    const problems: string[] = [];
    const warnings: string[] = [];
    if (record.cells.length !== headers.length) problems.push(`열 개수가 머리글과 다릅니다 (${record.cells.length}/${headers.length})`);
    const get = (field: ImportField | 'pdf' | 'cover') => { const i = index.get(field); return i === undefined ? '' : record.cells[i] ?? ''; };
    for (const [i, value] of record.cells.entries()) {
      if (value.length > CELL_MAX) problems.push(`${i + 1}번째 값이 ${CELL_MAX}자를 넘습니다`);
    }
    const pdf = get('pdf').trim();
    const cover = get('cover').trim();
    if (!pdf) problems.push('pdf_file이 비어 있습니다');
    else if (!basenameOk(pdf)) problems.push(`pdf_file에는 경로 없이 파일 이름만 씁니다 (‘${pdf}’)`);
    else if (!/\.pdf$/i.test(pdf)) problems.push(`pdf_file이 .pdf 파일이 아닙니다 (‘${pdf}’)`);
    if (cover && !basenameOk(cover)) problems.push(`cover_file에는 경로 없이 파일 이름만 씁니다 (‘${cover}’)`);
    else if (cover && !/\.(jpe?g|png|webp)$/i.test(cover)) problems.push(`cover_file은 JPEG·PNG·WebP 파일이어야 합니다 (‘${cover}’)`);

    const values = { ...emptyDetails, category: '', title: '', description: '', price: '', order: '' } as ImportValues;
    for (const field of importFields) {
      const raw = get(field);
      const value = field === 'description' ? raw.replace(/\r\n?/g, '\n').trim() : raw.trim();
      if (control.test(value) || (field !== 'description' && /[\n\r]/.test(value))) problems.push(`${fieldLabel[field]}에 쓸 수 없는 제어 문자나 줄바꿈이 있습니다`);
      values[field] = value;
    }
    values.dated = values.dated.toLowerCase();
    if (values.dated && values.dated !== 'dated' && values.dated !== 'undated') problems.push(`날짜는 dated, undated 또는 빈칸입니다 (‘${values.dated}’)`);
    // A blank price stays unset (never 0); the form's own rules check the rest.
    const category = known.get(values.category);
    if (values.category && !category) problems.push(`알 수 없는 분류 ‘${values.category}’`);
    else for (const issue of draftIssues({ ...values, request: 'csv' } as ProductDraft, category?.kind, category?.status === 'archived')) {
      problems.push(`${fieldLabel[issue.field as ImportField] ?? issue.field}: ${issue.message}`);
    }
    for (const field of ['title', 'description'] as const) {
      if (/^[=+\-@]/.test(values[field])) warnings.push(`${fieldLabel[field]}가 ${values[field][0]}로 시작합니다: 수식이 아니라 글자 그대로 저장됩니다`);
    }
    candidates.push({ line: record.line, pdf, cover, values, warnings, problems: [...new Set(problems)] });
  }
  // The same PDF or cover on two rows: neither row is imported (the operator fixes the CSV).
  const dupes = (pick: (entry: ImportEntry) => string) => {
    const seen = new Map<string, number[]>();
    for (const entry of candidates) { const name = pick(entry).toLowerCase(); if (name) seen.set(name, [...(seen.get(name) ?? []), entry.line]); }
    return seen;
  };
  for (const [what, map] of [['PDF', dupes((entry) => entry.pdf)], ['표지', dupes((entry) => entry.cover)]] as const) {
    for (const lines of map.values()) if (lines.length > 1) for (const entry of candidates.filter((item) => lines.includes(item.line))) {
      entry.problems.push(`같은 ${what} 파일 이름이 ${lines.join(', ')}행에 있습니다`);
    }
  }
  const titles = new Map<string, number[]>();
  for (const entry of candidates) titles.set(entry.values.title, [...(titles.get(entry.values.title) ?? []), entry.line]);
  for (const entry of candidates) {
    const same = titles.get(entry.values.title)!;
    if (entry.values.title && same.length > 1) entry.warnings.push(`제목이 ${same.filter((line) => line !== entry.line).join(', ')}행과 같습니다`);
  }
  for (const { problems, ...entry } of candidates) {
    if (problems.length) out.errors.push(...problems.map((message) => ({ line: entry.line, message })));
    else out.entries.push(entry);
  }
  return out;
}

/** A preview row as the merge sees it. */
export type MergeRow = { key: number; csvPdf?: string; pdfName: string | null; locked: boolean; values: ImportValues; edited: readonly string[] };
export type Conflict = { field: ImportField; mine: string; imported: string };
export type MergePlan = {
  /** Existing rows to update: fields to set now, and differences with operator edits (not applied). */
  updates: { key: number; entry: ImportEntry; patch: Partial<ImportValues>; conflicts: Conflict[] }[];
  /** Entries with no row yet: new preview rows. */
  added: ImportEntry[];
  /** Entries whose row is already saved, or that match more than one row: left alone and reported. */
  skipped: { entry: ImportEntry; reason: string }[];
};

/**
 * Where each CSV entry goes. A row matches by the PDF name it was imported for, or by the exact name of the
 * PDF linked to it; never by order. Fields the operator edited are not replaced: differences become conflicts
 * for the operator to accept or ignore. Other fields take the CSV value (including blanks), so re-importing
 * the same CSV changes nothing and creates no rows.
 */
export function planImport(rows: readonly MergeRow[], entries: readonly ImportEntry[]): MergePlan {
  const plan: MergePlan = { updates: [], added: [], skipped: [] };
  for (const entry of entries) {
    const matches = rows.filter((row) => row.csvPdf === entry.pdf || row.pdfName === entry.pdf);
    if (matches.length > 1) { plan.skipped.push({ entry, reason: `‘${entry.pdf}’에 연결된 행이 여럿입니다` }); continue; }
    const row = matches[0];
    if (!row) { plan.added.push(entry); continue; }
    if (row.locked) { plan.skipped.push({ entry, reason: '이미 저장된 행은 바꾸지 않습니다' }); continue; }
    const patch: Partial<ImportValues> = {};
    const conflicts: Conflict[] = [];
    for (const field of importFields) {
      const value = entry.values[field];
      if (row.values[field] === value) continue;
      if (row.edited.includes(field)) conflicts.push({ field, mine: row.values[field], imported: value });
      else patch[field] = value;
    }
    plan.updates.push({ key: row.key, entry, patch, conflicts });
  }
  return plan;
}

/** Exact basename match among picked files (case-sensitive, as the CSV states it). Several → ambiguous. */
export function exactFile<T extends { name: string }>(name: string, files: readonly T[]): { file: T | null; reason: string | null } {
  if (!name) return { file: null, reason: null };
  const hits = files.filter((file) => file.name === name);
  if (hits.length === 1) return { file: hits[0], reason: null };
  return { file: null, reason: hits.length > 1 ? `이름이 같은 파일이 ${hits.length}개 선택됨` : '선택한 파일 중에 없음' };
}
