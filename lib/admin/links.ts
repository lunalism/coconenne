// Studio → 판매 링크 as a list: every product with the store pages it is sold on. What is on sale is not worked out here: it is read from
// what the buttons do (`views`, lib/commerce/sale.ts). The records only say why, and what was checked. Pure module with relative imports.
import { productOf, type CatalogRow } from './catalog.ts';
import type { ListingView, StorePrice } from './listings.ts';
import type { OfferProduct, OfferRow } from './offers.ts';
import { offeredIn, sellsIn, type SaleControls } from '../commerce/controls.ts';
import { builtInCheckedOn, listingNames, listingRefs, workbookRef, type ListingId } from '../commerce/listings.ts';
import { isFree, moneyText, withVariant, type Currency, type OfferView, type PlatformCode, type PriceMode } from '../commerce/offers.ts';
import { str, type Content } from '../content/content.ts';
import { locales, type Locale } from '../i18n/config.ts';

export const saleNames = { on_sale: '판매 중', check: '확인 필요', stopped: '판매 중단', ended: '판매 종료', none: '판매 준비 중' } as const;
export const viaNames = { shared: '공통 설정 상속', own: '개별 설정' } as const;
export const checkNames = { link: '링크 오류', option: '옵션 불일치', price: '가격 불일치', stopped: '판매 중단', unchecked: '미검증', ok: '정상' } as const;
export const editionNames: Record<string, string> = { ko: '한국어', en: '영어', ja: '일본어' };
export type Sale = keyof typeof saleNames;
export type Via = keyof typeof viaNames;
export type Check = keyof typeof checkNames;
/** One thing that can be known of a link. `none`: there is nothing to compare, as with a page without versions. */
export type Fact = { is: 'ok' | 'bad' | 'unknown' | 'none'; at: string | null };
export type Link = { id: string; /** Language of the file; empty where the record does not say. */ edition: string; via: Via; store: PlatformCode; page: string; option: string; /** What counts as one version of one store page. */ version: string; /** The page, without a version. */ address: string;
  /** As a visitor's button opens it. */ url: string; price: string; sale: Sale; why: string; addressFact: Fact; optionFact: Fact; priceFact: Fact; check: Check; checkedAt: string | null; edit: string };
export type LinkRow = { id: string; key: string; name: string; also: string; series: string; cover: string | null; state: CatalogRow['state']; type: CatalogRow['type']; edit: string; /** Where a link for this product alone is kept; empty when it has no place for one. */ own: string; links: Link[] };
export type PriceCheck = { at: string; rows: readonly StorePrice[] } | null;

const money = (minor: number | null, currency: Currency | null, mode: PriceMode = 'exact') => (mode === 'hidden' ? '가격 숨김' : minor === null || !currency ? '판매처에서 확인' : minor === 0 ? '무료' : `${mode === 'from' ? '시작 가격 ' : mode === 'about' ? '참고 가격 ' : ''}${moneyText(minor, currency, 'ko')} ${currency}`);
const unknown: Fact = { is: 'unknown', at: null }, none: Fact = { is: 'none', at: null };
/** The worst of what is known. “정상” only when nothing that could be compared is left open. */
export function checkOf(sale: Sale, facts: readonly Fact[]): Check {
  const [address, option, price] = facts;
  return address.is === 'bad' ? 'link' : sale === 'stopped' || sale === 'ended' ? 'stopped' : option.is === 'bad' ? 'option' : price.is === 'bad' ? 'price' : facts.some((one) => one.is === 'unknown') ? 'unchecked' : 'ok';
}
/** The oldest of the days that count: a link is no fresher than its stalest part. */
const since = (facts: readonly Fact[]) => facts.map((one) => one.at).filter((at): at is string => !!at).sort()[0] ?? null;
const sealed = (link: Omit<Link, 'check' | 'checkedAt'>): Link => { const facts = [link.addressFact, link.optionFact, link.priceFact]; return { ...link, check: checkOf(link.sale, facts), checkedAt: since(facts) }; };
/** Pages on which a product is offered at all: a workbook of Korean stands only in the language that explains it. */
const placesOf = (slug: string): readonly Locale[] => { const book = workbookRef(slug); return book?.id === 'korean-handwriting-en' ? ['en'] : book?.id === 'korean-handwriting-ja' ? ['ja'] : locales; };
const named = (list: readonly Locale[]) => list.map((code) => editionNames[code]).join('·');

/** What was seen of one version of a store page: by the check of that page, and by the last comparison of prices if it is newer than the record. */
export function listingFacts(view: ListingView, key: string, compared: PriceCheck): { address: Fact; option: Fact; price: Fact } {
  const { listing } = view, option = listing.options.find((one) => one.key === key), at = view.stored ? view.checkedAt : builtInCheckedOn;
  let address: Fact = listing.link === 'problem' ? { is: 'bad', at } : listing.link === 'ok' ? { is: 'ok', at } : unknown;
  let version: Fact = !option ? none : option.checked ? { is: 'ok', at } : listing.link === 'ok' && at ? { is: 'bad', at } : unknown;
  let price: Fact = (option ? option.priceMinor : listing.priceMinor) === null ? none : view.stored ? unknown : { is: 'ok', at };
  const rows = compared && (!view.changedAt || compared.at > view.changedAt) ? compared.rows.filter((row) => row.listing === listing.id) : [], mine = rows.find((row) => row.option === (option ? key : null));
  if (compared && mine && mine.site === (option ? option.priceMinor : listing.priceMinor) && mine.result !== 'unknown') {
    if (rows.every((row) => row.result === 'missing')) address = { is: 'bad', at: compared.at };
    else {
      if (listing.link !== 'problem') address = { is: 'ok', at: compared.at };
      if (mine.result === 'missing') { if (option) version = { is: 'bad', at: compared.at }; }
      else { if (option?.checked) version = { is: 'ok', at: compared.at }; price = { is: mine.result === 'same' ? 'ok' : 'bad', at: compared.at }; }
    }
  }
  return { address, option: version, price };
}

export type LinksInput = { rows: readonly CatalogRow[]; products: readonly OfferProduct[]; offers: readonly OfferRow[]; listings: readonly ListingView[]; compared: PriceCheck; controls: SaleControls;
  /** What the buttons do in each language, by product; null when it could not be read. */ views: Record<Locale, ReadonlyMap<string, OfferView>> | null; /** Editions registered in Studio, by their key. */ pdfs: ReadonlyMap<string, Content>;
  /** Products registered in Studio: free or not, and the language they are explained in. */ about?: ReadonlyMap<string, { free: boolean; explanation: string }>; /** The edition of the diaries a product is a colour of. */ diaryOf: (product: OfferProduct) => string | null; path: string; editGoods: (key: string) => string };

export function linkRows({ rows, products, offers, listings, compared, controls, views, pdfs, about, diaryOf, path, editGoods }: LinksInput): LinkRow[] {
  const facts = new Map(products.map((one) => [one.slug, one])), records = new Map(listings.map((view) => [view.listing.id, view])), goods = new Map<string, CatalogRow[]>(), added = new Map<string, CatalogRow[]>();
  for (const row of rows) if (row.id.startsWith('goods/')) { const to = productOf(row) ? goods : added, name = row.key.split('--')[0]; to.set(name, [...(to.get(name) ?? []), row]); }

  const ownLink = (row: OfferRow, slug: string, open: boolean): Link => {
    const variant = new URL(row.url).searchParams.get('variant') ?? '', at = row.checked_at, on = locales.filter((code) => { const view = views?.[code].get(slug); return view?.state === 'on_sale' && view.offers.some((offer) => !offer.listing && offer.url === row.url); });
    const paused = (row.locale === 'all' ? locales : [row.locale]).every((code) => !sellsIn(controls, code));
    const sale: Sale = on.length ? 'on_sale' : row.state === 'stopped' || row.state === 'ended' ? row.state : row.state === 'preparing' || !row.visible || !open ? 'none' : row.link_state !== 'ok' ? 'check' : paused ? 'stopped' : 'check';
    const why = sale === 'on_sale' ? '' : !open ? '상품이 공개되지 않았습니다' : !row.visible ? '방문자에게 숨긴 링크입니다' : row.link_state === 'problem' ? '상품 페이지가 열리지 않아 구매 버튼을 숨겼습니다' : row.state === 'on_sale' && row.link_state === 'unchecked' ? '주소를 확인하기 전이라 구매 버튼을 숨겼습니다' : paused ? '전체 판매 설정에서 멈췄습니다' : '';
    return sealed({ id: row.id, edition: '', via: 'own', store: row.platform, page: `이 상품만의 링크 (${row.locale === 'all' ? '모든 언어' : editionNames[row.locale]} 화면)`, option: variant, version: row.url, address: row.url.split('?')[0], url: row.url, price: money(row.price_minor, row.currency, row.price_mode), sale, why,
      addressFact: row.link_state === 'ok' ? { is: 'ok', at } : row.link_state === 'problem' ? { is: 'bad', at } : unknown, optionFact: variant ? unknown : none, priceFact: row.price_minor === null ? none : unknown, edit: `${path}?edit=${slug}` });
  };
  const sharedLink = (id: ListingId, key: string, slug: string, places: readonly Locale[], open: boolean): Link => {
    const view = records.get(id)!, { listing } = view, option = listing.options.find((one) => one.key === key), seen = listingFacts(view, key, compared), price = option ? option.priceMinor : listing.priceMinor;
    const on = places.filter((code) => { const now = views?.[code].get(slug); return now?.state === 'on_sale' && now.offers.some((offer) => offer.listing === id && offer.option === (option?.name ?? null)); }), state = listing.state !== 'on_sale' ? listing.state : option?.state ?? 'on_sale';
    const shut = places.filter((code) => !on.includes(code)), paused = shut.length > 0 && shut.every((code) => !sellsIn(controls, code));
    const sale: Sale = on.length ? 'on_sale' : state === 'stopped' || state === 'ended' ? state : state === 'preparing' || !open ? 'none' : paused && listing.link === 'ok' ? 'stopped' : 'check';
    const why = on.length ? shut.length ? `${named(shut)} 화면에서는 구매 버튼이 닫혀 있습니다` : '' : !open ? '상품이 공개되지 않았습니다' : listing.link !== 'ok' ? '공통 판매 페이지를 확인하지 못해 구매 버튼을 숨겼습니다' : paused ? '전체 판매 설정에서 멈췄습니다' : '';
    return sealed({ id: `${id}/${key}`, edition: listing.language, via: 'shared', store: 'gumroad', page: listingNames[id], option: option?.name ?? '', version: `${id}|${key}`, address: listing.url, url: option?.checked ? withVariant(listing.url, option.name) : listing.url,
      price: money(price, listing.currency), sale, why, addressFact: seen.address, optionFact: seen.option, priceFact: seen.price, edit: `${path}?listing=${id}` });
  };
  const goodsLink = (row: CatalogRow): Link | null => {
    const content = pdfs.get(row.key); if (!content) return null;
    const { shared, checked } = content, url = str(shared.sale_url), variant = url.includes('?') ? new URL(url).searchParams.get('variant') ?? '' : '', proof: Fact = url && shared.sale_ok === true ? { is: 'ok', at: str(checked?.sale_seen) || null } : unknown, minor = typeof shared.price_minor === 'number' ? shared.price_minor : null;
    const mine = about?.get(row.key.split('--')[0]), free = isFree(mine?.free, minor), stands = mine?.explanation ? locales.filter((code) => code === mine.explanation) : locales, shut = stands.filter((code) => !offeredIn(free ? { free } : {}, controls, code));
    const paused = row.sale === 'on_sale' && shut.length === stands.length, sale: Sale = paused ? 'stopped' : row.state !== 'live' && row.sale === 'on_sale' ? 'none' : row.sale;
    return sealed({ id: row.id, edition: row.language, via: 'own', store: 'gumroad', page: '상품 등록에서 저장한 구매 주소', option: variant, version: url || row.id, address: url.split('?')[0], url, price: money(minor, (str(shared.currency) || 'USD') as Currency), sale,
      why: paused ? (free ? '전체 판매 설정에서 외부 무료 상품 연결을 껐습니다' : '전체 판매 설정에서 멈췄습니다') : row.state !== 'live' ? '아직 공개되지 않은 판본입니다' : row.sale === 'on_sale' && shut.length ? `${named(shut)} 화면에서는 구매 버튼이 닫혀 있습니다` : url ? '' : '구매 주소가 없습니다', addressFact: proof, optionFact: variant ? unknown : none, priceFact: minor === null ? none : proof, edit: editGoods(row.key) });
  };

  const out: LinkRow[] = [];
  for (const row of rows) {
    if (row.state === 'archived') continue;
    const base = { name: row.name, also: row.also, series: row.series, cover: row.cover, type: row.type, edit: row.edit };
    if (row.id.startsWith('goods/')) {
      const name = row.key.split('--')[0], all = goods.get(name) ?? []; if (all[0] !== row) continue; // one product, with all of its editions
      out.push({ ...base, id: `goods/${name}`, key: name, state: all.some((one) => one.state === 'live') ? 'live' : row.state, own: '', links: all.filter((one) => one.state !== 'archived').map(goodsLink).filter((link) => link !== null) });
      continue;
    }
    const slug = row.key, product = facts.get(slug), open = row.state === 'live', own = offers.filter((offer) => offer.slug === slug), group = product ? diaryOf(product) : null, extra = (group ? added.get(group) ?? [] : []).filter((one) => one.state === 'live'), replaced = new Set(extra.map((one) => one.language));
    // A link of its own takes the place of the shared pages in its language, also while it is held back: as on the pages (outsideViews).
    const places = placesOf(slug).filter((code) => !own.some((offer) => offer.locale === code || offer.locale === 'all')), refs = new Map<string, { id: ListingId; key: string; at: Locale[] }>();
    for (const code of places) for (const { id, key } of listingRefs(slug, code, product ? { series: product.series, diary: { durationMonths: product.duration_months, dated: product.dated, yearFrom: product.year_from, yearTo: product.year_to } } : null)) { const held = refs.get(`${id}|${key}`); if (held) held.at.push(code); else refs.set(`${id}|${key}`, { id, key, at: [code] }); }
    const shared = [...refs.values()].filter(({ id, key }) => !replaced.has(records.get(id)!.listing.language) && records.get(id)!.listing.options.some((option) => option.key === key));
    out.push({ ...base, id: row.id, key: slug, state: row.state, own: product ? `${path}?edit=${slug}` : '', links: [...own.map((offer) => ownLink(offer, slug, open)), ...shared.map(({ id, key, at }) => sharedLink(id, key, slug, at, open)), ...extra.map(goodsLink).filter((link) => link !== null)] });
  }
  return out;
}

const order: readonly Check[] = ['link', 'option', 'price', 'unchecked', 'stopped', 'ok'], sales: readonly Sale[] = ['on_sale', 'check', 'stopped', 'ended', 'none'];
/** A product in one word: the sale that is open at all, and the check that needs the operator most. */
export const saleOf = (row: LinkRow): Sale => sales.find((name) => row.links.some((link) => link.sale === name)) ?? 'none';
export const worstOf = (row: LinkRow): Check => order.find((name) => row.links.some((link) => link.check === name)) ?? 'unchecked';

export type LinkFilter = { q: string; edition: string; store: string; sale: string; via: string; check: string; /** The line whose panel is open. */ open: string };
export const noLinkFilter: LinkFilter = { q: '', edition: '', store: '', sale: '', via: '', check: '', open: '' };
export function readLinkFilter(input: URLSearchParams | Record<string, string | string[] | undefined>): LinkFilter {
  const get = (name: string) => { const value = input instanceof URLSearchParams ? input.get(name) : input[name]; return typeof value === 'string' ? value.slice(0, 100) : ''; }, one = (name: string, known: object) => (Object.hasOwn(known, get(name)) ? get(name) : '');
  return { q: get('q'), edition: /^[a-z]{2}$/.test(get('edition_of')) ? get('edition_of') : '', store: /^[a-z]{2,20}$/.test(get('store')) ? get('store') : '', sale: one('sale', saleNames), via: one('via', viaNames), check: one('check', checkNames), open: /^[a-z]+\/[a-z0-9_-]{1,90}$/.test(get('open')) ? get('open') : '' };
}
/** `edition` is taken on this page: it opens the form for all colours of a diary. */
export const linkQuery = (filter: LinkFilter) => new URLSearchParams(Object.entries(filter).filter(([, value]) => value).map(([name, value]) => [name === 'edition' ? 'edition_of' : name, value])).toString();
const plain = (text: string) => text.normalize('NFKC').toLowerCase();
/** One and the same link must answer every question that is asked of a link; the words may be of the product or of the link. */
export function pickLinks(rows: readonly LinkRow[], filter: LinkFilter): LinkRow[] {
  const words = plain(filter.q).split(/\s+/).filter(Boolean), asked = !!(filter.edition || filter.store || filter.via || filter.check);
  return rows.filter((row) => {
    const links = row.links.filter((link) => (!filter.edition || link.edition === filter.edition) && (!filter.store || link.store === filter.store) && (!filter.sale || link.sale === filter.sale) && (!filter.via || link.via === filter.via) && (!filter.check || link.check === filter.check));
    if (!links.length && (asked || (filter.sale && !(filter.sale === 'none' && !row.links.length)))) return false;
    const text = plain([row.name, row.also, row.key, row.series, ...links.flatMap((link) => [link.page, link.option, editionNames[link.edition] ?? ''])].join(' '));
    return words.every((word) => text.includes(word));
  });
}
/** Products, editions, store pages and versions are four different numbers, each thing counted once. `bundles`: versions of the same pages that hold several volumes. */
export function linkTotals(rows: readonly LinkRow[], listings: readonly ListingView[]) {
  const links = rows.flatMap((row) => row.links), pages = new Set(links.map((link) => link.address).filter(Boolean)), used = listings.filter(({ listing }) => links.some((link) => link.via === 'shared' && link.address === listing.url));
  const single = new Set(links.filter((link) => link.option).map((link) => link.version)), bundles = used.flatMap(({ listing }) => listing.options.filter((option) => option.key === 'half' || option.key === 'full').map((option) => `${listing.id}|${option.key}`));
  return { products: rows.length, editions: links.length, pages: pages.size, versions: single.size + bundles.length, bundles: bundles.length, other: listings.length - used.length };
}
