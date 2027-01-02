// The product pages on Gumroad, one record per page: its address, the language of its files and the versions it is sold in.
// Site products point at a version by rule (month, or length and date format), so one changed address moves every month or
// colour. Pure module with relative imports for node --test.
//
// The records below were read from the public pages on 2026-12-28 and every version was opened in a browser. Studio may
// store its own record instead (migration 26). An offer saved for a single product (migration 24) always comes first.
import { issues } from '../catalog.ts';
import type { Locale } from '../i18n/config.ts';
import type { Language } from '../i18n/editions.ts';
import { checkOfferUrl, currencies, offerStates, withVariant, type Currency, type Offer, type OfferState } from './offers.ts';

export type ListingKind = 'diary' | 'diary_sample' | 'workbook' | 'free';
export type ListingOption = { key: string; name: string; priceMinor: number | null; state: OfferState; /** Opening the address with this name was seen to choose it. */ checked: boolean };
export type ListingValues = { title: string; url: string; /** Of the file (explanations or printed text), never of the page that links to it. */ language: Language; state: OfferState; currency: Currency; priceMinor: number | null; allColours: boolean; options: ListingOption[] };
export type Listing = ListingValues & { id: ListingId; kind: ListingKind; link: 'ok' | 'unchecked' | 'problem' };

/** The day the records below were compared with the store. */
export const builtInCheckedOn = '2026-12-28';
const store = 'https://chrisholic.gumroad.com/l/';
const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');

/** `6-undated`, `24-dated-2027-2028`: how a diary and a version of the listing find each other. */
export const diaryOptionKey = (choice: { months: number; dated: boolean; yearFrom: number | null; yearTo: number | null }) =>
  `${choice.months}-${choice.dated ? `dated-${choice.yearFrom}-${choice.yearTo ?? choice.yearFrom}` : 'undated'}`;
const lengths = [{ months: 6, dated: false, price: 299 }, ...[1, 2, 3, 4, 5].flatMap((years) => [true, false].map((dated) => ({ months: years * 12, dated, price: [599, 999, 1399, 1799, 2099][years - 1] })))];
const diaryOptions = (name: (months: number, period: string | null) => string): ListingOption[] => lengths.map(({ months, dated, price }) => {
  const to = 2026 + months / 12, period = dated ? (to === 2027 ? '2027' : `2027–${to}`) : null;
  return { key: diaryOptionKey({ months, dated, yearFrom: dated ? 2027 : null, yearTo: dated ? to : null }), name: name(months, period), priceMinor: price, state: 'on_sale', checked: true };
});
const workbookOptions = (month: (n: number) => string, half: string, full: string): ListingOption[] => [
  ...Array.from({ length: 12 }, (_, i) => ({ key: two(i + 1), name: month(i + 1), priceMinor: 399 })), { key: 'half', name: half, priceMinor: 1599 }, { key: 'full', name: full, priceMinor: 2599 },
].map((option) => ({ ...option, state: 'on_sale', checked: true }));

const record = (kind: ListingKind, language: Language, path: string, title: string, over: Partial<ListingValues> = {}) =>
  ({ kind, title, url: `${store}${path}`, language, state: 'on_sale', currency: 'USD', priceMinor: 0, allColours: false, options: [], ...over }) as const satisfies ListingValues & { kind: ListingKind };

export const builtInListings = {
  'diary-ko': record('diary', 'ko', 'bxgvye', '하루를 모으는 다이어리 2027', { priceMinor: null, allColours: true,
    options: diaryOptions((months, period) => `${months === 6 ? '6개월' : `${months / 12}년`} ${period ? `날짜형 ${period}` : '만년형'} (5가지 색상)`) }),
  'diary-en': record('diary', 'en', 'juwpdo', 'Daily Photo Journal 2027 (English)', { priceMinor: null, allColours: true,
    options: diaryOptions((months, period) => `${months === 6 ? '6 Months' : months === 12 ? '1 Year' : `${months / 12} Years`} ${period ? `Dated ${period}` : 'Undated'}`) }),
  'diary-sample-ko': record('diary_sample', 'ko', 'xvyrag', '하루를 모으는 다이어리 2027년 1월 샘플 (무료)'),
  'diary-sample-en': record('diary_sample', 'en', 'ayfdc', 'Daily Photo Journal 2027 — Free January Sample (English)'),
  'bimoji-ko': record('workbook', 'ko', 'bimoji-japanese-handwriting', '365일 일본어 손글씨 교재', { priceMinor: null, options: workbookOptions((n) => `${n}월호`, '1~6월 묶음 (6권)', '전권 12개월 (12권 · 1,119쪽)') }),
  'bimoji-free-ko': record('free', 'ko', 'bimoji-japanese-handwriting-free', '일본어 손글씨 무료 교재'),
  'korean-handwriting-en': record('workbook', 'en', 'korean-handwriting-365-en', '365 Days of Beautiful Korean Handwriting', { priceMinor: null, options: workbookOptions((n) => enMonths[n - 1], 'January–June (6 volumes)', 'Full year, January–December (12 volumes)') }),
  'korean-free-en': record('free', 'en', 'korean-handwriting-free-en', 'Beautiful Korean Handwriting (free)'),
  'korean-handwriting-ja': record('workbook', 'ja', 'korean-handwriting-365-ja', '365日、韓国語の手書き練習（PDF）', { priceMinor: null, options: workbookOptions((n) => `${n}月号`, '1〜6月号（6冊）', '全12冊（1〜12月号）') }),
  'korean-free-ja': record('free', 'ja', 'korean-handwriting-free-ja', 'ハングル美文字練習帳 はじめての30日間 — 無料ワークブック（83ページ・PDF）'),
  'conjugation-ko': record('free', 'ko', 'japanese-conjugation-table-vol1', '일본어 활용표 1탄 | 동사 35개·형용사 30개 (40쪽 PDF)'),
} as const;
export type ListingId = keyof typeof builtInListings;
export const listingIds = Object.keys(builtInListings) as ListingId[];
export const isListingId = (value: unknown): value is ListingId => typeof value === 'string' && Object.hasOwn(builtInListings, value);
export const listingNames: Record<ListingId, string> = {
  'diary-ko': '다이어리 · 한국어판', 'diary-en': '다이어리 · 영어판', 'diary-sample-ko': '다이어리 무료 1월 샘플 · 한국어판', 'diary-sample-en': '다이어리 무료 1월 샘플 · 영어판',
  'bimoji-ko': '일본어 손글씨 월간 교재 · 한국어 해설', 'bimoji-free-ko': '일본어 손글씨 무료 교재 · 한국어 해설', 'korean-handwriting-en': '한국어 손글씨 월간 교재 · 영어 해설', 'korean-free-en': '한국어 손글씨 무료 교재 · 영어 해설',
  'korean-handwriting-ja': '한국어 손글씨 월간 교재 · 일본어 해설', 'korean-free-ja': '한국어 손글씨 무료 교재 · 일본어 해설', 'conjugation-ko': '일본어 활용표 1탄 · 한국어 설명' };
export type Listings = ReadonlyMap<ListingId, Listing>;
export const builtInListing = (id: ListingId): Listing => ({ ...builtInListings[id], options: builtInListings[id].options.map((option) => ({ ...option })), id, link: 'ok' });
export const allBuiltIn = (): Map<ListingId, Listing> => new Map(listingIds.map((id) => [id, builtInListing(id)]));

/** A version that holds several volumes. */
export const isSet = (key: string | null) => key === 'half' || key === 'full';
/** What the store pages on record hold, whatever is for sale of it just now: pages with versions to buy, their versions, the sets among those, and pages without versions. */
export function storeTally(listings: Iterable<Pick<Listing, 'options'>>): { pages: number; options: number; bundles: number; freePages: number } {
  const all = [...listings], sold = all.filter((one) => one.options.length), options = sold.flatMap((one) => one.options);
  return { pages: sold.length, options: options.length, bundles: options.filter((one) => isSet(one.key)).length, freePages: all.length - sold.length };
}

const amount = (value: unknown) => (value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100_000_000));
const line = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= max && !/[<>\u0000-\u001f\u007f]/.test(value);
/** A record as it is stored, or null when anything in it is not what it should be. */
export function listingValues(raw: unknown): ListingValues | null {
  const data = raw as Record<string, unknown> | null;
  if (!data || typeof data !== 'object' || !Array.isArray(data.options) || data.options.length > 40) return null;
  const url = checkOfferUrl('gumroad', data.url);
  if (!url.ok || url.url.includes('?') || !line(data.title, 200) || !['ko', 'en', 'ja'].includes(String(data.language)) || !Object.hasOwn(offerStates, String(data.state))
    || !Object.hasOwn(currencies, String(data.currency)) || !amount(data.price_minor) || typeof data.all_colours !== 'boolean') return null;
  const options: ListingOption[] = [];
  for (const row of data.options as Record<string, unknown>[]) {
    if (!row || !/^[a-z0-9-]{1,40}$/.test(String(row.key)) || !line(row.name, 100) || !amount(row.price_minor) || !Object.hasOwn(offerStates, String(row.state)) || options.some((other) => other.key === row.key)) return null;
    options.push({ key: String(row.key), name: row.name, priceMinor: row.price_minor as number | null, state: row.state as OfferState, checked: row.checked === true });
  }
  return { title: data.title, url: url.url, language: data.language as Language, state: data.state as OfferState, currency: data.currency as Currency, priceMinor: data.price_minor as number | null, allColours: data.all_colours, options };
}
export const storedShape = (value: ListingValues) => ({ title: value.title, url: value.url, language: value.language, state: value.state, currency: value.currency, price_minor: value.priceMinor, all_colours: value.allColours,
  options: value.options.map((option) => ({ key: option.key, name: option.name, price_minor: option.priceMinor, state: option.state, checked: option.checked })) });

export type Held = ReadonlySet<string>;
/** public.external_listings(): Studio's records in place of the built-in ones, and the products an offer row is held back for. */
export function publicListings(data: unknown): { listings: Map<ListingId, Listing>; held: Set<string> } {
  const listings = allBuiltIn(), answer = data as { listings?: unknown; held?: unknown } | null, held = new Set<string>();
  for (const row of Array.isArray(answer?.listings) ? answer.listings as Record<string, unknown>[] : []) {
    if (!isListingId(row?.id)) continue;
    const values = listingValues(row.data), kind = builtInListings[row.id].kind;
    // A record that cannot be read is not replaced by the built-in one: the owner changed it on purpose.
    listings.set(row.id, values ? { ...values, id: row.id, kind, link: row.link_state === 'ok' ? 'ok' : row.link_state === 'problem' ? 'problem' : 'unchecked' } : { ...builtInListing(row.id), link: 'problem' });
  }
  for (const row of Array.isArray(answer?.held) ? answer.held as Record<string, unknown>[] : []) if (row) held.add(`${row.slug}|${row.locale}`);
  return { listings, held };
}

/** One version of a listing as an offer. The address opens that version only when it was seen to; otherwise the page opens and the buyer is told its name. */
export function listingOffer(listing: Listing | undefined, key: string | null): Offer | null {
  if (!listing) return null;
  const option = key === null ? null : listing.options.find((item) => item.key === key);
  if (option === undefined || listing.link !== 'ok') return null;
  const state = listing.state !== 'on_sale' ? listing.state : option?.state ?? 'on_sale';
  if (state === 'preparing') return null;
  const price = option ? option.priceMinor : listing.priceMinor;
  return { platform: 'gumroad', locale: 'all', state, url: state !== 'on_sale' ? null : option?.checked ? withVariant(listing.url, option.name) : listing.url, priceMode: price === null ? 'at_seller' : 'exact', priceMinor: price,
    currency: price === null ? null : listing.currency, buttonLabel: null, listing: listing.id, language: listing.language, option: option?.name ?? null, direct: option?.checked ?? false, allColours: listing.allColours, title: listing.title };
}

/** Which language's diary a page offers first. There is no Japanese diary: the Japanese page names both. */
export const diaryLanguages: Record<Locale, readonly ('ko' | 'en')[]> = { ko: ['ko', 'en'], en: ['en', 'ko'], ja: ['ko', 'en'] };

type Diary = { durationMonths: number | null; dated: boolean | null; yearFrom: number | null; yearTo: number | null };
const issueMonths = new Map(issues.map((issue) => [issue.slug, issue.month]));
/** The workbook listing and version of a built-in workbook page. */
export function workbookRef(slug: string): { id: 'bimoji-ko' | 'korean-handwriting-en' | 'korean-handwriting-ja'; key: string } | null {
  const month = issueMonths.get(slug), korean = /^korean-handwriting-(ja-)?(0[1-9]|1[0-2])$/.exec(slug);
  return month ? { id: 'bimoji-ko', key: two(month) } : korean ? { id: korean[1] ? 'korean-handwriting-ja' : 'korean-handwriting-en', key: korean[2] } : null;
}
/** The records and versions that stand behind a product on a page in this language, best match first. */
export function listingRefs(slug: string, locale: Locale, diary?: { series: string | null; diary: Diary } | null): { id: ListingId; key: string }[] {
  const book = workbookRef(slug);
  if (book) return [book];
  if (diary?.series !== 'coconenne-diary' || !diary.diary.durationMonths || diary.diary.dated === null) return [];
  const key = diaryOptionKey({ months: diary.diary.durationMonths, dated: diary.diary.dated, yearFrom: diary.diary.yearFrom, yearTo: diary.diary.yearTo });
  return diaryLanguages[locale].map((language) => ({ id: `diary-${language}` as const, key }));
}
/** What the listings offer for a product on a page in this language, best match first. */
export const listedOffers = (listings: Listings, slug: string, locale: Locale, diary?: { series: string | null; diary: Diary } | null): Offer[] =>
  listingRefs(slug, locale, diary).map(({ id, key }) => listingOffer(listings.get(id), key)).filter((offer) => offer !== null);
/** Six and twelve volumes at once, for a workbook page. */
export function setOffers(listings: Listings, slug: string): { key: 'half' | 'full'; offer: Offer }[] {
  const book = workbookRef(slug), listing = book && listings.get(book.id);
  return listing ? (['half', 'full'] as const).flatMap((key) => { const offer = listingOffer(listing, key); return offer?.state === 'on_sale' ? [{ key, offer }] : []; }) : [];
}
export const sampleOffers = (listings: Listings, locale: Locale): Offer[] => diaryLanguages[locale].map((language) => listingOffer(listings.get(`diary-sample-${language}`), null)).filter((offer) => offer?.state === 'on_sale') as Offer[];
export const freeOffer = (listings: Listings, id: ListingId): Offer | null => { const offer = listingOffer(listings.get(id), null); return offer?.state === 'on_sale' ? offer : null; };
