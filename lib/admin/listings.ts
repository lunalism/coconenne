// Studio → 판매 링크 → 상품 페이지 (migration 26). Pure module with relative imports for node --test.
import { builtInListing, builtInListings, diaryLanguages, listingIds, listingValues, storedShape, workbookRef, type Listing, type ListingId, type ListingValues } from '../commerce/listings.ts';
import { checkOfferUrl, currencies, offerStates, urlProblems, type Currency, type OfferState } from '../commerce/offers.ts';
import { linkNotes, minorAmount, type OffersData, type Tone } from './offers.ts';

export type ListingRow = { id: string; data: unknown; link_state: Listing['link']; link_note: string | null; checked_at: string | null; revision: number; updated_at: string };
export type ListingView = { listing: Listing; revision: number; stored: boolean; note: string | null; checkedAt: string | null; /** When Studio's record was written; null for the built-in one. */ changedAt: string | null };
/** The record in force for each page: Studio's, or the built-in one (revision 0). */
export function listingViews(rows: readonly ListingRow[]): ListingView[] {
  return listingIds.map((id) => {
    const row = rows.find((item) => item.id === id), values = row ? listingValues(row.data) : null;
    if (!row) return { listing: builtInListing(id), revision: 0, stored: false, note: null, checkedAt: null, changedAt: null };
    return { listing: values ? { ...values, id, kind: builtInListings[id].kind, link: row.link_state } : { ...builtInListing(id), link: 'problem' }, revision: row.revision, stored: true, note: linkNotes[row.link_note ?? ''] ?? null, checkedAt: row.checked_at, changedAt: row.updated_at };
  });
}

export type ListingStatus = '정상 연결' | '옵션 검증 완료' | '상품 주소만 연결' | '확인 필요' | '판매 준비 중' | '일시 판매 중단' | '판매 종료';
const tones: Record<ListingStatus, Tone> = { '정상 연결': 'ok', '옵션 검증 완료': 'ok', '상품 주소만 연결': 'warn', '확인 필요': 'danger', '판매 준비 중': 'muted', '일시 판매 중단': 'muted', '판매 종료': 'muted' };
export const listingTone = (status: ListingStatus) => tones[status];
export function listingStatus(listing: Listing): ListingStatus {
  if (listing.state !== 'on_sale') return offerStates[listing.state] as ListingStatus;
  if (listing.link !== 'ok') return '확인 필요';
  if (!listing.options.length) return '정상 연결';
  return listing.options.filter((option) => option.state === 'on_sale').every((option) => option.checked) ? '옵션 검증 완료' : '상품 주소만 연결';
}
export const optionStatus = (listing: Listing, option: Listing['options'][number]): ListingStatus =>
  listingStatus({ ...listing, options: [option], state: listing.state === 'on_sale' ? option.state : listing.state });

/** Which site products an outside page stands behind, and those a separately saved link takes over. */
export function listingUse(id: ListingId, data: OffersData | null, locales = Object.keys(diaryLanguages)): { pages: string; own: string[] } {
  const kind = builtInListings[id].kind;
  const pages = kind === 'diary' ? `다이어리 상품 화면 전체 (${locales.length}개 언어)` : kind === 'diary_sample' ? '다이어리 목록과 상품 화면의 무료 샘플' : kind === 'workbook' ? '월간 교재 12권과 묶음 구매' : id === 'korean-free-ja' ? '일본어 해설 무료 교재 화면' : id === 'conjugation-ko' ? '무료 교재 화면의 자료 안내' : '사이트에서 파일을 직접 받으므로 화면에 쓰지 않음';
  const own = kind === 'diary' ? (data?.offers ?? []).filter((row) => data!.products.find((product) => product.slug === row.slug)?.series === 'coconenne-diary') : kind === 'workbook' ? (data?.offers ?? []).filter((row) => workbookRef(row.slug)?.id === id) : [];
  return { pages, own: [...new Set(own.map((row) => row.slug))] };
}

const major = (minor: number | null, currency: Currency) => (minor === null ? '' : (minor / 10 ** currencies[currency]).toFixed(currencies[currency]));
export const priceField = major;
export type ListingParse = { ok: true; values: ListingValues } | { ok: false; errors: Record<string, string> };
/** The form of one page. The versions keep their keys: those are how a site product finds its version. */
export function parseListing(id: ListingId, form: { get(name: string): unknown }): ListingParse {
  const errors: Record<string, string> = {}, text = (name: string) => { const value = form.get(name); return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''; };
  const url = checkOfferUrl('gumroad', form.get('url')), currency = text('currency') as Currency, base = builtInListings[id];
  if (!url.ok) errors.url = urlProblems[url.problem];
  else if (url.url.includes('?')) errors.url = '옵션을 붙이지 않은 기본 상품 주소를 넣어 주세요. 옵션은 아래 이름으로 자동으로 붙습니다.';
  if (!Object.hasOwn(currencies, currency)) return { ok: false, errors: { form: '통화를 골라 주세요.' } };
  const amount = (name: string, key: string) => { const raw = text(name); if (!raw) return null; if (/^0+(\.0+)?$/.test(raw)) return 0; const minor = minorAmount(raw, currency); if (minor === null) errors[key] = '금액을 확인해 주세요. 예: 5.99'; return minor; };
  const options = base.options.map((option) => ({ key: option.key, name: text(`name:${option.key}`), priceMinor: amount(`price:${option.key}`, `option:${option.key}`), state: text(`state:${option.key}`) as OfferState, checked: false }));
  for (const option of options) if (!option.name || options.some((other) => other !== option && other.name === option.name)) errors[`option:${option.key}`] = '옵션 이름을 판매처와 똑같이, 겹치지 않게 적어 주세요.';
  const values = { title: text('title'), url: url.ok ? url.url : '', language: base.language, state: text('state') as OfferState, currency, priceMinor: options.length ? null : amount('price', 'price'), allColours: base.allColours && form.get('all_colours') === 'on', options };
  if (!values.title) errors.title = '판매처에 보이는 상품 이름을 적어 주세요.';
  if (Object.keys(errors).length) return { ok: false, errors };
  const checked = listingValues(storedShape(values));
  return checked ? { ok: true, values: checked } : { ok: false, errors: { form: '값을 확인해 주세요. 이름에는 < > 를 쓸 수 없습니다.' } };
}

export type Seen = { result: 'unknown' } | { result: 'problem'; note: string } | { result: 'ok'; note: string; keys: string[]; differs: string[] };
const decode = (text: string) => text.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The versions the product page itself lists (its data-page JSON): name → price in minor units. Null when the page has no such list. */
export function pageVersions(html: string): { currency: string; base: number; versions: Map<string, number> } | null {
  try {
    const raw = /data-page="([^"]+)"/.exec(html)?.[1];
    const product = raw && JSON.parse(decode(raw)).props?.product;
    if (!product || typeof product.price_cents !== 'number') return null;
    return { currency: String(product.currency_code).toUpperCase(), base: product.price_cents, versions: new Map((product.options ?? []).map((option: { name: string; price_difference_cents: number | null }) => [option.name, product.price_cents + (option.price_difference_cents ?? 0)])) };
  } catch { return null; }
}
export type StorePrice = { listing: ListingId; option: string | null; site: number | null; store: number | null; result: 'same' | 'different' | 'missing' | 'unknown' };
/** The price of every version here and on the store's public page, side by side. Opens the page once; nothing is changed or ordered. */
export async function storePrices(listing: Listing, fetcher: typeof fetch = fetch): Promise<StorePrice[]> {
  const own = listing.options.length ? listing.options.map((option) => ({ key: option.key as string | null, name: option.name, price: option.priceMinor })) : [{ key: null, name: '', price: listing.priceMinor }];
  const all = (result: 'missing' | 'unknown'): StorePrice[] => own.map(({ key, price }) => ({ listing: listing.id, option: key, site: price, store: null, result }));
  if (!checkOfferUrl('gumroad', listing.url).ok) return all('unknown');
  let response: Response;
  try { response = await fetcher(listing.url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { Accept: 'text/html' }, cache: 'no-store' }); } catch { return all('unknown'); }
  if (response.status === 404 || response.status === 410) return all('missing');
  const page = response.status === 200 ? pageVersions(await response.text().catch(() => '')) : null;
  if (!page) return all('unknown');
  return own.map(({ key, name, price }): StorePrice => {
    const store = key === null ? page.base : page.versions.get(name) ?? null;
    return { listing: listing.id, option: key, site: price, store, result: store === null ? 'missing' : price === null ? 'unknown' : store === price && page.currency === listing.currency ? 'same' : 'different' };
  });
}
/** All pages once, for keeping: the answer of each version next to the price here. */
export const compareStore = async (rows: readonly ListingRow[], off: boolean): Promise<StorePrice[]> => (await Promise.all(listingViews(rows).map(({ listing }) => storePrices(listing, off ? async () => { throw new Error('off'); } : fetch)))).flat();
/** Opens the page once and compares every version's name and price with the record. Nothing is ordered. `unknown` decides nothing. */
export async function inspectListing(values: ListingValues, fetcher: typeof fetch = fetch): Promise<Seen> {
  if (!checkOfferUrl('gumroad', values.url).ok) return { result: 'problem', note: 'moved' };
  let response: Response;
  try { response = await fetcher(values.url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { Accept: 'text/html' }, cache: 'no-store' }); } catch { return { result: 'unknown' }; }
  if (response.status === 404 || response.status === 410) return { result: 'problem', note: 'not_found' };
  if (response.status !== 200) return { result: 'unknown' };
  const page = pageVersions(await response.text().catch(() => ''));
  if (!page) return { result: 'unknown' };
  const differs = values.options.filter((option) => !page.versions.has(option.name)).map((option) => `${option.name}: 판매처에 같은 이름의 옵션이 없습니다`);
  const priced = (name: string, mine: number | null, theirs: number | undefined) => { if (theirs !== undefined && mine !== null && (mine !== theirs || page.currency !== values.currency)) differs.push(`${name}: 여기 ${major(mine, values.currency)} ${values.currency}, 판매처 ${major(theirs, values.currency)} ${page.currency}`); };
  for (const option of values.options) priced(option.name, option.priceMinor, page.versions.get(option.name));
  if (!values.options.length) priced('가격', values.priceMinor, page.base);
  return { result: 'ok', note: 'http_200', keys: values.options.filter((option) => page.versions.has(option.name)).map((option) => option.key), differs };
}
