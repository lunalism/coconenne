// What a folder from the workshop holds: the PDFs to sell, a product.json beside them, introductions and a cover. Pure module: it looks at
// names and at the text of product.json alone. Everything found is a suggestion; nothing here publishes, prices or sends anything.
import { volumeOf } from './import.ts';

export type Code = 'ko' | 'en' | 'ja';
export type Info = { file: string | null; series: string | null; volume: number | null; type: string | null; title: string | null; titles: Partial<Record<Code, string>>; learning: string | null; explanation: string | null; pages: number[];
  /** Address of the product, its shelf section, and words by language: all optional, all only a draft. */ slug: string | null; category: string | null; subtitles: Partial<Record<Code, string>>; metaTitle: Partial<Record<Code, string>>; metaDescription: Partial<Record<Code, string>>; lists: Partial<Record<ListName, Partial<Record<Code, string[]>>>>; notes: Record<number, Partial<Record<Code, string>>>;
  /** What the maker counted. The file itself is right; a difference is said. */ cover: number | null; total: number | null; paper: string | null; revision: string | null };
export const listNames = ['learners', 'goals', 'features', 'contents', 'steps', 'faq'] as const;
export type ListName = (typeof listNames)[number];
export const blankInfo: Info = { file: null, series: null, volume: null, type: null, title: null, titles: {}, learning: null, explanation: null, pages: [], slug: null, category: null, subtitles: {}, metaTitle: {}, metaDescription: {}, lists: {}, notes: {}, cover: null, total: null, paper: null, revision: null };
/** What schemaVersion 1 knows. */
const fields = ['$schema', 'schemaVersion', 'file', 'productType', 'series', 'volume', 'slug', 'category', 'learningLanguage', 'explanationLanguage', 'title', 'titles', 'subtitles', 'previewPages', 'pageNotes', 'coverPage', 'pageCount', 'paper', 'revision', 'searchTitles', 'searchDescriptions', ...listNames];
/** Decisions of the operator: a file never takes one, whatever it says. */
const operators = /^(price.*|.*price|currency|sale.*|gumroad.*|booth.*|.*url|status|state|publish.*|public|visible|visibility|shown|free|original.*|final.*|licen[cs]e.*|approved|planned.*|schedule.*)$/i;
export type Found<F> = { file: F; path: string };
export type Book<F> = Found<F> & { info: Info | null; texts: Partial<Record<Code, F>>; cover: Found<F> | null; /** More than one could belong to it: nothing is chosen. */ unclear: string[] };
export type Folder<F> = { books: Book<F>[]; sheets: Found<F>[]; skipped: { path: string; why: string }[]; problems: string[] };

const base = (path: string) => path.split('/').at(-1)!, folder = (path: string) => path.split('/').slice(0, -1).join('/'), codes = { KO: 'ko', KR: 'ko', EN: 'en', JA: 'ja', JP: 'ja' } as const;
const languages = ['ko', 'en', 'ja', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'vi', 'th', 'id'];
const source = (path: string) => path.split('/').slice(0, -1).some((part, depth) => /^(source|sources|src|원본|제작\s*원본|작업\s*파일|work)$/i.test(part.normalize('NFC')) || (depth > 0 && /^(production|qa|review|archive|backup|old|drafts?|제작|제작용|검수|검토|검토용|백업|이전|보관)$/i.test(part.normalize('NFC'))));

/** A field that is wrong is left out and named; the others are used. `notes`: what was read and is not used here. */
export function readInfo(text: string, path: string): { infos: Info[]; problems: string[]; notes: string[] } {
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return { infos: [], notes: [], problems: [`${path}: JSON 형식이 아니어서 읽지 않았습니다. PDF는 그대로 등록할 수 있습니다.`] }; }
  const problems: string[] = [], notes: string[] = [], infos: Info[] = [];
  for (const one of Array.isArray(raw) ? raw.slice(0, 100) : [raw]) {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) { problems.push(`${path}: 상품 정보가 아닙니다.`); continue; }
    const data = one as Record<string, unknown>, bad = (name: string) => { problems.push(`${path}: ${name} 값을 읽지 못해 비워 두었습니다.`); return null; };
    if (data.schemaVersion !== undefined && data.schemaVersion !== 1) problems.push(`${path}: 모르는 형식 버전(${String(data.schemaVersion).slice(0, 12)})입니다. 아는 항목만 읽었습니다.`);
    const word = (name: string, test: (value: string) => boolean = (value) => value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value)) => { const value = data[name]; return value === undefined || value === null || value === '' ? null : typeof value === 'string' && test(value.trim()) ? value.trim() : bad(name); };
    const count = (name: string, most: number) => { const value = data[name]; return value === undefined || value === null ? null : Number.isInteger(value) && (value as number) > 0 && (value as number) < most ? value as number : bad(name); };
    /** { "ja": … }: one that is wrong is named with its language. */
    const byLanguage = <T,>(value: unknown, name: string, read: (value: unknown) => T | null): Partial<Record<Code, T>> => {
      const out: Partial<Record<Code, T>> = {};
      if (value === undefined || value === null) return out;
      if (typeof value !== 'object' || Array.isArray(value)) { bad(name); return out; }
      for (const [code, each] of Object.entries(value)) { if (each === null || each === '') continue; const good = code === 'ko' || code === 'en' || code === 'ja' ? read(each) : null; if (good === null) bad(`${name}.${code.slice(0, 12)}`); else out[code as Code] = good; }
      return out;
    };
    const line = (most: number) => (value: unknown) => (typeof value === 'string' && value.trim() && value.trim().length <= most && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null), lines = (value: unknown) => (Array.isArray(value) && value.length <= 40 && value.every((each) => line(500)(each)) ? value.map((each) => String(each).trim()) : null);
    const pages = data.previewPages, lists: Info['lists'] = {}, captions: Info['notes'] = {};
    for (const name of listNames) { const found = byLanguage(data[name], name, lines); if (Object.keys(found).length) lists[name] = found; }
    if (typeof data.pageNotes === 'object' && data.pageNotes !== null && !Array.isArray(data.pageNotes)) { for (const [page, said] of Object.entries(data.pageNotes)) if (/^[1-9]\d{0,3}$/.test(page)) captions[Number(page)] = byLanguage(said, `pageNotes.${page}`, line(500)); else bad(`pageNotes.${page.slice(0, 12)}`); } else if (data.pageNotes !== undefined && data.pageNotes !== null) bad('pageNotes');
    const own = Object.keys(data).filter((name) => operators.test(name)), strange = Object.keys(data).filter((name) => !fields.includes(name) && !own.includes(name)).map((name) => name.slice(0, 40));
    if (own.length) notes.push(`${path}: ${own.join(', ')}은(는) 파일에서 가져오지 않습니다. 가격, 판매, 공개와 확인 표시는 직접 정합니다.`);
    if (strange.length) notes.push(`${path}: 쓰지 않는 항목입니다 (${strange.slice(0, 8).join(', ')}).`);
    infos.push({ file: word('file'), series: word('series', (value) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 60), type: word('productType', (value) => ['workbook', 'diary'].includes(value)), title: word('title'), titles: byLanguage(data.titles, 'titles', line(120)), volume: count('volume', 1000),
      slug: word('slug', (value) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length <= 60), category: word('category', (value) => value.length <= 60), subtitles: byLanguage(data.subtitles, 'subtitles', line(120)), metaTitle: byLanguage(data.searchTitles, 'searchTitles', line(90)), metaDescription: byLanguage(data.searchDescriptions, 'searchDescriptions', line(200)), lists, notes: captions,
      cover: count('coverPage', 10_000), total: count('pageCount', 10_000), paper: word('paper', (value) => value.length <= 40), revision: word('revision'),
      learning: word('learningLanguage', (value) => languages.includes(value)), explanation: word('explanationLanguage', (value) => ['ko', 'en', 'ja'].includes(value)),
      pages: pages === undefined || pages === null ? [] : Array.isArray(pages) && pages.length <= 60 && pages.every((page) => Number.isInteger(page) && page > 0 && page < 10_000) ? [...new Set(pages as number[])] : bad('previewPages') ?? [] });
  }
  return { infos, problems, notes };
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
  out.books.sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true })); // volume 2 before volume 10, whatever order the browser gives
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
