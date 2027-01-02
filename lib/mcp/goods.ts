// Products registered in Studio (migration 37) for the telephone assistant: the rows any visitor can read (public.content_public), through
// the same function the pages use (lib/goods/goods.ts). What is hidden, planned or a draft is not in those rows. Pure module.
import { controlledView, type SaleControls } from '../commerce/controls.ts';
import { diaryOptionKey } from '../commerce/listings.ts';
import type { Offer, OfferView } from '../commerce/offers.ts';
import type { PublicRow } from '../content/content.ts';
import { goodsFrom, setWhole, type Goods, type GoodsItem, type GoodsPdf, type GoodsRows } from '../goods/goods.ts';
import type { Locale } from '../i18n/config.ts';
import type { Reason, SaleState, Version } from './products.ts';

/** The four kinds, or null when one of them could not be read: then “we do not have that” may not be said. */
export async function readGoods(read: (kind: keyof GoodsRows) => Promise<unknown>): Promise<GoodsRows | null> {
  try {
    const [category, collection, item, pdf] = await Promise.all((['category', 'collection', 'item', 'pdf'] as const).map(read));
    return [category, collection, item, pdf].every(Array.isArray) ? { category, collection, item, pdf } as GoodsRows : null;
  } catch { return null; }
}
const rowsOk = (rows: unknown): rows is readonly PublicRow[] => Array.isArray(rows) && rows.every((row) => row && typeof row === 'object' && typeof (row as PublicRow).key === 'string');
export function goodsOf(rows: unknown, locale: Locale): Goods | null {
  const given = rows as GoodsRows | null | undefined;
  if (!given || ![given.category, given.collection, given.item, given.pdf].every(rowsOk)) return null;
  try { return goodsFrom(given, locale); } catch { return null; }
}

/** `5year-dated-2027-2031` as the store pages' option `60-dated-2027-2031`. */
export function editionOption(key: string): string | null {
  const found = /^(?:6month|(\d)year)-(?:undated|dated-(\d{4})(?:-(\d{4}))?)$/.exec(key);
  return found && diaryOptionKey({ months: found[1] ? Number(found[1]) * 12 : 6, dated: !!found[2], yearFrom: found[2] ? Number(found[2]) : null, yearTo: found[2] ? Number(found[3] ?? found[2]) : null });
}

type Sale = Pick<Version, 'sale' | 'reason' | 'notice' | 'price' | 'storeCheck' | 'url' | 'direct'>;
/** What the button of its page does, in the words of a lookup. */
export function saleOf(offer: Offer | null, controls: SaleControls, locale: Locale, linksOn: boolean): Sale {
  const no = (sale: SaleState, reason: Reason, notice: string | null = null): Sale => ({ sale, reason, notice, price: null, storeCheck: 'not_checked', url: null, direct: false });
  if (!linksOn || !offer) return no('preparing', 'no_offer');
  if (offer.state !== 'on_sale') return no(offer.state === 'ended' ? 'ended' : offer.state === 'stopped' ? 'paused' : 'preparing', 'product_not_on_sale');
  const view: OfferView = controlledView({ state: 'on_sale', offers: [offer] }, controls, locale);
  if (view.state !== 'on_sale') return offer.free ? no('paused', 'free_links_off') : no('paused', controls.all ? 'language_sales_off' : 'site_sales_off', controls[`notice_${locale}`]);
  return { sale: 'on_sale', reason: null, notice: null, price: offer.priceMinor !== null && offer.currency ? { mode: offer.priceMode, minor: offer.priceMinor, currency: offer.currency } : null, storeCheck: 'not_checked', url: offer.url, direct: offer.direct ?? false };
}

type With = { controls: SaleControls; locale: Locale; linksOn: boolean; url: (path: string) => string };
/** Every edition of every product, and the sets whose volumes are all on sale, as their pages offer them. */
export function goodsVersions(goods: Goods, { controls, locale, linksOn, url }: With): Version[] {
  const titleOf = (key: string) => goods.categories.find((category) => category.key === key)?.title ?? null;
  const none = { durationMonths: null, dated: null, years: null, volume: null, allFiveColours: false };
  const facts = (item: GoodsItem) => ({ title: item.title, subtitle: item.subtitle, summary: item.summary, category: titleOf(item.category), series: item.series?.title ?? null, explainedIn: item.explanation });
  const editions = goods.items.flatMap((item) => item.pdfs.map((pdf): Version => ({ ...none, productId: item.key, option: pdf.language, type: 'studio', kind: pdf.offer ? (pdf.offer.free ? 'free' : item.shelf === 'diaries' ? 'diary' : 'workbook') : item.free ? 'free' : item.shelf === 'diaries' ? 'diary' : 'workbook', shelf: item.shelf,
    storeTitle: item.title, optionName: null, fileLanguage: pdf.language, practiceLanguage: item.learning, number: item.volume, allFiveColours: pdf.allColours, pages: pdf.pages || null, page: url(`/products/${item.key}`), goods: facts(item), ...saleOf(pdf.offer, controls, locale, linksOn) })));
  const taken = new Set(goods.items.map((item) => item.key)), sets = goods.series.filter((series) => !taken.has(series.key)).flatMap((series) => {
    const volumes = goods.items.filter((item) => item.series?.key === series.key).map((item) => ({ volume: item.volume, offer: item.pdfs.find((pdf) => pdf.offer?.state === 'on_sale')?.offer ?? null, item }));
    return series.sets.filter((set) => setWhole(set, volumes)).map((set): Version => { const to = set.from + set.count - 1, first = volumes.find((entry) => entry.volume === set.from)!.item, name = `${series.title} ${set.from}–${to}`;
      return { ...none, productId: series.key, option: `set-${set.from}-${to}`, type: 'studio', kind: 'workbook', shelf: series.shelf, storeTitle: series.title, optionName: null, fileLanguage: first.pdfs[0].language, practiceLanguage: series.learning, number: null,
        volume: set.from === 1 && set.count === (series.volumes ?? 12) ? 'full' : set.from === 1 && set.count === 6 ? 'half' : null, pages: null, page: url(`/products/${first.key}`), goods: { title: name, subtitle: '', summary: series.goal, category: titleOf(series.category), series: series.title, explainedIn: series.explanation }, ...saleOf(set.offer, controls, locale, linksOn) }; });
  });
  return [...editions, ...sets];
}
/** Diary editions entered in Studio, by option and language: each takes the place of the store record of the same language, as on its page. */
export const diaryEditions = (goods: Goods): { option: string; pdf: GoodsPdf }[] => [...goods.diaries].flatMap(([key, list]) => { const option = editionOption(key); return option ? list.map((pdf) => ({ option, pdf })) : []; });
