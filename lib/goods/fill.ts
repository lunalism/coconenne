// What a registration draft can take over by itself: from the information file, the series, the file name and the book, in that order. What the
// operator wrote, and what is stored, is never touched; where two sources disagree, both are named. Pure module.
import { str } from '../content/content.ts';
import { addressOf, freeAddress, introduce, languageNames, nameWords, settleOn, titlesFrom, type Cover, type Source } from './book.ts';
import { listNames, volumeFor, type Info } from './folder.ts';
import { itemKeyOk, pdfKey } from './keys.ts';
import { fieldOf, joinSeries, valueOf, write, type Code, type Entry } from './register.ts';
import { volumeKey, volumeOf } from './import.ts';

/** A question with its answers ready. `id`: what it is about. */
export type Ask = { id: 'language' | 'volume' | 'key'; text: string; choices: { label: string; value: string }[] };
export type Filled = { entry: Entry; warn: string[]; asks: Ask[] };
export type Mine = { key: string; name: string; explanation: Code | null; titles: Partial<Record<Code, string>>; content: { shared: Record<string, unknown> } } | null;
/** What was found in the book. */
export type Found = { cover: Cover; reader: Code | null; pages: number; paper: string };
const grounds = ['등록 정보', '시리즈', '파일 이름', 'PDF'] as const;
type Ground = (typeof grounds)[number];
const codes: Code[] = ['ko', 'en', 'ja'], isCode = (value: unknown): value is Code => value === 'ko' || value === 'en' || value === 'ja', naming = (code: unknown) => (isCode(code) ? languageNames[code] : String(code));

/** One field from one source: only into an empty field, or in the place of what a weaker source had put there. */
export function suggest(entry: Entry, id: string, value: string | null | undefined, from: Ground, code: Code = 'ko', weak = false): Entry {
  const field = fieldOf(id), name = field.spoken ? `${id}.${code}` : id, held = entry.auto?.[name], rank = weak ? 9 : grounds.indexOf(from), now = valueOf(entry, field, code);
  if (!value || entry.own[name] || (field.side === 'item' && (!entry.item || entry.item.stored)) || (field.side !== 'item' && entry.pdf.stored) || (field.id === 'row.key' && entry.item?.stored)) return entry;
  if ((Array.isArray(now) ? now.length : now !== null && now !== '') && (!held || rank > held.rank)) return entry;
  const next = write(entry, field, value, code);
  return { ...next, own: entry.own, auto: { ...entry.auto, [name]: { from, rank } } };
}
/** Another file is another book: what only the old one had said is taken back. */
export function forget(entry: Entry): Entry {
  let next = entry;
  for (const [name, { from }] of Object.entries(entry.auto ?? {})) if (from === 'PDF') { const [side, field, code] = name.split('.'), own = next.own; next = { ...write(next, fieldOf(`${side}.${field}`), '', (code as Code) ?? 'ko'), own }; }
  return next;
}
/** A name that is only the file's stands in the language of the book, never in another one. */
function moved(entry: Entry, to: string): Entry {
  let next = entry;
  for (const code of codes) { const name = `item.title.${code}`; if (!isCode(to) || code === to || !next.item || next.item.stored || next.own[name] || next.auto?.[name]?.rank !== 9) continue; const held = str(next.item.content[code]?.title), own = next.own; next = suggest({ ...write(next, fieldOf('item.title'), '', code), own }, 'item.title', held, '파일 이름', to, true); }
  return next;
}
function language(entry: Entry, sources: readonly Source<string>[]): { value: string | null; asks: Ask[] } {
  const { value, from, others } = settleOn(sources);
  if (!value || !others.length || entry.own['row.language'] || entry.pdf.stored) return { value, asks: [] };
  return { value, asks: [{ id: 'language', text: `해설 언어가 서로 다릅니다. ${from}: ${naming(value)}, ${others.map((one) => `${one.from}: ${naming(one.value)}`).join(', ')}. 지금은 ${naming(value)}로 넣었습니다.`, choices: [value, ...others.map((one) => one.value)].map((code) => ({ label: naming(code), value: code })) }] };
}
const shared = (mine: Mine, name: string) => str(mine?.content.shared[name] as string | null);

/** Before the file is opened. `texts`: the introductions beside it. */
export function fromNames(entry: Entry, { name, info, mine, texts = {}, spoken, categories = [] }: { name: string; info: Info | null; mine: Mine; texts?: Partial<Record<Code, string>>; spoken: { learning: Code | null; explanation: Code | null }; categories?: readonly { value: string; label: string }[] }): Filled {
  const warn: string[] = [], volume = volumeFor(name, info), inName = volumeOf(name);
  let next = joinSeries(entry, mine, volume);
  if (!next.item) return { entry: next, warn, asks: [] };
  const told = language(next, [{ value: info?.explanation, from: '등록 정보' }, { value: mine?.explanation, from: '시리즈' }, { value: spoken.explanation, from: '파일 이름' }]), asks = told.asks, learnt = settleOn([{ value: info?.learning, from: '등록 정보' }, { value: shared(mine, 'learning'), from: '시리즈' }, { value: spoken.learning, from: '파일 이름' }]);
  const by = (from: string): Ground => (grounds as readonly string[]).includes(from) ? from as Ground : 'PDF', from = by(settleOn([{ value: info?.explanation, from: '등록 정보' }, { value: mine?.explanation, from: '시리즈' }, { value: spoken.explanation, from: '파일 이름' }]).from), main = isCode(told.value) ? told.value : 'ko';
  if (told.value) { next = suggest({ ...next, language: next.own['row.language'] ? next.language : '' }, 'row.language', told.value, from); if (told.value !== mine?.explanation) next = suggest(next, 'item.explanation', told.value, from); }
  if (learnt.value && learnt.value !== shared(mine, 'learning')) next = suggest(next, 'item.learning', learnt.value, by(learnt.from));
  if (info?.volume && inName && info.volume !== inName) asks.push({ id: 'volume', text: `권 번호가 다릅니다. 등록 정보: ${info.volume}권, 파일 이름: ${inName}권. 지금은 ${info.volume}권으로 넣었습니다.`, choices: [info.volume, inName].map((n) => ({ label: `${n}권`, value: String(n) })) });
  if (info) {
    const put = (id: string, value: string | null | undefined, code: Code = 'ko') => { next = suggest(next, id, value, '등록 정보', code); };
    // A series would name every volume by its number; what was written for this very volume is better.
    for (const code of codes) { const title = info.titles[code] ?? (code === main ? info.title : null); if (title && !next.own[`item.title.${code}`]) { next = { ...next, item: { ...next.item!, content: { ...next.item!.content, [code]: { ...next.item!.content[code], title: null } } } }; put('item.title', title, code); } }
    for (const code of codes) { const under = info.subtitles[code], title = info.titles[code] ?? (code === main ? info.title : null) ?? ''; if (under && !title.includes(under)) put('item.subtitle', under, code); put('item.meta_title', info.metaTitle[code], code); put('item.meta_description', info.metaDescription[code], code); for (const list of listNames) put(`item.${list}`, info.lists[list]?.[code]?.join('\n'), code); }
    if (info.category && !mine) { const found = categories.find((one) => one.value === info.category || one.label === info.category); if (found) put('item.category', found.value); else warn.push(`등록 정보의 분류 ‘${info.category}’가 없어 비워 두었습니다`); }
    if (info.revision) put('pdf.memo', `개정: ${info.revision}`);
    if (info.cover && info.cover !== 1) warn.push(`표지는 1쪽이나 표지 그림 파일로만 만듭니다. 등록 정보의 ${info.cover}쪽은 쓰지 않았습니다`);
    if (info.type === 'diary') warn.push('등록 정보에는 다이어리로 적혀 있지만 파일 이름이 다이어리 형식이 아니라 교재로 넣었습니다');
  }
  for (const code of codes) next = suggest(next, 'item.summary', texts[code], '등록 정보', code);
  if (!mine) next = suggest(next, 'item.title', nameWords(name).join(' ').slice(0, 120), '파일 이름', main, true);
  next = suggest(next, 'row.key', info?.slug, '등록 정보');
  if (!next.key) { const line = info?.series && volume ? volumeKey(info.series, volume) : ''; next = suggest(next, 'row.key', line && itemKeyOk(line) ? line : addressOf(name, volume), line ? '등록 정보' : '파일 이름'); }
  return { entry: next, warn, asks };
}

/** After the cover and the headings were read. */
export function fromBook(entry: Entry, { info, mine, found, asks: before = [] }: { info: Info | null; mine: Mine; found: Found; asks?: readonly Ask[] }): Filled {
  const warn: string[] = [], asks = [...before], { cover } = found;
  if (!entry.item) return { entry, warn, asks };
  if (info?.total && info.total !== found.pages) warn.push(`등록 정보는 ${info.total}쪽인데 파일은 ${found.pages}쪽입니다. 파일의 쪽수를 넣었습니다`);
  if (info?.paper && found.paper && info.paper.toLowerCase() !== found.paper.toLowerCase()) warn.push(`등록 정보의 규격은 ${info.paper}인데 파일은 ${found.paper}입니다. 파일의 규격을 넣었습니다`);
  let next = entry; const inside = cover.explanation ?? found.reader;
  if (!next.language) { next = suggest(next, 'row.language', inside, 'PDF'); if (inside !== mine?.explanation) next = suggest(next, 'item.explanation', inside, 'PDF'); }
  else if (inside && inside !== next.language && isCode(next.language) && !next.own['row.language'] && !next.pdf.stored && !asks.some((one) => one.id === 'language')) asks.push({ id: 'language', text: `PDF 본문은 ${naming(inside)}로 해설한 책으로 보이는데 PDF 언어는 ${naming(next.language)}입니다.`, choices: [next.language, inside].map((code) => ({ label: naming(code), value: code })) });
  if (!next.language) asks.push({ id: 'language', text: 'PDF 언어를 알아내지 못했습니다. 해설이 쓰인 언어를 골라 주세요.', choices: codes.map((code) => ({ label: naming(code), value: code })) });
  if (!shared(mine, 'learning') && !str(next.item!.content.shared.learning)) next = suggest(next, 'item.learning', cover.learning, 'PDF');
  const volume = Number(next.item!.content.shared.volume ?? 0) || null;
  if (cover.volume && volume && cover.volume !== volume && !next.own['item.volume'] && !next.item!.stored && !asks.some((one) => one.id === 'volume')) asks.push({ id: 'volume', text: `표지에는 ${cover.volume}권으로 적혀 있는데 권 번호는 ${volume}권입니다.`, choices: [volume, cover.volume].map((n) => ({ label: `${n}권`, value: String(n) })) });
  if (!volume && cover.volume) next = suggest(next, 'item.volume', String(cover.volume), 'PDF');
  const main = isCode(next.language) ? next.language : null, titles = titlesFrom(cover, volume ?? cover.volume);
  if (main) next = moved(next, main);
  for (const code of codes) next = suggest(next, 'item.title', titles[code], 'PDF', code);
  if (main) {
    const title = str(next.item!.content[main]?.title), under = cover.subtitle;
    if (under?.code === main && !title.includes(under.text)) next = suggest(next, 'item.subtitle', under.text, 'PDF', main);
    next = suggest(next, 'item.summary', introduce(cover, { learning: str(next.item!.content.shared.learning) || shared(mine, 'learning') || null, explanation: main, pages: found.pages, paper: found.paper }), 'PDF', main);
  }
  return { entry: next, warn, asks };
}

/** Whether the address is somebody else's. Nothing is written over; another address is offered. */
export function clash(entry: Entry, items: ReadonlySet<string>, pdfs: ReadonlySet<string>, beside: readonly Entry[]): { warn: string | null; asks: Ask[] } {
  if (!entry.item || entry.item.stored || entry.pdf.stored || !entry.key) return { warn: null, asks: [] };
  const same = beside.find((one) => one.id !== entry.id && one.item && one.key === entry.key && one.language === entry.language), taken = (key: string) => items.has(key) || beside.some((one) => one.key === key);
  if (!items.has(entry.key) && !same) return { warn: null, asks: [] };
  const free = freeAddress(entry.key, taken), text = same && !items.has(entry.key) ? `‘${same.file}’과(와) 주소 이름이 같습니다.` : pdfs.has(pdfKey(entry.key, entry.language)) ? `‘${entry.key}’ 주소의 상품이 이미 있습니다. 개정판이면 교체하고, 다른 상품이면 주소를 바꿔 주세요.` : `‘${entry.key}’ 주소의 상품이 이미 있습니다. 덮어쓰지 않습니다.`;
  return { warn: null, asks: [{ id: 'key', text, choices: free ? [{ label: `주소를 ${free}(으)로 바꾸기`, value: free }] : [] }] };
}
/** The operator's answer: from then on it is theirs. */
export function answer(entry: Entry, ask: Ask, value: string, mine: Mine): Entry {
  if (ask.id === 'key') return write(entry, fieldOf('row.key'), value, 'ko');
  if (ask.id === 'volume') { const next = write(entry, fieldOf('item.volume'), value, 'ko'); return entry.auto?.['item.volume'] || !mine ? renumber(next, Number(value)) : joinSeries(next, mine, Number(value)); }
  const next = write(entry, fieldOf('row.language'), value, 'ko'), own = next.item && !next.item.stored ? write(next, fieldOf('item.explanation'), value === mine?.explanation ? '' : value, 'ko') : next;
  return moved(own, value);
}
/** Names and the address that were made with the old number. */
function renumber(entry: Entry, volume: number): Entry {
  const two = String(volume).padStart(2, '0'); let next = entry;
  if (!entry.own['row.key'] && /-\d{2}$/.test(entry.key)) next = { ...next, key: entry.key.replace(/\d{2}$/, two) };
  for (const code of codes) if (!entry.own[`item.title.${code}`] && entry.auto?.[`item.title.${code}`] && next.item) { const now = str(next.item.content[code]?.title), title = now.replace(/(Vol\. ?)\d+/, `$1${two}`).replace(/\d+권/, `${volume}권`); if (title !== now) next = { ...next, item: { ...next.item, content: { ...next.item.content, [code]: { ...next.item.content[code], title } } } }; }
  return next;
}
