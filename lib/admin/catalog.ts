// Every product in one list: the product rows of this site, the workbooks that live in the code, and the goods registered in Studio.
// Nothing is copied or moved: a line says where its entry is kept and opens the editor of that place. Pure module.
import { offeredIn, type SaleControls } from '../commerce/controls.ts';
import { locales } from '../i18n/config.ts';

export type CatalogState = 'live' | 'draft' | 'hidden' | 'archived';
export type CatalogSale = 'on_sale' | 'check' | 'none' | 'stopped' | 'ended';
export type CatalogRow = { /** Where it is kept and its name there: unique. */ id: string; key: string; name: string; /** The names in the other languages, for the search. */ also: string; series: string; type: 'book' | 'diary' | 'other'; language: string;
  state: CatalogState; /** In the words of that place. */ status: string; /** A change is waiting beside what visitors see. */ draft: boolean; /** As visitors see it, or as the draft says when they see nothing yet. */ sale: CatalogSale; /** Whether an address to buy at is kept; null where that is not known. */ link: boolean | null; store: string; price: string; /** Stopped by the switches of the whole sale, not by its own state. */ paused?: true; cover: string | null; updated: string; edit: string; missing: string };
export const catalogTypes = { book: '교재', diary: '다이어리', other: '기타' } as const;
export const catalogStates = { live: '공개', draft: '초안', hidden: '비공개', archived: '보관' } as const;
export const catalogSales = { on_sale: '판매 중', check: '확인 필요', stopped: '일시 판매 중단', ended: '판매 종료', none: '판매 준비 중' } as const;
/** To choose by: the sale, or that no address is kept whatever the sale. */
export const saleChoices = { ...catalogSales, nolink: '구매 주소 없음' } as const;
export const catalogSorts = { updated: '최근 수정 순', name: '이름 순', state: '상태 순' } as const;
export type CatalogFilter = { q: string; type: string; state: string; lang: string; sale: string; sort: string; view: string };
export const noFilter: CatalogFilter = { q: '', type: '', state: '', lang: '', sale: '', sort: 'updated', view: 'list' };

/** Only known values are taken from an address; the rest counts as not chosen. */
export function readFilter(input: URLSearchParams | Record<string, string | string[] | undefined>): CatalogFilter {
  const get = (name: string) => { const value = input instanceof URLSearchParams ? input.get(name) : input[name]; return typeof value === 'string' ? value.slice(0, 80) : ''; }, one = (name: string, known: object, fallback = '') => (Object.hasOwn(known, get(name)) ? get(name) : fallback);
  return { q: get('q'), type: one('type', catalogTypes), state: one('state', { ...catalogStates, waiting: 1 }), lang: /^[a-z]{2}$/.test(get('lang')) ? get('lang') : '', sale: one('sale', saleChoices), sort: one('sort', catalogSorts, 'updated'), view: one('view', { list: 1, cards: 1 }, 'list') };
}
export const filterQuery = (filter: CatalogFilter) => new URLSearchParams(Object.entries(filter).filter(([name, value]) => value && value !== noFilter[name as keyof CatalogFilter])).toString();
const plain = (text: string) => text.normalize('NFKC').toLowerCase();
/** The one rule for the list, the saved filters and the figures of the dashboard, so that they cannot differ. */
export function pick(rows: readonly CatalogRow[], filter: CatalogFilter): CatalogRow[] {
  const words = plain(filter.q).split(/\s+/).filter(Boolean);
  const found = rows.filter((row) => (!filter.type || row.type === filter.type) && (!filter.state || (filter.state === 'waiting' ? row.draft && row.state === 'live' : row.state === filter.state)) && (!filter.lang || row.language === filter.lang) && (!filter.sale || (filter.sale === 'nolink' ? row.link === false : row.sale === filter.sale))
    && (!words.length || (() => { const text = plain(`${row.name} ${row.also} ${row.key} ${row.series}`); return words.every((word) => text.includes(word)); })()));
  const order = Object.keys(catalogStates), byName = (a: CatalogRow, b: CatalogRow) => a.name.localeCompare(b.name, 'ko', { numeric: true }) || a.id.localeCompare(b.id);
  return found.sort(filter.sort === 'name' ? byName : filter.sort === 'state' ? (a, b) => order.indexOf(a.state) - order.indexOf(b.state) || byName(a, b) : (a, b) => b.updated.localeCompare(a.updated) || byName(a, b));
}
export const howMany = (rows: readonly CatalogRow[], filter: Partial<CatalogFilter>) => pick(rows, { ...noFilter, ...filter }).length;
/** The product a line belongs to. Editions of one product are several lines; an edition added to a diary of this site is no product of its own. */
export const productOf = (row: Pick<CatalogRow, 'id' | 'type'>): string | null => (!row.id.startsWith('goods/') ? row.id : row.type === 'diary' ? null : row.id.split('--')[0]);
export const productCount = (rows: readonly CatalogRow[]) => new Set(rows.map(productOf).filter(Boolean)).size;
/** A link of its own that is kept and held back from visitors: there is an address, and it may be waiting for a check. Null: it has none. */
export function keptLink(offers: readonly { slug: string; visible: boolean; state: string; link_state: string }[], slug: string): { link: true; waits: boolean } | null {
  const own = offers.filter((row) => row.slug === slug); return own.length ? { link: true, waits: own.some((row) => row.visible && row.state === 'on_sale' && row.link_state !== 'ok') } : null;
}
/** What is registered in Studio says itself that it is for sale; where no page may offer it, it is stopped all the same. `explained`: the one language it is explained in, if it has one. */
export const pausedRow = (row: Pick<CatalogRow, 'state' | 'sale'>, offer: { free?: true }, explained: string, controls: SaleControls): boolean => row.state === 'live' && row.sale === 'on_sale' && locales.filter((code) => !explained || code === explained).every((code) => !offeredIn(offer, controls, code));
/** What is for sale is public and has an address that opens. */
export const onSale = (rows: readonly CatalogRow[]) => rows.filter((row) => row.state === 'live' && row.sale === 'on_sale');
