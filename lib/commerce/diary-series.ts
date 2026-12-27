// Diary series (DEC-069). Pure and deterministic; relative imports so node --test can load it.
// A product belongs to a series only when an operator assigned it (products.series). Each member stays its own
// sellable product: this module only decides how published members are offered together. It receives only
// public catalog rows (published products), so it never sees drafts, private details or file data.
import { diaryColours, diaryLineup, koDiaryWords, type DiaryWords } from './diary.ts';
import type { SaleItem } from './readiness.ts';

/** Series this site knows how to present. Members of an unknown series code are shown as separate products. */
export const knownSeries: Record<string, { name: string; durations: readonly { months: number; dated: boolean; undated: boolean }[]; colours: readonly string[] }> = {
  'coconenne-diary': { name: '하루를 모으는 다이어리', durations: diaryLineup, colours: Object.keys(diaryColours) },
};
export const DIARY_SERIES = 'coconenne-diary';

/**
 * What one SKU stands for: duration, undated or a dated record period, colour. A customer-facing diary product
 * (an “edition”) is one series + duration + format + record period; only the colour is chosen within it
 * (owner clarification, session 49).
 */
export type Choice = { months: number; dated: boolean; yearFrom: number | null; yearTo: number | null; monthFrom: number | null; monthTo: number | null; colour: string };

/** The choice a member stands for, or null when its details are incomplete (then it is never grouped). */
export function choiceOf(item: Pick<SaleItem, 'diary'>): Choice | null {
  const { durationMonths, dated, yearFrom, yearTo, colour } = item.diary;
  if (!durationMonths || dated === null || !colour?.trim()) return null;
  if (dated && yearFrom === null) return null;
  return { months: durationMonths, dated, yearFrom: dated ? yearFrom : null, yearTo: dated ? yearTo ?? yearFrom : null,
    monthFrom: dated ? item.diary.monthFrom ?? null : null, monthTo: dated ? item.diary.monthTo ?? null : null, colour: colour.trim().toLowerCase() };
}
const two = (month: number | null) => (month === null ? '' : `.${String(month).padStart(2, '0')}`);
/**
 * 'undated' or the exact record period, e.g. 'dated-2027.01-2027.12' ('dated-2027-2028' when months are unset).
 * Two dated SKUs with different periods are different products and never share a card or a colour choice.
 */
export const formatKey = (choice: Choice) => (choice.dated ? `dated-${choice.yearFrom}${two(choice.monthFrom)}-${choice.yearTo}${two(choice.monthTo)}` : 'undated');
/** “2027”, “2027–2029”, or “2027.03–2028.02” when the period does not run January to December. */
export function periodLabel(choice: Choice) {
  const whole = (choice.monthFrom === null || choice.monthFrom === 1) && (choice.monthTo === null || choice.monthTo === 12);
  if (!whole) return `${choice.yearFrom}${two(choice.monthFrom)}–${choice.yearTo}${two(choice.monthTo)}`;
  return choice.yearTo !== null && choice.yearTo !== choice.yearFrom ? `${choice.yearFrom}–${choice.yearTo}` : `${choice.yearFrom}`;
}
/** “2027 날짜형” or “만년형”. */
export const formatLabel = (choice: Choice, words: DiaryWords = koDiaryWords) => (choice.dated ? words.datedPeriod(periodLabel(choice)) : words.undated);
/** “하루를 모으는 다이어리 1년 · 2027 날짜형”, “… 1년 · 만년형”. `series` is the series code. */
export const editionName = (series: string, choice: Choice, words: DiaryWords = koDiaryWords) =>
  words.edition(words.series[series] ?? knownSeries[series]?.name ?? series, words.duration(choice.months), formatLabel(choice, words));
/** One customer-facing product of a series: everything but the colour. */
export const editionKey = (series: string, choice: Choice) => `${series}|${choice.months}|${formatKey(choice)}`;
const choiceKey = (choice: Choice) => `${choice.months}|${formatKey(choice)}|${choice.colour}`;

export type Member = { item: SaleItem; choice: Choice };

/**
 * Published members of a known series, each with its choice. Members with incomplete details, and any two
 * members claiming the same choice (the database forbids this; checked again here), are left out rather
 * than guessed between.
 */
export function seriesMembers(items: Iterable<SaleItem>, series: string | null): Member[] {
  if (!series || !knownSeries[series]) return [];
  const list = [...items].filter((item) => item.category === 'diary' && item.series === series)
    .map((item) => ({ item, choice: choiceOf(item) })).filter((entry): entry is Member => entry.choice !== null);
  const counts = new Map<string, number>();
  for (const entry of list) counts.set(choiceKey(entry.choice), (counts.get(choiceKey(entry.choice)) ?? 0) + 1);
  return list.filter((entry) => counts.get(choiceKey(entry.choice)) === 1)
    .sort((a, b) => a.item.sortOrder - b.item.sortOrder || a.item.slug.localeCompare(b.item.slug));
}

/** One colour button: a link to exactly one product of the same edition, or no link with the reason. */
export type Option = { key: string; label: string; slug: string | null; current: boolean; note: string | null };
/** Another edition of the series: a separate product, never a purchase option of this one. */
export type Related = { key: string; name: string; slug: string; price: string };
/** name: the shared product name (the card title and the detail-page heading); colour: the selected SKU's colour label. */
export type EditionView = { name: string; colour: string; colours: Option[]; related: Related[] };

/** Lowest and highest price among members that can be ordered now; null when none can. */
export function priceRange(items: readonly SaleItem[]): { min: number; max: number } | null {
  const prices = items.filter((item) => item.orderable && item.price !== null).map((item) => item.price as number);
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null;
}
const priceText = (items: readonly SaleItem[], won: (amount: number) => string, words: DiaryWords = koDiaryWords) => {
  // Sold on an outside platform: the line each colour has there, or that it is on sale when the colours differ.
  const outside = items.filter((item) => item.outside), open = outside.filter((item) => item.orderable);
  if (outside.length) {
    const texts = new Set((open.length ? open : outside).map((item) => item.outside!.text));
    return texts.size === 1 ? [...texts][0] : open.length ? words.onSale : words.notOnSale;
  }
  const range = priceRange(items);
  return !range ? words.notOnSale : range.min === range.max ? won(range.min) : `${won(range.min)}–${won(range.max)}`;
};

/**
 * The product page view of `current`: its edition's name, the colours of exactly that edition (a colour with no
 * published SKU there has no link and says so; nothing is substituted), and the other editions of the series as
 * separate related products (each links to the same colour when that SKU is published, else its first orderable
 * SKU). Duration, date format and record period are never purchase options.
 */
export function diaryOptions(members: readonly Member[], current: SaleItem, won: (amount: number) => string = String, words: DiaryWords = koDiaryWords): EditionView | null {
  const self = members.find((entry) => entry.item.slug === current.slug);
  const spec = current.series ? knownSeries[current.series] : undefined;
  if (!self || !spec || !current.series) return null;
  const key = editionKey(current.series, self.choice);
  const same = members.filter((entry) => editionKey(current.series!, entry.choice) === key);
  const colours = [...new Set([...spec.colours, ...same.map((entry) => entry.choice.colour)])].map((colour): Option => {
    if (colour === self.choice.colour) return { key: colour, label: words.colour(colour), slug: current.slug, current: true, note: null };
    const hit = same.find((entry) => entry.choice.colour === colour);
    return { key: colour, label: words.colour(colour), slug: hit?.item.slug ?? null, current: false, note: hit ? null : words.colourPreparing };
  });
  const others = new Map<string, Member[]>();
  for (const entry of members) {
    const other = editionKey(current.series, entry.choice);
    if (other !== key) others.set(other, [...(others.get(other) ?? []), entry]);
  }
  const related = [...others].sort(([, a], [, b]) => a[0].choice.months - b[0].choice.months || Number(b[0].choice.dated) - Number(a[0].choice.dated)
    || formatKey(a[0].choice).localeCompare(formatKey(b[0].choice))).map(([relatedKey, list]): Related => {
    const target = list.find((entry) => entry.choice.colour === self.choice.colour) ?? list.find((entry) => entry.item === defaultMember(list[0].choice, list.map((m) => m.item)))!;
    return { key: relatedKey, name: editionName(current.series!, list[0].choice, words), slug: target.item.slug, price: priceText(list.map((entry) => entry.item), won, words) };
  });
  return { name: editionName(current.series, self.choice, words), colour: words.colour(self.choice.colour), colours, related };
}

/**
 * Card colours (DEC-074). Each edition's card shows one of four everyday colours by default, chosen from the
 * edition's identity alone (duration, date format, first year), never from the list order or a filter, so cards are
 * varied across products and the same card shows the same colour on every visit and filter. aqua_2027 is the
 * hover/focus preview colour. Only SKUs actually listed (published) in the exact edition are ever used.
 */
export const cardColours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige'] as const;
export const previewColour = 'aqua_2027';
/** Preferred default colour of an edition: 6개월 0, 1년 날짜형 1, 1년 만년형 2, 2년 날짜형 3, … (mod 4); dated editions of a later first year shift by the year difference. */
export function preferredColour(choice: Pick<Choice, 'months' | 'dated' | 'yearFrom'>): string {
  const ordinal = (choice.months % 12 === 0 ? (choice.months / 12) * 2 - (choice.dated ? 1 : 0) : Math.round(choice.months / 6) - 1)
    + (choice.dated && choice.yearFrom ? choice.yearFrom - 2027 : 0);
  return cardColours[((ordinal % 4) + 4) % 4];
}
/**
 * The listed member a card shows and links to by default: among members that can be ordered now (else all
 * listed members), the preferred colour, else the next of the four colours in turn, else the first in display
 * order (e.g. only aqua_2027 listed). Deterministic; never a member of another edition.
 */
export function defaultMember(choice: Pick<Choice, 'months' | 'dated' | 'yearFrom'>, members: readonly SaleItem[]): SaleItem {
  const pool = members.some((item) => item.orderable) ? members.filter((item) => item.orderable) : members;
  const start = cardColours.indexOf(preferredColour(choice) as (typeof cardColours)[number]);
  for (let step = 0; step < cardColours.length; step += 1) {
    const hit = pool.find((item) => choiceOf(item)?.colour === cardColours[(start + step) % cardColours.length]);
    if (hit) return hit;
  }
  return pool[0];
}

/** A catalog entry: one card per edition of a known series (its listed colours), or one product. */
export type CatalogEntry =
  | { kind: 'edition'; key: string; name: string; choice: Choice; members: SaleItem[]; representative: SaleItem }
  | { kind: 'item'; item: SaleItem };

/**
 * Groups listed (published, already filtered) diaries. Members of a known series with complete details form one
 * card per edition (series + duration + format + record period) that links to its default listed member
 * (`defaultMember`: a fixed everyday colour per edition), so a colour-filtered list opens that colour.
 * Incomplete details, unknown series and two listed SKUs claiming the same choice are never merged: each such
 * product keeps its own card. Everything else stays one card per product, in the original order.
 */
export function groupCatalog(items: readonly SaleItem[], words: DiaryWords = koDiaryWords): CatalogEntry[] {
  const choices = new Map(items.map((item) => [item.slug, item.category === 'diary' && item.series && knownSeries[item.series] ? choiceOf(item) : null]));
  const claims = new Map<string, number>();
  for (const item of items) {
    const choice = choices.get(item.slug);
    if (choice) claims.set(`${item.series}|${choiceKey(choice)}`, (claims.get(`${item.series}|${choiceKey(choice)}`) ?? 0) + 1);
  }
  const out: CatalogEntry[] = [];
  const seen = new Map<string, Extract<CatalogEntry, { kind: 'edition' }>>();
  for (const item of items) {
    const choice = choices.get(item.slug);
    if (!choice || claims.get(`${item.series}|${choiceKey(choice)}`) !== 1) { out.push({ kind: 'item', item }); continue; }
    const key = editionKey(item.series!, choice);
    const entry = seen.get(key);
    if (entry) { entry.members.push(item); continue; }
    const created = { kind: 'edition' as const, key, name: editionName(item.series!, choice, words), choice, members: [item], representative: item };
    seen.set(key, created);
    out.push(created);
  }
  for (const entry of seen.values()) entry.representative = defaultMember(entry.choice, entry.members);
  return out;
}

/** Card line for an edition: its format and period, and the colours listed (from the public catalog only). */
export function editionSummary(choice: Choice, members: readonly SaleItem[], words: DiaryWords = koDiaryWords) {
  const colours = [...new Set(members.map((item) => choiceOf(item)?.colour).filter((colour): colour is string => !!colour))];
  const period = words.summaryPeriod(choice, choice.dated ? periodLabel(choice) : '');
  return `${period}${words.separator}${colours.length === 1 ? words.colour(colours[0]) : words.colourCount(colours.length)}`;
}

/**
 * What a catalog card shows. Prices come only from products that can be ordered now. `preview` is the listed
 * aqua_2027 SKU of the same edition, shown on desktop hover or keyboard focus as a picture only (the link stays
 * `slug`); none when previews are off (an active colour filter), aqua is not listed, or it is the default itself.
 * `colours` is how many colours the edition lists, for the accessible name.
 */
export type CatalogCard = { key: string; slug: string; title: string; summary: string; price: string; coverPath: string | null; series: boolean;
  colours: number; colourLabel: string | null; preview: { slug: string; coverPath: string } | null };
export function catalogCards(items: readonly SaleItem[], won: (amount: number) => string, summaryOf: (item: SaleItem) => string,
  options: { previews?: boolean } = {}, words: DiaryWords = koDiaryWords): CatalogCard[] {
  const previews = options.previews ?? true;
  return groupCatalog(items, words).map((entry) => {
    if (entry.kind === 'item') {
      const { item } = entry;
      return { key: item.slug, slug: item.slug, title: item.title, summary: summaryOf(item), coverPath: item.coverPath, series: false,
        price: priceText([item], won, words), colours: 1, colourLabel: null, preview: null };
    }
    const colours = [...new Set(entry.members.map((item) => choiceOf(item)?.colour))];
    const aqua = previews ? entry.members.find((item) => choiceOf(item)?.colour === previewColour) : undefined;
    const shown = entry.representative;
    return { key: `edition:${entry.key}`, slug: shown.slug, title: entry.name, coverPath: shown.coverPath, series: true,
      summary: editionSummary(entry.choice, entry.members, words), price: priceText(entry.members, won, words), colours: colours.length,
      colourLabel: colours.length === 1 ? words.colour(colours[0]!) : null,
      preview: aqua && aqua !== shown && aqua.coverPath && aqua.coverPath !== shown.coverPath ? { slug: aqua.slug, coverPath: aqua.coverPath } : null };
  });
}
