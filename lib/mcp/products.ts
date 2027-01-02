// What the telephone assistant may say about products: every version of the store's product pages with the price and state the
// site itself shows. Pure module with relative imports. There is no price list here: prices come from the records Studio keeps,
// through the same function the pages use (lib/commerce/outside.ts).
import { issues } from '../catalog.ts';
import { allClosed, controlledListings, saleControlsFrom, sellsIn, type SaleControls } from '../commerce/controls.ts';
import { diaryOptionKey, listingOffer, publicListings, workbookRef, type Listing, type ListingId } from '../commerce/listings.ts';
import { moneyText, publicOffers, type Currency, type Offer, type OfferView, type PriceMode } from '../commerce/offers.ts';
import { outsideViews, workbookSlugs } from '../commerce/outside.ts';
import { saleItems, type SaleRow } from '../commerce/readiness.ts';
import { koreanFreeEntry, koreanFreePath, koreanJaEntries, koreanJaFreePath, koreanSeriesEntries } from '../i18n/catalog/korean-series.ts';
import { localePath, type Locale } from '../i18n/config.ts';
import type { Language } from '../i18n/editions.ts';
import { diaryEditions, goodsOf, goodsVersions, saleOf } from './goods.ts';

/** `public.mcp_open` for the product tools: answers of the functions the pages read, nothing else. */
export type CatalogueAnswer = { controls: unknown; offers: unknown; listings: unknown; hidden: unknown; catalog: unknown; languages: unknown; check: unknown;
  /** Rows of public.content_public for products registered in Studio. Null: they could not be read. Left out: this host does not ask. */ goods?: unknown };
export type Kind = 'diary' | 'workbook' | 'free';
/** What a product is. Never told from the language it teaches. `studio`: registered there, and described by what was written there. */
export type ProductType = 'diary' | 'diary_sample' | 'handwriting' | 'conjugation_table' | 'studio';
export type SaleState = 'on_sale' | 'paused' | 'ended' | 'preparing' | 'not_public';
/** Why it cannot be bought from the site now. `site_*` and `language_*` are switches of this site and say nothing about the store. */
export type Reason = 'site_sales_off' | 'language_sales_off' | 'free_links_off' | 'product_not_on_sale' | 'link_not_checked' | 'site_language_closed' | 'hidden' | 'no_offer';
export type Version = {
  productId: string; option: string | null; type: ProductType; kind: Kind; shelf: 'books' | 'diaries'; storeTitle: string; optionName: string | null;
  /** Language of the text inside the file. For workbooks: the language of the explanations. */
  fileLanguage: string; practiceLanguage: string | null; durationMonths: number | null; dated: boolean | null; years: string | null; volume: string | null; /** Number within a series that is not monthly. */ number: number | null;
  /** The published words of a product registered in Studio. */
  goods: { title: string; subtitle: string; summary: string; category: string | null; series: string | null; explainedIn: string | null } | null;
  allFiveColours: boolean; pages: number | null; page: string;
  sale: SaleState; reason: Reason | null; notice: string | null;
  price: { mode: PriceMode; minor: number; currency: Currency } | null;
  /** `differs`, `missing`: the store's page showed another price, or was not there, when the operator last looked and the site's price has not changed since. */
  storeCheck: 'same' | 'differs' | 'missing' | 'not_checked'; url: string | null; direct: boolean;
};

export type CheckRow = { listing: string; option: string | null; site: number | null; store: number | null; result: 'same' | 'different' | 'missing' | 'unknown' };
export function checkRows(check: unknown): CheckRow[] {
  const rows = (check as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? rows.filter((row) => row && typeof row === 'object' && typeof row.listing === 'string') as CheckRow[] : [];
}
const practice: Partial<Record<ListingId, Language>> = { 'bimoji-ko': 'ja', 'bimoji-free-ko': 'ja', 'conjugation-ko': 'ja', 'korean-handwriting-en': 'ko', 'korean-free-en': 'ko', 'korean-handwriting-ja': 'ko', 'korean-free-ja': 'ko' };
/** What each page of the store sells: a fact of that page, like its language. */
const types: Record<ListingId, ProductType> = { 'diary-ko': 'diary', 'diary-en': 'diary', 'diary-sample-ko': 'diary_sample', 'diary-sample-en': 'diary_sample', 'bimoji-ko': 'handwriting', 'bimoji-free-ko': 'handwriting', 'korean-handwriting-en': 'handwriting', 'korean-free-en': 'handwriting',
  'korean-handwriting-ja': 'handwriting', 'korean-free-ja': 'handwriting', 'conjugation-ko': 'conjugation_table' };
const freePages: Partial<Record<ListingId, string>> = { 'diary-sample-ko': '/diaries', 'diary-sample-en': '/diaries', 'bimoji-free-ko': '/free-workbook', 'conjugation-ko': '/free-workbook', 'korean-free-en': koreanFreePath, 'korean-free-ja': koreanJaFreePath };
/** Editions whose pages exist only while that language of the site is open (lib/i18n/editions.ts). */
const needs: Partial<Record<ListingId, Locale>> = { 'korean-handwriting-en': 'en', 'korean-free-en': 'en', 'korean-handwriting-ja': 'ja', 'korean-free-ja': 'ja' };
const pagesOf = new Map<string, number>([...issues.map((issue) => [issue.slug, issue.pages] as const), ...[...koreanSeriesEntries, ...koreanJaEntries].map((entry) => [entry.slug!, entry.pages] as const)]);
const path = (url: string) => url.split('?')[0];

export type Catalogue = { versions: Version[]; controls: SaleControls; languages: Locale[]; checkedAt: string | null; /** Product pages of the website in this language. */ sitePages: number; /** False: products registered in Studio could not be read just now. */ whole: boolean };
/** Every version as a page in this language offers it, or null when the answer is not what it should be: then nothing may be said. */
export function catalogueFrom(data: CatalogueAnswer, locale: Locale, origin: string, linksOn = true): Catalogue | null {
  if (data.controls === undefined || !Array.isArray(data.catalog) || !Array.isArray(data.hidden) || !Array.isArray(data.languages) || !data.listings || typeof data.listings !== 'object' || !Array.isArray((data.listings as { listings?: unknown }).listings) || !Array.isArray(data.offers)) return null;
  const read = saleControlsFrom(data.controls), controls = read ?? allClosed;
  if (!read) return null;
  const languages = (['ko', 'en', 'ja'] as const).filter((code) => code === 'ko' || (data.languages as unknown[]).includes(code));
  const open = languages.includes(locale), items = saleItems(data.catalog as SaleRow[]), hidden = new Set((data.hidden as unknown[]).map(String));
  const pages = publicListings(data.listings);
  const views = outsideViews({ items, stored: linksOn ? publicOffers(data.offers) : new Map(), pages: linksOn ? pages : null, hidden, controls, locale }), shown = linksOn ? controlledListings(pages.listings, controls, locale) : new Map<ListingId, Listing>();
  const slugs = new Map<string, string[]>(), add = (id: string, key: string, slug: string) => slugs.set(`${id}|${key}`, [...(slugs.get(`${id}|${key}`) ?? []), slug]);
  for (const item of items.values()) if (item.series === 'coconenne-diary' && item.diary.durationMonths && item.diary.dated !== null)
    for (const id of ['diary-ko', 'diary-en']) add(id, diaryOptionKey({ months: item.diary.durationMonths, dated: item.diary.dated, yearFrom: item.diary.yearFrom, yearTo: item.diary.yearTo }), item.slug);
  for (const slug of workbookSlugs) { const ref = workbookRef(slug)!; add(ref.id, ref.key, slug); }
  const checks = checkRows(data.check), store = (listing: Listing, option: string | null, minor: number | null): Version['storeCheck'] => {
    const row = checks.find((item) => item.listing === listing.id && item.option === option);
    return !row || row.site !== minor || row.result === 'unknown' ? 'not_checked' : row.result === 'same' ? 'same' : row.result === 'missing' ? 'missing' : 'differs';
  };
  const url = (to: string) => `${origin}${localePath(locale, to)}`;

  const goods = data.goods === undefined ? null : goodsOf(data.goods, locale), stored = [...pages.listings.values()].flatMap((listing) => (listing.options.length ? listing.options.map((option) => option.key) : [null]).map((key): Version => {
    const option = listing.options.find((item) => item.key === key) ?? null, kind: Kind = listing.kind === 'diary' || listing.kind === 'workbook' ? listing.kind : 'free';
    const diary = listing.kind === 'diary' && key ? /^(\d+)-(?:dated-(\d{4})-(\d{4})|undated)$/.exec(key) : null, set = key === 'half' || key === 'full';
    const own = key === null ? [] : listing.kind === 'workbook' && set ? workbookSlugs.filter((slug) => workbookRef(slug)?.id === listing.id) : slugs.get(`${listing.id}|${key}`) ?? [];
    const visible = own.filter((slug) => views.has(slug)), single = own.length === 1 ? own[0] : null;
    const base = { productId: listing.id as string, option: key, type: types[listing.id], kind, shelf: types[listing.id].startsWith('diary') ? 'diaries' as const : 'books' as const, number: types[listing.id] === 'conjugation_table' ? 1 : null, goods: null, storeTitle: listing.title, optionName: option?.name ?? null, fileLanguage: listing.language, practiceLanguage: practice[listing.id] ?? null,
      durationMonths: diary ? Number(diary[1]) : null, dated: diary ? !!diary[2] : null, years: diary?.[2] ? (diary[2] === diary[3] ? diary[2] : `${diary[2]}-${diary[3]}`) : null, volume: listing.kind === 'workbook' ? key : null,
      allFiveColours: listing.allColours, pages: single ? pagesOf.get(single) ?? null : listing.id === 'korean-free-en' ? koreanFreeEntry.pages : null,
      page: url(kind === 'free' ? freePages[listing.id]! : visible[0] ? (listing.kind === 'diary' ? `/products/${visible[0]}` : `/books/${visible[0]}`) : kind === 'diary' ? '/diaries' : '/books') };
    const no = (sale: SaleState, reason: Reason, notice: string | null = null): Version => ({ ...base, sale, reason, notice, price: null, storeCheck: 'not_checked', url: null, direct: false });
    if (!open || (needs[listing.id] && !languages.includes(needs[listing.id]!))) return no('not_public', 'site_language_closed');
    const yes = (offer: Offer): Version => {
      const price = offer.priceMinor !== null && offer.currency ? { mode: offer.priceMode, minor: offer.priceMinor, currency: offer.currency } : null;
      return { ...base, sale: 'on_sale', reason: null, notice: null, price, storeCheck: store(listing, key, price?.minor ?? null), url: offer.url, direct: offer.direct ?? false };
    };
    /** From the record itself: free files, and six or twelve volumes at once. */
    const record = (): Version => {
      const offer = listingOffer(shown.get(listing.id), key);
      if (offer?.state === 'on_sale') return yes(offer);
      if (!shown.has(listing.id)) return kind === 'free' ? no('paused', 'free_links_off') : no('paused', controls.all ? 'language_sales_off' : 'site_sales_off', controls[`notice_${locale}`]);
      return listing.link !== 'ok' ? no('preparing', 'link_not_checked') : offer ? no(offer.state === 'ended' ? 'ended' : 'paused', 'product_not_on_sale') : no('preparing', listing.state === 'preparing' ? 'product_not_on_sale' : 'no_offer');
    };
    if (kind === 'free') return record();
    if (!visible.length) return no('not_public', 'hidden'); // hidden, a draft or not there yet: a caller is not told which
    if (set) return record();
    // The pages this version is sold on: the five colours of a diary, one volume of a workbook. They have to agree.
    const found = visible.map((slug): Version => {
      const view: OfferView = views.get(slug)!;
      const offer = view.state === 'on_sale' && (view.offers.find((item) => item.listing === listing.id) ?? view.offers.find((item) => !item.listing && item.url && path(item.url) === path(listing.url)));
      if (offer) return yes(offer);
      // A diary page can go on selling the other edition: what this one's own record says comes first.
      const own = record();
      return own.sale !== 'on_sale' ? own : no(view.state === 'ended' ? 'ended' : view.state === 'preparing' ? 'preparing' : 'paused', 'product_not_on_sale');
    });
    const selling = found.filter((item) => item.sale === 'on_sale'), first = selling[0] ?? found[0];
    if (selling.length && selling.some((item) => item.price?.minor !== first.price?.minor || item.price?.currency !== first.price?.currency || item.price?.mode !== first.price?.mode)) return { ...first, price: null };
    return first;
  }));
  const versions = goods && open ? [...withDiaries(stored), ...goodsVersions(goods, { controls, locale, linksOn, url })] : stored;
  return { versions, controls, languages, checkedAt: (data.check as { at?: string } | null)?.at ?? null, sitePages: views.size + (goods?.items.length ?? 0), whole: data.goods === undefined || goods !== null };

  function withDiaries(list: Version[]): Version[] {
    const out = [...list];
    for (const { option, pdf } of diaryEditions(goods!)) {
      const like = list.find((item) => item.type === 'diary' && item.option === option && item.sale !== 'not_public');
      if (!like) continue; // no colour of this diary is public
      const at = out.findIndex((item) => item.type === 'diary' && item.option === option && item.fileLanguage === pdf.language), productId = `diary-${pdf.language}`;
      const own: Version = { ...like, ...(at >= 0 && out[at]), productId, fileLanguage: pdf.language, pages: pdf.pages || null, allFiveColours: pdf.allColours, ...(at < 0 && { storeTitle: { ko: '다이어리', en: 'Diary', ja: 'ダイアリー' }[locale], optionName: null }), ...saleOf(pdf.offer, controls, locale, linksOn) };
      if (at >= 0) out[at] = own; else out.push(own);
    }
    return out;
  }
}

/** A price that may be said, or why not. */
export const priceOf = (item: Version) => item.sale !== 'on_sale' ? null : item.price === null || !['exact', 'from', 'about'].includes(item.price.mode) || item.storeCheck === 'differs' || item.storeCheck === 'missing' ? 'unconfirmed' as const : item.price;
const unit: Record<Currency, Record<Locale, string>> = { USD: { ko: '달러', en: ' US dollars', ja: 'ドル' }, KRW: { ko: '원', en: ' Korean won', ja: 'ウォン' }, JPY: { ko: '엔', en: ' Japanese yen', ja: '円' }, EUR: { ko: '유로', en: ' euros', ja: 'ユーロ' } };
export const spoken = (minor: number, currency: Currency, locale: Locale) => { const digits = currency === 'KRW' || currency === 'JPY' ? 0 : 2; return `${(minor / 10 ** digits).toFixed(digits)}${unit[currency][locale]}`; };
export const shownPrice = (minor: number, currency: Currency, locale: Locale) => moneyText(minor, currency, locale);
