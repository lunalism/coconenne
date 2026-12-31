// What the import screen reads from file names, page sizes, page text and a CSV (Studio → 상품 등록 → PDF 등록). Pure module.
// Everything here is a suggestion the operator sees and can change before a draft is made.
import { parseCsv } from '../admin/csv-import.ts';
import { isDiaryEdition } from './keys.ts';

const plain = (name: string) => name.normalize('NFC').replace(/\.pdf$/i, '');
/** The volume a file name speaks of; null when it speaks of none. */
export function volumeOf(name: string): number | null {
  const text = plain(name), found = /vol(?:ume)?[._\s-]*0*(\d{1,3})(?!\d)/i.exec(text) ?? /0*(\d{1,3})\s*(?:권|탄|월|巻|月|話)/.exec(text) ?? /第\s*0*(\d{1,3})/.exec(text) ?? /(?:^|[\s_-])0*(\d{1,2})$/.exec(text);
  return found && Number(found[1]) > 0 ? Number(found[1]) : null;
}
const suffix = { en: 'en', eng: 'en', english: 'en', ja: 'ja', jp: 'ja', jpn: 'ja', japanese: 'ja', ko: 'ko', kr: 'ko', kor: 'ko', korean: 'ko' } as const;
export type DiaryFile = { edition: string; colour: string; language: 'ko' | 'en' | 'ja' | null };
/** The diary a file belongs to, from the names the diary files have: coconenne_5year_dated_2027_2031_photo_sage_EN.pdf */
export function diaryOf(name: string): DiaryFile | null {
  const found = /(\d)(month|year)_(undated|dated_(20\d\d)(?:_(20\d\d))?)_photo_([a-z]+(?:_[a-z]+)*?(?:_20\d\d)?)(?:_(ko|kr|kor|korean|en|eng|english|ja|jp|jpn|japanese))?$/i.exec(plain(name));
  if (!found) return null;
  const [, count, unit, format, from, to, colour, tail] = found, edition = `${count}${unit.toLowerCase()}-${/^undated/i.test(format) ? 'undated' : `dated-${from}${to ? `-${to}` : ''}`}`;
  return isDiaryEdition(edition) ? { edition, colour: colour.toLowerCase(), language: tail ? suffix[tail.toLowerCase() as keyof typeof suffix] : null } : null;
}
export const volumeKey = (series: string, volume: number) => `${series}-${String(volume).padStart(2, '0')}`;

/** Paper of a page given in points. */
export function paperName(width: number, height: number): string {
  const [w, h] = [Math.min(width, height), Math.max(width, height)], near = (a: number, b: number) => Math.abs(w - a) < 3 && Math.abs(h - b) < 3;
  for (const [name, a, b] of [['A4', 595.3, 841.9], ['A5', 419.5, 595.3], ['B5', 515.9, 728.5], ['B5', 498.9, 708.7], ['Letter', 612, 792], ['A3', 841.9, 1190.6]] as const) if (near(a, b)) return name;
  const mm = (points: number) => Math.round((points / 72) * 25.4);
  return `${mm(width)} × ${mm(height)}mm`;
}
/** Pages offered at first: the opening of the book, never its end, where answers and buyers' pages are. */
export const firstPages = (total: number, count = 5) => Array.from({ length: count }, (_, at) => at + 2).filter((page) => page <= Math.max(2, Math.floor(total * 0.8)) && page <= total);
/** A page that reads like answers. It only warns: the operator decides. */
export const looksLikeAnswers = (text: string) => /정답|모범\s*답안|해답|解答|模範解答|答え合わせ|answer\s*key|\banswers\b/i.test(text);
/** Which writing a text holds: an edition said to be Japanese without any kana is a mistake worth a question. */
export function scriptsIn(text: string): { ko: boolean; ja: boolean; en: boolean } {
  const count = (pattern: RegExp) => (text.match(pattern) ?? []).length;
  return { ko: count(/[가-힣]/g) > 20, ja: count(/[ぁ-んァ-ヶ]/g) > 20, en: count(/[A-Za-z]{3,}/g) > 12 };
}

export const csvColumns = ['file', 'volume', 'key', 'title', 'summary', 'price', 'url', 'pages'] as const;
export type CsvRow = { line: number; file: string; volume: number | null; key: string; title: string; summary: string; price: number | null; url: string; pages: number[] };
const names: Record<string, (typeof csvColumns)[number]> = { file: 'file', pdf: 'file', pdf_file: 'file', 파일: 'file', 파일명: 'file', volume: 'volume', 권: 'volume', '권 번호': 'volume', key: 'key', 주소: 'key', '주소 이름': 'key', title: 'title', 제목: 'title', summary: 'summary', 소개: 'summary',
  price: 'price', '가격(달러)': 'price', 가격: 'price', url: 'url', 'gumroad 주소': 'url', pages: 'pages', '미리보기 쪽': 'pages' };
/** Dollars as written ($3.99, 3.99) in cents. Null when it is not an amount. */
export function cents(text: string): number | null {
  const found = /^\$?\s*(\d{1,4})(?:\.(\d{1,2}))?$/.exec(text.trim());
  return found ? Number(found[1]) * 100 + Number((found[2] ?? '0').padEnd(2, '0')) : null;
}
export const dollars = (value: number) => (value / 100).toFixed(2);
/** “2, 5-7” → [2, 5, 6, 7]. Null when a part of it is no page. */
export function pageList(text: string): number[] | null {
  const out: number[] = [];
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const found = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part), from = Number(found?.[1]), to = Number(found?.[2] ?? found?.[1]);
    if (!found || from < 1 || to < from || to - from > 60) return null;
    for (let page = from; page <= to; page += 1) if (!out.includes(page)) out.push(page);
  }
  return out;
}
/** Rows by file name. What cannot be read is said with its line; the other rows stand. */
export function readGoodsCsv(text: string): { rows: CsvRow[]; problems: string[] } {
  const { records, error } = parseCsv(text), problems = error ? [error] : [], [head, ...body] = records, rows: CsvRow[] = [];
  const columns = (head?.cells ?? []).map((cell) => names[cell.trim().toLowerCase()] ?? null);
  if (!columns.includes('file')) return { rows, problems: [...problems, `첫 줄에 file 열이 있어야 합니다. 쓸 수 있는 열: ${csvColumns.join(', ')}`] };
  for (const { line, cells } of body) {
    const of = (name: string) => (cells[columns.indexOf(name as never)] ?? '').trim(), wrong = (why: string) => problems.push(`${line}행: ${why}`), file = of('file').normalize('NFC').split(/[/\\]/).at(-1)!;
    if (!file) { wrong('파일 이름이 비어 있습니다.'); continue; }
    if (rows.some((row) => row.file === file)) { wrong(`같은 파일 이름이 앞에도 있습니다 (${file}).`); continue; }
    const price = of('price') ? cents(of('price')) : null, pages = pageList(of('pages')), volume = of('volume') ? Number(of('volume')) : null;
    if (of('price') && price === null) wrong('가격은 3.99처럼 달러로 씁니다.');
    if (!pages) wrong('미리보기 쪽은 2,3,5-7처럼 씁니다.');
    if (volume !== null && !(Number.isInteger(volume) && volume > 0)) wrong('권 번호는 숫자로 씁니다.');
    rows.push({ line, file, volume: volume !== null && Number.isInteger(volume) && volume > 0 ? volume : null, key: of('key').toLowerCase(), title: of('title'), summary: of('summary'), price, url: of('url'), pages: pages ?? [] });
  }
  return { rows, problems };
}
const cell = (value: string | number) => { const text = String(value); return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
export const goodsCsv = (rows: readonly (readonly (string | number)[])[]) => `\ufeff${[csvColumns, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
