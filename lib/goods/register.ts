// One product and one file of it while they are written in Studio → 상품 등록. The four ways of editing show the same entry through the same
// fields. Pure module: what is stored, compared and still missing is decided here, and tested without a browser.
import { blankContent, problem, sparse, str, type Content, type GoodsKind, type Part, type Value } from '../content/content.ts';
import { fieldsOf, goodsLanguages } from '../content/fields.ts';
import { checkOfferUrl, urlProblems } from '../commerce/offers.ts';
import { goodsMissing, missingWords } from './check.ts';
import { cents, dollars, volumeKey } from './import.ts';
import { isDiaryEdition, itemKeyOk, pdfKey } from './keys.ts';

export type Code = 'ko' | 'en' | 'ja';
export const codeNames: Record<Code, string> = { ko: '한국어', en: '영어', ja: '일본어' };
/** One stored entry as the server tells it. */
export type Held = { kind: GoodsKind; key: string; content: Content; draft: { id: string; revision: number } | null; /** A planned publication: it cannot be changed here. */ planned: boolean; live: boolean; shown: string; same?: boolean };
/** One public page: its picture is stored already, or still has to be drawn from the PDF. */
export type PageRow = { page: number; media: string | null; text: Record<Code, string> };
export type Side = { content: Content; stored: boolean; draft: Held['draft']; planned: boolean; live: boolean; /** What the database held when it was last read, in one fixed form. */ saved: string };
export type Entry = { id: string; /** The address of the product, or the diary that gets another language. */ key: string; language: string; /** Null for a diary: its product exists. */ item: Side | null; pdf: Side; pages: PageRow[];
  /** What was typed into a number field, as long as it is no number. */ raw: Record<string, string>; /** Fields the operator wrote; a file never changes them. */ own: Record<string, true>; /** Fields that were filled in for the operator, and from where. Writing in one makes it the operator's. */ auto?: Record<string, { from: string; rank: number }>; file: string; cover: 'pdf' | 'file' | null };

const ordered = (value: unknown): unknown => (Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, one]) => [key, ordered(one)])) : value);
/** The stored shape of a content, in one order of keys, without the marks of checked translations. The operator's own records count. */
export const shape = (kind: GoodsKind, content: Content) => JSON.stringify(ordered(sparse(fieldsOf(kind), blankContent, { ...content, checked: without(content.checked ?? {}, ['en', 'ja']) })));
const emptyText = (): Record<Code, string> => ({ ko: '|', en: '|', ja: '|' });
const side = (kind: GoodsKind, held?: Held | null, fresh: Content = { shared: {}, ko: {}, en: {}, ja: {} }): Side => (held ? { content: held.content, stored: true, draft: held.draft, planned: held.planned, live: held.live, saved: shape(kind, held.content) } : { content: fresh, stored: false, draft: null, planned: false, live: false, saved: '' });

const words = (content: Content, name: string) => Object.fromEntries((['ko', 'en', 'ja'] as const).map((code) => [code, (content[code]?.[name] ?? []) as readonly string[]])) as Record<Code, readonly string[]>;
export function pagesOf(content: Content): PageRow[] {
  const media = (content.shared.page_media ?? []) as readonly string[], numbers = (content.shared.page_numbers ?? []) as readonly string[], text = words(content, 'page_text');
  return media.map((id, at) => ({ page: Number(numbers[at] ?? 0) || 0, media: id, text: { ko: text.ko[at] ?? '|', en: text.en[at] ?? '|', ja: text.ja[at] ?? '|' } }));
}
export function newEntry(id: string, more: Partial<Entry> = {}): Entry {
  return { id, key: '', language: 'ko', item: side('item'), pdf: side('pdf', null, { shared: { sale_state: 'preparing', currency: 'USD' }, ko: {}, en: {}, ja: {} }), pages: [], raw: {}, own: {}, file: '', cover: null, ...more };
}
/** What is stored, opened again. A product without a file yet gets an unwritten one in the language that explains it. */
export function heldEntry(id: string, item: Held | null, pdf: Held | null, key: string, language: string): Entry {
  const file = side('pdf', pdf, { shared: { sale_state: 'preparing', currency: 'USD' }, ko: {}, en: {}, ja: {} });
  return { ...newEntry(id), key, language, item: item ? side('item', item) : isDiaryEdition(key) ? null : side('item'), pdf: file, pages: pagesOf(file.content), file: str(file.content.shared.source_name) };
}
const without = (fields: Content['shared'], names: readonly string[]) => Object.fromEntries(Object.entries(fields).filter(([name]) => !names.includes(name)));
/** A new product from an old one: its words and its place. Its address, file, pictures, sales address, checks and plans stay with the old one. */
export function copyOf(id: string, from: Entry): Entry {
  const bare = (content: Content, names: readonly string[]): Content => ({ shared: without(content.shared, names), ko: { ...content.ko }, en: { ...content.en }, ja: { ...content.ja }, checked: without(content.checked ?? {}, [...names, 'en', 'ja']) });
  const file = bare(from.pdf.content, ['page_media', 'page_numbers', 'pages', 'paper', 'sale_url', 'booth_url', 'sale_ok', 'sale_seen', 'original_ok', 'licence_ok', 'source_name', 'source_sha256', 'memo', 'colour']);
  for (const code of ['ko', 'en', 'ja'] as const) delete (file[code] as Record<string, Value>).page_text;
  return { ...newEntry(id), language: from.language, item: side('item', null, from.item ? bare(from.item.content, ['cover_media', 'video_media', 'video_poster_media', 'volume', 'related', 'sort']) : undefined), pdf: side('pdf', null, { ...file, shared: { ...file.shared, sale_state: 'preparing' } }) };
}

export type FieldDef = { id: string; label: string; step: number; side: 'item' | 'pdf' | 'row'; name: string; /** Written once per language. */ spoken?: boolean; kind: 'text' | 'long' | 'lines' | 'select' | 'switch' | 'money' | 'number'; help?: string; wide?: boolean; /** Only for a product, a learning book or a diary. */ only?: 'book' | 'diary' };
export const steps = ['기본 정보', '상품 설명', 'PDF 및 이미지', '판본 및 옵션', '판매처 및 가격', '검색 및 공유', '공개 설정', '최종 검수'] as const;
const d = (step: number, where: FieldDef['side'], name: string, label: string, kind: FieldDef['kind'] = 'text', more: Partial<FieldDef> = {}): FieldDef => ({ id: `${where}.${name}`, step, side: where, name, label, kind, ...more });
const said = { spoken: true } as const, wide = { wide: true } as const, book = { only: 'book' } as const;
export const fieldDefs: readonly FieldDef[] = [
  d(0, 'item', 'title', '상품명', 'text', { ...said, ...wide, ...book }), d(0, 'item', 'collection', '시리즈', 'select', { ...book, help: '시리즈의 분류와 언어를 따릅니다.' }), d(0, 'item', 'volume', '권 번호', 'number', book), d(0, 'item', 'category', '상품 분류', 'select', { ...book, help: '비우면 시리즈의 분류를 씁니다.' }),
  d(0, 'row', 'key', '주소 이름', 'text', { help: '영문 소문자, 숫자, -. 저장한 뒤에는 바꿀 수 없습니다.' }), d(0, 'item', 'learning', '학습 언어', 'select', { ...book, help: '비우면 시리즈를 따릅니다.' }), d(0, 'item', 'explanation', '해설 언어', 'select', { ...book, help: '이 언어의 홈페이지에만 진열됩니다.' }), d(0, 'item', 'free', '무료 상품', 'switch', book),
  d(1, 'item', 'subtitle', '부제', 'text', { ...said, ...wide, ...book }), d(1, 'item', 'summary', '한 문장 소개', 'long', { ...said, ...wide, ...book }), d(1, 'item', 'learners', '추천 대상', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩' }), d(1, 'item', 'goals', '학습 목표', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩' }),
  d(1, 'item', 'features', '핵심 특징', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩, 제목|설명' }), d(1, 'item', 'contents', '목차와 구성', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩, 제목|설명' }), d(1, 'item', 'steps', '하루 학습 방법', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩, 제목|설명' }), d(1, 'item', 'faq', '자주 묻는 질문', 'lines', { ...said, ...wide, ...book, help: '한 줄에 하나씩, 질문|답' }),
  d(3, 'row', 'language', 'PDF 언어', 'select', { help: '파일에 적힌 언어입니다. 저장한 뒤에는 바꿀 수 없습니다.' }), d(3, 'pdf', 'paper', '규격'), d(3, 'pdf', 'pages', '전체 쪽 수', 'number', { help: 'PDF를 넣으면 파일에서 읽습니다.' }), d(3, 'pdf', 'all_colours', '한 번 구매하면 모든 색상 제공', 'switch', { only: 'diary' }), d(3, 'pdf', 'colour', '미리보기에 쓴 색상', 'select', { only: 'diary' }),
  d(4, 'pdf', 'sale_state', '판매 상태', 'select'), d(4, 'pdf', 'price_minor', 'Gumroad 가격 (USD)', 'money', { help: '무료는 0. 비우면 가격 없음입니다.' }), d(4, 'pdf', 'sale_url', 'Gumroad 구매 주소', 'text', { ...wide, help: '옵션이 있으면 ?variant=옵션이름 까지 붙입니다.' }),
  d(4, 'pdf', 'booth_price', 'BOOTH 가격 (JPY)', 'number', { help: '기록만 합니다.' }), d(4, 'pdf', 'booth_url', 'BOOTH 상품 주소', 'text', { help: '기록만 합니다. 홈페이지 버튼은 아직 없습니다.' }),
  d(5, 'item', 'meta_title', '검색 제목', 'text', { ...said, ...wide, ...book }), d(5, 'item', 'meta_description', '검색 설명', 'long', { ...said, ...wide, ...book }),
  d(6, 'pdf', 'original_ok', '판매처에 올린 최종 PDF에서 고른 내지입니다', 'switch', wide), d(6, 'pdf', 'licence_ok', '이용 조건(라이선스)이 이 상품에도 맞습니다', 'switch', wide), d(6, 'pdf', 'sale_ok', '구매 주소를 직접 열어 상품과 가격을 확인했습니다', 'switch', wide), d(6, 'pdf', 'memo', '메모 (방문자에게 보이지 않음)', 'long', wide)];
export const fieldOf = (id: string) => fieldDefs.find((field) => field.id === id)!;
export const isDiary = (entry: Entry) => entry.item === null;
export const shownFields = (entry: Entry, step: number) => fieldDefs.filter((field) => field.step === step && (!field.only || (field.only === 'diary') === isDiary(entry)));
const stored = (field: FieldDef) => (field.side === 'row' ? undefined : fieldsOf(field.side).find((one) => one.key === field.name));

const partOf = (field: { side?: string; name?: string; spoken?: boolean; inner?: boolean }, code: Code = 'ko'): Part => (field.spoken ? code : field.inner || (field.side && field.side !== 'row' && fieldsOf(field.side as 'item' | 'pdf').find((one) => one.key === field.name)?.inner) ? 'checked' : 'shared');

export type Options = { series: { value: string; label: string }[]; categories: { value: string; label: string }[] };
export function optionsOf(field: FieldDef, options: Options): { value: string; label: string }[] {
  if (field.id === 'item.collection') return options.series;
  if (field.id === 'item.category') return options.categories;
  if (field.id === 'row.language') return goodsLanguages.map(({ value, label }) => ({ value, label }));
  return [...(stored(field)?.options ?? [])];
}
export function valueOf(entry: Entry, field: FieldDef, code: Code): Value {
  if (field.side === 'row') return field.name === 'key' ? entry.key : entry.language;
  return entry[field.side]?.content[partOf(field, code)]?.[field.name] ?? null;
}
/** What stands in the field while it is written. */
export function textOf(entry: Entry, field: FieldDef, code: Code): string {
  const value = valueOf(entry, field, code);
  return entry.raw[field.id] ?? (field.kind === 'money' ? (typeof value === 'number' ? dollars(value) : '') : Array.isArray(value) ? value.join('\n') : str(value));
}
const put = (entry: Entry, where: 'item' | 'pdf', part: Part, values: Record<string, Value>): Entry => { const own = entry[where]; return own ? { ...entry, [where]: { ...own, content: { ...own.content, [part]: { ...own.content[part], ...values } } } } : entry; };
/** The checks that were given for another address, price or file do not stand for this one. */
const unproved = (entry: Entry, names: readonly string[]) => names.reduce((next, name) => put(next, 'pdf', partOf(fieldsOf('pdf').find((one) => one.key === name)!), { [name]: null }), entry);
export function write(entry: Entry, field: FieldDef, text: string | boolean, code: Code, today = ''): Entry {
  const name = field.spoken ? `${field.id}.${code}` : field.id, { [name]: _filled, ...auto } = entry.auto ?? {}, own = { ...entry, auto, own: { ...entry.own, [name]: true as const } };
  if (field.side === 'row') return field.name === 'key' ? (entry.item?.stored || entry.pdf.stored ? entry : { ...own, key: String(text).trim().toLowerCase() }) : entry.pdf.stored ? entry : { ...own, language: String(text) };
  if (typeof text === 'boolean') { const next = put(own, field.side, 'shared', { [field.name]: text }); return field.name === 'sale_ok' ? put(next, 'pdf', 'checked', { sale_seen: text && today ? today : null }) : next; }
  const { [field.id]: _, ...raw } = own.raw;
  let next: Entry;
  if (field.kind === 'money' || field.kind === 'number') { const value = field.kind === 'money' ? cents(text) : /^\d{1,6}$/.test(text.trim()) ? Number(text.trim()) : null; next = put({ ...own, raw: text ? { ...raw, [field.id]: text } : raw }, field.side, partOf(field), { [field.name]: text.trim() ? value : null }); }
  else next = put({ ...own, raw }, field.side, partOf(field, code), { [field.name]: field.kind === 'lines' ? (text ? text.split('\n') : []) : text || null });
  if ((field.id === 'pdf.sale_url' || field.id === 'pdf.price_minor') && valueOf(next, field, code) !== valueOf(entry, field, code)) next = unproved(next, ['sale_ok', 'sale_seen']);
  return next;
}
/** A cell of a sheet: the words or the value of a choice. Unknown words change nothing. */
export function paste(entry: Entry, field: FieldDef, text: string, code: Code, options: Options): Entry {
  const clean = text.trim();
  if (field.kind === 'select') { const found = optionsOf(field, options).find((one) => one.label === clean || one.value === clean); return found ? write(entry, field, found.value, code) : entry; }
  return field.kind === 'switch' ? entry : write(entry, field, field.kind === 'money' ? clean.replace(/^\$\s*/, '') : clean, code);
}

export type Problem = { id: string; step: number; text: string };
/** What cannot be stored as it is written. A draft may lack anything else. */
export function wrongs(entry: Entry): Problem[] {
  const out: Problem[] = [];
  if (!(isDiary(entry) ? isDiaryEdition(entry.key) : itemKeyOk(entry.key))) out.push({ id: 'row.key', step: 0, text: entry.key ? '영문 소문자, 숫자, - 로 씁니다. 기존 상품이 쓰는 이름은 쓸 수 없습니다.' : '주소 이름을 써 주세요.' });
  if (!goodsLanguages.some((one) => one.value === entry.language)) out.push({ id: 'row.language', step: 3, text: 'PDF 언어를 골라 주세요.' });
  for (const field of fieldDefs) {
    const rule = stored(field);
    if (!rule || (field.side === 'item' && !entry.item)) continue;
    for (const code of field.spoken ? (['ko', 'en', 'ja'] as const) : (['ko'] as const)) { const value = valueOf(entry, field, code), text = entry.raw[field.id]?.trim() && value === null ? (field.kind === 'money' ? '3.99처럼 써 주세요.' : '숫자만 써 주세요.') : problem(rule, Array.isArray(value) ? value.filter((line) => line.trim()) : value); if (text) out.push({ id: field.id, step: field.step, text: field.spoken ? `${codeNames[code]}: ${text}` : text }); }
  }
  const booth = str(entry.pdf.content.checked?.booth_url);
  if (booth && !/^https:\/\/([a-z0-9-]+\.)?booth\.pm\/([a-z]{2}(-[a-z]{2})?\/)?items\/\d+$/.test(booth)) out.push({ id: 'pdf.booth_url', step: 4, text: 'BOOTH 상품 주소가 아닙니다. https://이름.booth.pm/items/숫자 처럼 생겼습니다.' });
  const sale = str(entry.pdf.content.shared.sale_url), checked = sale ? checkOfferUrl('gumroad', sale) : null;
  if (checked && !checked.ok) out.push({ id: 'pdf.sale_url', step: 4, text: urlProblems[checked.problem] });
  const pages = Number(entry.pdf.content.shared.pages ?? 0);
  if (pages && entry.pages.some((row) => row.page > pages)) out.push({ id: 'pages', step: 2, text: `전체 ${pages}쪽보다 큰 쪽 번호가 있습니다.` });
  return out;
}
const home: Record<string, [string, number]> = { key: ['row.key', 0], collection: ['item.collection', 0], category: ['item.category', 0], text: ['item.summary', 1], cover: ['cover', 2], preview: ['pages', 2], page_numbers: ['pages', 2], pages: ['pdf.pages', 2], sale_url: ['pdf.sale_url', 4], price: ['pdf.price_minor', 4], sale_state: ['pdf.sale_state', 4], sale_ok: ['pdf.sale_ok', 6], original: ['pdf.original_ok', 6], licence: ['pdf.licence_ok', 6] };
/** What is missing before visitors may see it, by the same rule as the database, with the place where it is written. */
export function gaps(entry: Entry, series: (key: string) => Content | null): Problem[] {
  const around = { series, item: () => true }, whole = contentsOf(entry, () => 'pending', true), item = whole.item ? goodsMissing('item', entry.key || 'x', whole.item, around) : [], pdf = goodsMissing('pdf', pdfKey(entry.key || 'x', entry.language), whole.pdf, around);
  return [...new Set([...item, ...pdf])].map((code) => ({ id: home[code]?.[0] ?? 'row.key', step: home[code]?.[1] ?? 0, text: missingWords[code] ?? code }));
}
/** Languages whose introduction is asked for. */
export const spokenIn = (entry: Entry, series: (key: string) => Content | null): Code[] => { if (!entry.item) return []; const own = str(entry.item.content.shared.explanation) || str(series(str(entry.item.content.shared.collection))?.shared.explanation); return own === 'ko' || own === 'en' || own === 'ja' ? [own] : ['ko', 'en', 'ja']; };

/** What is sent: the pages as the three lists the site reads. `picture` names the stored picture of a page that is new. */
export function contentsOf(entry: Entry, picture: (page: number) => string | null, pendingCover = false): { item: Content | null; pdf: Content } {
  const tidy = (content: Content): Content => Object.fromEntries(Object.entries(content).map(([part, fields]) => [part, Object.fromEntries(Object.entries(fields ?? {}).map(([name, value]) => [name, Array.isArray(value) && name !== 'page_text' ? value.filter((line) => line.trim()) : value]))])) as Content;
  const shown = entry.pages.flatMap((row) => { const media = row.media ?? picture(row.page); return media ? [{ ...row, media }] : []; }), spoken = (code: Code) => ({ ...entry.pdf.content[code], page_text: shown.some((row) => row.text[code].replace('|', '').trim()) ? shown.map((row) => row.text[code] || '|') : [] });
  const pdf = tidy({ ...entry.pdf.content, shared: { ...entry.pdf.content.shared, page_media: shown.map((row) => row.media), page_numbers: shown.map((row) => String(row.page)) }, ko: spoken('ko'), en: spoken('en'), ja: spoken('ja') });
  const cover = entry.item && entry.cover ? picture(entry.cover === 'file' ? 0 : 1) ?? (pendingCover ? 'pending' : null) : null;
  return { item: entry.item ? tidy(cover ? { ...entry.item.content, shared: { ...entry.item.content.shared, cover_media: cover } } : entry.item.content) : null, pdf };
}
/** Pictures that have to be drawn before it can be stored: 0 stands for a cover from its own file. */
export const wanted = (entry: Entry): number[] => [...new Set([...(entry.item && entry.cover ? [entry.cover === 'file' ? 0 : 1] : []), ...entry.pages.filter((row) => !row.media).map((row) => row.page)])];
export const changed = (entry: Entry): { item: boolean; pdf: boolean } => { const now = contentsOf(entry, (page) => `new-${page}`); return { item: !!now.item && (!entry.item!.stored || shape('item', now.item) !== entry.item!.saved), pdf: !entry.pdf.stored || shape('pdf', now.pdf) !== entry.pdf.saved }; };
export const isChanged = (entry: Entry) => { const now = changed(entry); return now.item || now.pdf; };

/** Another file for the same product: nothing that was approved for the old one is kept. The same file again changes nothing. */
export function otherFile(entry: Entry, file: { name: string; sha: string; pages: number; paper: string }, suggested: readonly number[]): { entry: Entry; same: boolean } {
  const before = str(entry.pdf.content.shared.source_sha256), same = before === file.sha;
  if (same) return { entry: { ...entry, file: file.name }, same };
  const facts = put({ ...entry, file: file.name, raw: Object.fromEntries(Object.entries(entry.raw).filter(([id]) => id !== 'pdf.pages')) }, 'pdf', 'shared', { pages: file.pages, paper: file.paper, source_name: file.name.slice(0, 200), source_sha256: file.sha });
  return { entry: { ...(before ? unproved(facts, ['original_ok', 'sale_ok', 'sale_seen']) : facts), cover: entry.item ? 'pdf' : null, pages: suggested.filter((page) => page <= file.pages).map((page) => ({ page, media: null, text: emptyText() })) }, same };
}
export const addPage = (entry: Entry, page: number): Entry => (entry.pages.some((row) => row.page === page) ? { ...entry, pages: entry.pages.filter((row) => row.page !== page) } : { ...entry, pages: [...entry.pages, { page, media: null, text: emptyText() }] });
export const movePage = (entry: Entry, at: number, by: number): Entry => { const pages = [...entry.pages], to = at + by; if (to < 0 || to >= pages.length) return entry; const [row] = pages.splice(at, 1); pages.splice(to, 0, row); return { ...entry, pages }; };

/** The fields a series decides, as long as the operator wrote nothing else. */
export function joinSeries(entry: Entry, series: { key: string; titles: Partial<Record<Code, string>>; name: string; explanation: Code | null } | null, volume: number | null): Entry {
  if (!entry.item) return entry;
  const free = (id: string) => !entry.own[id];
  let next = put(entry, 'item', 'shared', { ...(free('item.collection') ? { collection: series?.key ?? null } : {}), ...(free('item.volume') ? { volume } : {}) });
  if (series && volume && free('row.key') && !entry.item.stored && !entry.pdf.stored) next = { ...next, key: volumeKey(series.key, volume) };
  if (series?.explanation && free('row.language') && !entry.auto?.['row.language'] && !entry.pdf.stored) next = { ...next, language: series.explanation };
  if (series && volume) for (const code of ['ko', 'en', 'ja'] as const) { const title = series.titles[code] ?? (code === 'ko' ? series.name : ''); if (title && free(`item.title.${code}`) && !str(next.item!.content[code]?.title)) next = put(next, 'item', code, { title: code === 'ko' ? `${title} ${volume}권` : code === 'en' ? `${title} Volume ${volume}` : `${title} 第${volume}巻` }); }
  return next;
}

/** The operator puts it into another series: what was filled in for the former place gives way. */
export function chooseSeries(entry: Entry, series: Parameters<typeof joinSeries>[1], volume: number | null): Entry {
  const { 'row.language': _a, 'item.learning': learning, 'item.explanation': explanation, ...auto } = entry.auto ?? {};
  return joinSeries(series ? { ...put(entry, 'item', 'shared', { ...(learning ? { learning: null } : {}), ...(explanation ? { explanation: null } : {}) }), auto } : entry, series, volume);
}

/** After an attempt to store: what the database holds now, beside what was sent. */
export type Verdict = 'saved' | 'partial' | 'none' | 'conflict' | 'unknown';
export function verdictOf(sent: { item: string | null; pdf: string | null }, found: { item: string | null; pdf: string | null } | null, before: { item: string; pdf: string }): Verdict {
  if (!found) return 'unknown';
  const sides = (['item', 'pdf'] as const).filter((name) => sent[name] !== null), good = sides.filter((name) => found[name] === sent[name]);
  if (good.length === sides.length) return 'saved';
  if (sides.some((name) => found[name] !== sent[name] && found[name] !== null && found[name] !== before[name])) return 'conflict';
  return good.length ? 'partial' : 'none';
}
/** The stored state taken over after a successful attempt; what was typed meanwhile stays and counts as changed. */
export function settle(entry: Entry, held: { item: Held | null; pdf: Held | null }, pictures: ReadonlyMap<number, string>): Entry {
  const take = (kind: 'item' | 'pdf', own: Side, now: Held | null): Side => (now ? { ...own, stored: true, draft: now.draft, planned: now.planned, live: now.live, saved: shape(kind, now.content) } : own);
  const pages = entry.pages.map((row) => (row.media || !pictures.get(row.page) ? row : { ...row, media: pictures.get(row.page)! })), cover = entry.cover ? pictures.get(entry.cover === 'file' ? 0 : 1) : undefined;
  const next: Entry = { ...entry, pages, item: entry.item && take('item', entry.item, held.item), pdf: take('pdf', entry.pdf, held.pdf) };
  return cover ? { ...put(next, 'item', 'shared', { cover_media: cover }), cover: null } : next;
}
