// Studio → 상품 등록 as lines, for the page and for the check on the server before a publication: both say the same about what goes
// public with what. Pure module.
import { itemStatus, type StudioItem } from '../admin/content.ts';
import { studioGoodsPath } from '../admin/paths.ts';
import { list, str, type Content, type GoodsKind } from '../content/content.ts';
import { languageName, pdfRef } from './keys.ts';

export type BoardLine = { kind: GoodsKind; key: string; name: string; note: string; href: string; status: string; open: { id: string; revision: number } | null; missing: string; /** Drafts that must go public with it. */ needs: readonly string[];
  /** For the confirmation: the volume, the language of the file and the price that visitors will see. */ volume: string; edition: string; price: string; /** The version visitors see now. */ live: string | null; /** Not taken back. */ shown: boolean; indent?: boolean };
export type BoardGroup = { title: string; lines: BoardLine[] };
export type GoodsRows = Record<GoodsKind, StudioItem[]>;

export const latestOf = (item: StudioItem): Content => (item.open_content ?? item.content ?? { shared: {}, ko: {} }) as Content;
export const nameOf = (item: StudioItem) => { const content = latestOf(item); return str(content.ko.title) || str(content.en?.title) || str(content.ja?.title) || item.key; };
export const lineName = (line: Pick<BoardLine, 'kind' | 'key'>) => `${line.kind}/${line.key}`;
const priceOf = (row: StudioItem) => { const price = latestOf(row).shared.price_minor; return typeof price === 'number' ? (price ? `$${(price / 100).toFixed(2)}` : '무료') : '가격 없음'; };

export function boardOf(rows: GoodsRows, missingText: (row: StudioItem) => string, diaries: readonly { key: string; name: string }[]): BoardGroup[] {
  const live = (row: StudioItem) => row.shown !== 'archived', volumeOf = (row?: StudioItem) => (row && typeof latestOf(row).shared.volume === 'number' ? String(latestOf(row).shared.volume) : '');
  const line = (kind: GoodsKind, row: StudioItem, name: string, needs: string[] = [], more: Partial<BoardLine> = {}): BoardLine => ({ kind, key: row.key, name, needs, href: studioGoodsPath(kind, row.key), status: itemStatus(row).label,
    open: row.open?.state === 'draft' ? { id: row.open.id, revision: row.open.revision } : null, missing: row.open ? missingText(row) : '', live: row.current?.id ?? null, shown: row.shown === 'shown', volume: '', edition: '', price: '', note: kind === 'pdf' ? pdfNote(row) : row.key, ...more });
  const pdfNote = (row: StudioItem) => { const { shared } = latestOf(row); return [`${str(shared.pages) || '?'}쪽`, `내지 ${list(shared.page_media).length}장`, priceOf(row)].join(' · '); };
  // Grouped once: searching all editions for every product takes products times editions.
  const by = <T,>(list: readonly T[], name: (one: T) => string | undefined) => { const groups = new Map<string, T[]>(); for (const one of list) { const key = name(one); if (key === undefined) continue; const group = groups.get(key); if (group) group.push(one); else groups.set(key, [one]); } return groups; };
  const files = by(rows.pdf.filter(live), (row) => pdfRef(row.key)?.parent), editions = (parent: string) => files.get(parent) ?? [], language = (row: StudioItem) => `${languageName(pdfRef(row.key)!.language, 'ko')} PDF`;
  const pdf = (row: StudioItem, name: string, needs: string[], more: Partial<BoardLine> = {}) => line('pdf', row, `${name} · ${language(row)}`, needs, { edition: language(row), price: priceOf(row), ...more });
  const shelf = (row: StudioItem) => { const category = str(latestOf(row).shared.category); return category ? [`category/${category}`] : []; };
  const books = (own: StudioItem[], series?: StudioItem) => own.sort((a, b) => Number(latestOf(a).shared.volume ?? 1000) - Number(latestOf(b).shared.volume ?? 1000) || a.key.localeCompare(b.key)).flatMap((row) => [
    line('item', row, nameOf(row), series ? [`collection/${series.key}`] : shelf(row), { volume: volumeOf(row) }), ...editions(row.key).map((file) => pdf(file, nameOf(row), [`item/${row.key}`], { volume: volumeOf(row), indent: true }))]);
  const items = rows.item.filter(live), within = (row: StudioItem) => str(latestOf(row).shared.collection), known = new Set(rows.collection.map((row) => row.key)), shelves = by(items, within);
  return [...rows.collection.filter(live).map((row) => ({ title: nameOf(row), lines: [line('collection', row, `${nameOf(row)} (시리즈 정보)`, shelf(row)), ...books(shelves.get(row.key) ?? [], row)] })),
    { title: '시리즈가 없는 상품', lines: books(items.filter((item) => !known.has(within(item)))) },
    { title: '기존 다이어리에 더한 PDF 언어', lines: diaries.flatMap(({ key, name }) => editions(key).map((row) => pdf(row, name, []))) },
    { title: '상품 분류', lines: rows.category.filter(live).map((row) => line('category', row, nameOf(row))) }].filter((group) => group.lines.length > 0);
}

/**
 * What was chosen, and the drafts that have to go public with it: a series, product or category that visitors have never seen. One that is
 * public already is not needed again, so a half-written change to it stays a draft. A name without an open draft is left out of both.
 */
export function goingPublic(lines: readonly BoardLine[], picked: Iterable<string>): { picked: BoardLine[]; along: BoardLine[] } {
  const by = new Map(lines.map((line) => [lineName(line), line])), chosen = new Set([...picked].filter((name) => by.get(name)?.open)), going = new Set<string>();
  const include = (name: string, asked: boolean) => { const line = by.get(name); if (!line?.open || (!asked && line.live) || going.has(name)) return; going.add(name); line.needs.forEach((other) => include(other, false)); };
  chosen.forEach((name) => include(name, true));
  const rows = lines.filter((line) => going.has(lineName(line)));
  return { picked: rows.filter((line) => chosen.has(lineName(line))), along: rows.filter((line) => !chosen.has(lineName(line))) };
}

/** How many of what, in the words of the list: a product and its files are counted apart. */
export const amountOf = (names: readonly string[]) => ([['item', '상품'], ['pdf', 'PDF 판본'], ['collection', '시리즈 정보'], ['category', '상품 분류']] as const).map(([kind, word]) => [word, names.filter((name) => name.startsWith(`${kind}/`)).length] as const).filter(([, n]) => n).map(([word, n]) => `${word} ${n}개`).join(' · ');

/**
 * Why visitors do not see an entry that is public by itself, as the database decides it (private.goods_open_items): a product needs a public
 * edition and its series, an edition needs its product. Empty when they see it, or when it is not public. `going`: as if those were published.
 */
export function unseenBy(lines: readonly BoardLine[]) {
  const by = new Map(lines.map((line) => [lineName(line), line])), files = new Map<string, BoardLine[]>();
  for (const line of lines) if (line.kind === 'pdf') for (const name of line.needs) files.set(name, [...(files.get(name) ?? []), line]);
  return (line: BoardLine, going: ReadonlySet<string> = new Set()): string => {
    const out = (one: BoardLine) => !one.live && !going.has(lineName(one)), product = (item: BoardLine) => { const name = item.needs.find((one) => one.startsWith('collection/')), series = name ? by.get(name) : undefined; return !series ? '' : !series.shown ? '시리즈가 비공개라' : out(series) ? '시리즈 정보가 아직 공개되지 않아' : ''; };
    const why = () => {
      if (out(line)) return '';
      if (!line.shown) return going.has(lineName(line)) ? '비공개로 바꾼 상태라' : '';
      if (line.kind === 'item') return product(line) || ((files.get(lineName(line)) ?? []).some((file) => file.shown && !out(file)) ? '' : '공개된 PDF 판본이 없어');
      const name = line.kind === 'pdf' ? line.needs.find((one) => one.startsWith('item/')) : undefined, item = name ? by.get(name) : undefined;
      return !name ? '' : !item || !item.shown ? '상품이 비공개라' : out(item) ? '상품 정보가 아직 공개되지 않아' : product(item);
    }, found = why();
    return found && `${found} 방문자에게 보이지 않습니다.`;
  };
}

/** One entry of what the operator saw and agreed to. */
export type Agreed = { name: string; id: string; revision: number; picked: boolean };
export const agreedOf = ({ picked, along }: ReturnType<typeof goingPublic>): Agreed[] => [...picked.map((line) => ({ line, picked: true })), ...along.map((line) => ({ line, picked: false }))].map(({ line, picked: own }) => ({ name: lineName(line), ...line.open!, picked: own }));
export type Verdict = { ok: true; already: boolean } | { ok: false; why: 'changed' | 'incomplete'; names: string[] };
/**
 * Whether what the operator agreed to is exactly what would go public now. Each entry must be the same draft in the same revision under the
 * same name, and the drafts that go along must be those the server finds itself: a list with one more, one less or another one is refused.
 */
export function agreedStill(lines: readonly BoardLine[], agreed: readonly Agreed[]): Verdict {
  const by = new Map(lines.map((line) => [lineName(line), line]));
  // The same press twice, or an answer that got lost: all of it is public already, as it was agreed.
  if (agreed.length && agreed.every(({ name, id }) => by.get(name)?.live === id)) return { ok: true, already: true };
  const changed = agreed.filter(({ name, id, revision }) => { const open = by.get(name)?.open; return !open || open.id !== id || open.revision !== revision; }).map(({ name }) => name);
  if (changed.length || !agreed.some((one) => one.picked)) return { ok: false, why: 'changed', names: changed };
  const now = agreedOf(goingPublic(lines, agreed.filter((one) => one.picked).map((one) => one.name))), told = new Map(agreed.map((one) => [one.name, one.picked]));
  const other = [...now.filter((one) => told.get(one.name) !== one.picked).map((one) => one.name), ...agreed.filter((one) => !now.some((entry) => entry.name === one.name)).map((one) => one.name)];
  if (other.length || told.size !== agreed.length) return { ok: false, why: 'changed', names: [...new Set(other)] };
  const missing = now.map((one) => by.get(one.name)!).filter((line) => line.missing);
  return missing.length ? { ok: false, why: 'incomplete', names: missing.map(lineName) } : { ok: true, already: false };
}

/** What was registered last in this window: chosen by itself on the list, and nothing else is. */
export const justMade = 'cn-goods-new';
