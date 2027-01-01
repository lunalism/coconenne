// What a folder from the workshop holds: the PDFs to sell, a product.json beside them, introductions and a cover. Pure module: it looks at
// names and at the text of product.json alone. Everything found is a suggestion; nothing here publishes, prices or sends anything.
import { volumeOf } from './import.ts';

export type Code = 'ko' | 'en' | 'ja';
export type Info = { file: string | null; series: string | null; volume: number | null; type: string | null; title: string | null; titles: Partial<Record<Code, string>>; learning: string | null; explanation: string | null; pages: number[] };
export type Found<F> = { file: F; path: string };
export type Book<F> = Found<F> & { info: Info | null; texts: Partial<Record<Code, F>>; cover: Found<F> | null; /** More than one could belong to it: nothing is chosen. */ unclear: string[] };
export type Folder<F> = { books: Book<F>[]; sheets: Found<F>[]; skipped: { path: string; why: string }[]; problems: string[] };

const base = (path: string) => path.split('/').at(-1)!, folder = (path: string) => path.split('/').slice(0, -1).join('/'), codes = { KO: 'ko', KR: 'ko', EN: 'en', JA: 'ja', JP: 'ja' } as const;
const languages = ['ko', 'en', 'ja', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'vi', 'th', 'id'];
const source = (path: string) => path.split('/').slice(0, -1).some((part) => /^(source|sources|src|원본|제작\s*원본|작업\s*파일|work)$/i.test(part.normalize('NFC')));

/** A field that is wrong is left out and named; the others are used. */
export function readInfo(text: string, path: string): { infos: Info[]; problems: string[] } {
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return { infos: [], problems: [`${path}: JSON 형식이 아니어서 읽지 않았습니다. PDF는 그대로 등록할 수 있습니다.`] }; }
  const problems: string[] = [], infos: Info[] = [];
  for (const one of Array.isArray(raw) ? raw.slice(0, 100) : [raw]) {
    if (typeof one !== 'object' || one === null) { problems.push(`${path}: 상품 정보가 아닙니다.`); continue; }
    const data = one as Record<string, unknown>, bad = (name: string) => { problems.push(`${path}: ${name} 값을 읽지 못해 비워 두었습니다.`); return null; };
    if (data.schemaVersion !== undefined && data.schemaVersion !== 1) problems.push(`${path}: 모르는 형식 버전(${String(data.schemaVersion).slice(0, 12)})입니다. 아는 항목만 읽었습니다.`);
    const word = (name: string, test: (value: string) => boolean = (value) => value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value)) => { const value = data[name]; return value === undefined || value === null || value === '' ? null : typeof value === 'string' && test(value.trim()) ? value.trim() : bad(name); };
    const number = data.volume, pages = data.previewPages, titles: Info['titles'] = {};
    if (typeof data.titles === 'object' && data.titles !== null) for (const code of ['ko', 'en', 'ja'] as const) { const value = (data.titles as Record<string, unknown>)[code]; if (typeof value === 'string' && value.trim() && value.length <= 120) titles[code] = value.trim(); }
    infos.push({ file: word('file'), series: word('series', (value) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 60), type: word('productType'), title: word('title'), titles,
      volume: number === undefined || number === null ? null : Number.isInteger(number) && (number as number) > 0 && (number as number) < 1000 ? number as number : bad('volume'),
      learning: word('learningLanguage', (value) => languages.includes(value)), explanation: word('explanationLanguage', (value) => ['ko', 'en', 'ja'].includes(value)),
      pages: pages === undefined || pages === null ? [] : Array.isArray(pages) && pages.length <= 60 && pages.every((page) => Number.isInteger(page) && page > 0 && page < 10_000) ? [...new Set(pages as number[])] : bad('previewPages') ?? [] });
  }
  return { infos, problems };
}

/** `infos`: the product.json files already read, by path. */
export function sortFolder<F>(files: readonly Found<F>[], infos: ReadonlyMap<string, Info[]> = new Map()): Folder<F> {
  const out: Folder<F> = { books: [], sheets: [], skipped: [], problems: [] }, texts: (Found<F> & { code: Code; stem: string })[] = [], covers: Found<F>[] = [];
  const skip = (path: string, why: string) => out.skipped.push({ path, why });
  for (const one of files) {
    const path = one.path.normalize('NFC'), name = base(path), found = { ...one, path };
    if (name.startsWith('.') || name === 'Thumbs.db') continue;
    if (source(path)) { skip(path, '제작 원본 폴더'); continue; }
    const text = /^(.*?)[_-]?description[_-](ko|kr|en|ja|jp)\.txt$/i.exec(name);
    if (/\.pdf$/i.test(name)) out.books.push({ ...found, info: null, texts: {}, cover: null, unclear: [] });
    else if (/\.csv$/i.test(name)) out.sheets.push(found);
    else if (/^product\.json$/i.test(name)) continue;
    else if (text) texts.push({ ...found, code: codes[text[2].toUpperCase() as keyof typeof codes], stem: text[1].toLowerCase() });
    else if (/^(.*[_-])?cover\.(png|jpe?g|webp)$/i.test(name)) covers.push(found);
    else skip(path, /\.(zip|7z|rar)$/i.test(name) ? '압축 파일' : /\/preview\//i.test(`/${path}`) ? '홍보용 내지 그림 (내지는 PDF에서 고릅니다)' : '등록에 쓰지 않는 파일');
  }
  const near = <T extends { path: string }>(list: readonly T[], path: string) => list.filter((one) => folder(one.path) === folder(path));
  for (const [path, list] of infos) for (const info of list) {
    const beside = near(out.books, path), named = info.file ? beside.filter((book) => base(book.path) === info.file!.normalize('NFC')) : [], chosen = named.length === 1 ? named : info.file ? [] : beside.length === 1 ? beside : [];
    if (chosen.length === 1 && !chosen[0].info) chosen[0].info = info;
    else out.problems.push(`${path}: ${info.file ? `${info.file} 파일을 찾지 못했습니다.` : '같은 폴더에 PDF가 여러 개라 어느 파일의 정보인지 알 수 없습니다.'} 직접 입력해 주세요.`);
  }
  for (const book of out.books) {
    const stem = base(book.path).replace(/\.pdf$/i, '').toLowerCase(), alone = near(out.books, book.path).length === 1;
    for (const code of ['ko', 'en', 'ja'] as const) {
      const own = near(texts, book.path).filter((one) => one.code === code && (one.stem ? stem.startsWith(one.stem) || one.stem.startsWith(stem) : alone));
      if (own.length === 1) book.texts[code] = own[0].file; else if (own.length > 1) book.unclear.push(`소개 글(${code.toUpperCase()})이 여러 개입니다`);
    }
    const own = near(covers, book.path).filter((one) => alone || base(one.path).toLowerCase().startsWith(stem));
    if (own.length === 1) book.cover = own[0]; else if (own.length > 1) book.unclear.push('표지 그림이 여러 개입니다');
  }
  const used = new Set(out.books.flatMap((book) => Object.values(book.texts) as F[]));
  for (const text of texts) if (!used.has(text.file)) skip(text.path, '어느 PDF의 소개인지 알 수 없습니다');
  return out;
}

/** An introduction file as the one-sentence introduction: all of it when it fits, else its first paragraph. */
export function introduction(text: string, max = 600): { text: string; cut: boolean } {
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, ' ').trim();
  if (clean.length <= max) return { text: clean, cut: false };
  const first = clean.split(/\n\s*\n/)[0].trim();
  return { text: first.slice(0, max).trim(), cut: true };
}

/** The series a file belongs to. What product.json says comes first; else a series whose every word is in the file name. Two that fit: none. */
export function seriesFor(name: string, info: Info | null, series: readonly { key: string; explanation: string | null }[]): { key: string | null; note: string } {
  if (info?.series) { const found = series.find((one) => one.key === info.series); return { key: found?.key ?? null, note: found ? '' : `등록 정보의 시리즈 ‘${info.series}’가 아직 없습니다.` }; }
  const words = name.normalize('NFC').toLowerCase().replace(/\.pdf$/i, '').split(/[^a-z0-9]+/).filter(Boolean), fits = series.filter((one) => one.key.split('-').every((part) => words.includes(part)));
  return fits.length === 1 ? { key: fits[0].key, note: '' } : { key: null, note: fits.length > 1 ? `맞는 시리즈가 ${fits.length}개라 고르지 않았습니다.` : '' };
}
export const volumeFor = (name: string, info: Info | null) => info?.volume ?? volumeOf(name);
