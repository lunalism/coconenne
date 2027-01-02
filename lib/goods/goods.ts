// Goods registered in Studio alone, as pages show them (migration 37). Pure module: the server passes the rows of public.content_public,
// Studio's preview passes the drafts over them. Which storefront a product is on follows from its data, never from a list in the code:
// a learning book stands only where the site's language is the language that explains it; anything else in every language.
import { list, pair, str, type Content, type Fields, type PublicRow } from '../content/content.ts';
import { checkOfferUrl, isFree, offerView, type Currency, type Offer, type OfferView } from '../commerce/offers.ts';
import { locales, type Locale } from '../i18n/config.ts';
import { builtInCategories, isDiaryEdition, pdfRef } from './keys.ts';

export type GoodsRows = { category: readonly PublicRow[]; collection: readonly PublicRow[]; item: readonly PublicRow[]; pdf: readonly PublicRow[] };
export const noRows: GoodsRows = { category: [], collection: [], item: [], pdf: [] };

export type GoodsPage = { media: string; page: number; title: string; caption: string };
export type GoodsPdf = { key: string; parent: string; language: string; pages: number; paper: string; allColours: boolean; /** The colour its pictures show, for a diary. */ colour: string; offer: Offer | null; shows: GoodsPage[] };
export type GoodsSet = { count: number; from: number; offer: Offer };
export type GoodsSeries = { key: string; category: string; shelf: 'books' | 'diaries'; learning: string | null; explanation: Locale | null; title: string; coverTitle: string; learners: string; goal: string; note: string;
  steps: { title: string; text: string }[]; volumes: number | null; sort: number; cover: string | null; sets: GoodsSet[]; metaTitle: string; metaDescription: string };
export type GoodsItem = { key: string; series: GoodsSeries | null; category: string; shelf: 'books' | 'diaries'; learning: string | null; explanation: Locale | null; free: boolean; volume: number | null; sort: number;
  title: string; /** The language the texts are in, when this page's language has none. */ textLocale: Locale; subtitle: string; coverTitle: string; summary: string; learners: readonly string[]; goals: readonly string[];
  features: Pair[]; contents: Pair[]; steps: Pair[]; faq: Pair[]; related: readonly string[]; cover: string; /** Its video and the picture before it, as fields; empty without one. */ video: Fields; metaTitle: string; metaDescription: string; pdfs: GoodsPdf[] };
export type Pair = { title: string; text: string };
export type GoodsCategory = { key: string; title: string; text: string; shelf: 'books' | 'diaries'; sort: number };
export type Goods = { categories: GoodsCategory[]; series: GoodsSeries[]; items: GoodsItem[]; /** Editions of the diaries that are product rows, by diary edition. */ diaries: ReadonlyMap<string, GoodsPdf[]> };
export const noGoods: Goods = { categories: [], series: [], items: [], diaries: new Map() };

const num = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);
const pairs = (value: Fields[string] | undefined): Pair[] => list(value).map((line) => { const [title, text] = pair(line); return { title, text }; });
const siteLanguage = (value: string): Locale | null => ((locales as readonly string[]).includes(value) ? value as Locale : null);
/** The texts for a page: its own language, else the one the book is explained in, else Korean. Never a mixture. */
function spoken(content: Content, locale: Locale, explanation: Locale | null): { locale: Locale; fields: Fields } {
  for (const code of [locale, explanation, 'ko', 'en', 'ja'] as const) if (code && str(content[code]?.title)) return { locale: code, fields: content[code]! };
  return { locale, fields: {} };
}

/** Where an edition is bought, as the buttons take it. A state or address that is not right gives nothing to press. */
function offerOf(shared: Fields, language: Offer['language'] | undefined, title: string): Offer | null {
  const state = str(shared.sale_state);
  if (state !== 'on_sale' && state !== 'stopped' && state !== 'ended') return null;
  const url = checkOfferUrl('gumroad', shared.sale_url), price = num(shared.price_minor);
  if (state === 'on_sale' && (!url.ok || price === null || shared.sale_ok !== true)) return null;
  return { platform: 'gumroad', locale: 'all', state, url: state === 'on_sale' && url.ok ? url.url : null, priceMode: price === null ? 'at_seller' : 'exact', priceMinor: price, currency: price === null ? null : (str(shared.currency) || 'USD') as Currency,
    buttonLabel: null, language, option: null, direct: true, allColours: shared.all_colours === true, title };
}
const offerLanguage = (code: string) => (code === 'ko' || code === 'en' || code === 'ja' ? code : undefined);

function pdfOf(row: PublicRow, locale: Locale): GoodsPdf | null {
  const ref = pdfRef(row.key), content = row.content;
  if (!ref || !content || !row.shown) return null;
  const shared = content.shared, media = list(shared.page_media), numbers = list(shared.page_numbers).map(Number), pages = num(shared.pages) ?? 0;
  const written = (lines: readonly string[]) => lines.some((line) => line.replace('|', '').trim()), own = list(content[locale]?.page_text), words = written(own) ? own : [content.ko, content.en, content.ja].map((part) => list(part?.page_text)).find(written) ?? [];
  return { key: row.key, ...ref, pages, paper: str(shared.paper), allColours: shared.all_colours === true, colour: str(shared.colour), offer: offerOf(shared, offerLanguage(ref.language), ''),
    shows: media.flatMap((id, at) => (id && numbers[at] >= 1 && numbers[at] <= pages ? [{ media: id, page: numbers[at], ...(({ 0: title, 1: caption }) => ({ title, caption }))(pair(words[at] ?? '')) }] : [])) };
}

/** Everything a visitor of one language may know of. `strict` false: the operator's preview, where a product without an edition is shown as well. */
export function goodsFrom(rows: GoodsRows, locale: Locale, strict = true): Goods {
  const categories = new Map<string, GoodsCategory>(Object.entries(builtInCategories).map(([key, { title, shelf, sort }]) => [key, { key, title: title[locale], text: '', shelf, sort }]));
  for (const row of rows.category) if (row.shown && row.content) {
    const fields = row.content[locale]?.title ? row.content[locale]! : row.content.ko, built = categories.get(row.key);
    categories.set(row.key, { key: row.key, title: str(fields.title) || built?.title || row.key, text: str(fields.text), shelf: str(row.content.shared.shelf) === 'diaries' ? 'diaries' : 'books', sort: num(row.content.shared.sort) ?? built?.sort ?? 80 });
  }
  const shelfOf = (key: string) => categories.get(key) ?? categories.get('other')!;
  const pdfs = rows.pdf.map((row) => pdfOf(row, locale)).filter((entry) => entry !== null), diaries = new Map<string, GoodsPdf[]>(), byItem = new Map<string, GoodsPdf[]>();
  for (const entry of pdfs) { const to = isDiaryEdition(entry.parent) ? diaries : byItem; to.set(entry.parent, [...(to.get(entry.parent) ?? []), entry]); }

  const series = new Map<string, GoodsSeries>();
  for (const row of rows.collection) if (row.shown && row.content) {
    const { shared } = row.content, explanation = siteLanguage(str(shared.explanation)), { fields } = spoken(row.content, locale, explanation), group = shelfOf(str(shared.category));
    series.set(row.key, { key: row.key, category: group.key, shelf: group.shelf, learning: str(shared.learning) || null, explanation, title: str(fields.title) || row.key, coverTitle: str(shared.cover_title), learners: str(fields.learners), goal: str(fields.goal), note: str(fields.note),
      steps: pairs(fields.steps), volumes: num(shared.volumes), sort: num(shared.sort) ?? 1000, cover: str(shared.cover_media) || null, metaTitle: str(fields.meta_title), metaDescription: str(fields.meta_description),
      sets: [1, 2, 3].flatMap((n) => { const url = checkOfferUrl('gumroad', shared[`bundle${n}_url`]), price = num(shared[`bundle${n}_price`]), count = num(shared[`bundle${n}_count`]);
        return url.ok && price && count && count > 1 ? [{ count, from: num(shared[`bundle${n}_from`]) || 1, offer: { platform: 'gumroad', locale: 'all', state: 'on_sale', url: url.url, priceMode: 'exact', priceMinor: price, currency: 'USD', buttonLabel: null, direct: true } satisfies Offer }] : []; }) });
  }
  const items: GoodsItem[] = [];
  for (const row of rows.item) if (row.shown && row.content) {
    const { shared } = row.content, within = str(shared.collection), parent = within ? series.get(within) ?? null : null, own = byItem.get(row.key) ?? [];
    if ((within && !parent) || (strict && !own.length)) continue;
    const explanation = siteLanguage(str(shared.explanation)) ?? parent?.explanation ?? null, { locale: textLocale, fields } = spoken(row.content, locale, explanation), group = parent ? shelfOf(parent.category) : shelfOf(str(shared.category));
    const title = str(fields.title) || row.key;
    items.push({ key: row.key, series: parent, category: group.key, shelf: group.shelf, learning: str(shared.learning) || parent?.learning || null, explanation, free: shared.free === true, volume: num(shared.volume), sort: num(shared.sort) ?? num(shared.volume) ?? 1000,
      title, textLocale, subtitle: str(fields.subtitle), coverTitle: str(shared.cover_title), summary: str(fields.summary), learners: list(fields.learners), goals: list(fields.goals), features: pairs(fields.features), contents: pairs(fields.contents),
      steps: pairs(fields.steps).length ? pairs(fields.steps) : parent?.steps ?? [], faq: pairs(fields.faq), related: list(shared.related), cover: str(shared.cover_media), video: str(shared.video_media) ? { video_media: str(shared.video_media), video_poster_media: str(shared.video_poster_media) } : {}, metaTitle: str(fields.meta_title), metaDescription: str(fields.meta_description),
      pdfs: own.sort((a, b) => Number(b.language === locale) - Number(a.language === locale) || a.language.localeCompare(b.language)).map((entry) => ({ ...entry, offer: entry.offer && { ...entry.offer, title, ...(isFree(shared.free, entry.offer.priceMinor) && { free: true as const }) } })) });
  }
  items.sort((a, b) => a.sort - b.sort || a.key.localeCompare(b.key, 'en', { numeric: true }));
  return { categories: [...categories.values()].sort((a, b) => a.sort - b.sort || a.key.localeCompare(b.key)), series: [...series.values()].sort((a, b) => a.sort - b.sort || a.key.localeCompare(b.key)), items, diaries };
}

/** The one shelf rule, for lists, related products, structured data and the sitemap alike. */
export const standsIn = (goods: { explanation: Locale | null }, locale: Locale) => goods.explanation === null || goods.explanation === locale;
/** Languages whose searchers a product is for: where it stands and has words of its own. */
export const goodsLocales = (item: GoodsItem, textsIn: readonly Locale[]): Locale[] => locales.filter((code) => standsIn(item, code) && textsIn.includes(code));
export const itemView = (item: GoodsItem): OfferView => offerView(item.pdfs.flatMap((entry) => (entry.offer ? [entry.offer] : [])));
/** The same for search engines: a product whose sale has ended keeps its page but is no longer offered to them, as a workbook is not. */
export const searchLocales = (item: GoodsItem, textsIn: readonly Locale[]): Locale[] => (itemView(item).state === 'ended' ? [] : goodsLocales(item, textsIn));
/** Volumes on a shelf, sections with nothing in them left out. */
export function shelfSections(goods: Goods, locale: Locale, shelf: 'books' | 'diaries') {
  const items = goods.items.filter((item) => item.shelf === shelf && standsIn(item, locale));
  return goods.categories.filter((category) => category.shelf === shelf).map((category) => ({ category,
    series: goods.series.filter((entry) => entry.category === category.key).map((entry) => ({ series: entry, items: items.filter((item) => item.series?.key === entry.key) })).filter((entry) => entry.items.length > 0),
    singles: items.filter((item) => !item.series && item.category === category.key) })).filter((section) => section.series.length + section.singles.length > 0);
}
/** Whether every volume a set names is there and on sale. */
export const setWhole = (set: { count: number; from: number }, volumes: readonly { volume: number | null; offer: Offer | null }[]) =>
  Array.from({ length: set.count }, (_, n) => set.from + n).every((n) => volumes.some((entry) => entry.volume === n && entry.offer?.state === 'on_sale'));
/** What the volumes of a set cost one by one; null unless every one of them is on sale in the set's own currency. */
export function setSaving(set: { count: number; from: number; offer: Offer }, volumes: readonly { volume: number | null; offer: Offer | null }[]): { sum: number; saved: number } | null {
  let sum = 0;
  for (let n = set.from; n < set.from + set.count; n += 1) {
    const offer = volumes.find((entry) => entry.volume === n)?.offer;
    if (!offer || offer.state !== 'on_sale' || !offer.priceMinor || offer.currency !== set.offer.currency) return null;
    sum += offer.priceMinor;
  }
  return set.offer.priceMinor !== null && sum > set.offer.priceMinor ? { sum, saved: sum - set.offer.priceMinor } : null;
}
