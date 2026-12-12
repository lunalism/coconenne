// Diary series (DEC-069). Pure and deterministic; relative imports so node --test can load it.
// A product belongs to a series only when an operator assigned it (products.series). Each member stays its own
// sellable product: this module only decides how published members are offered together. It receives only
// public catalog rows (published products), so it never sees drafts, private details or file data.
import { colourLabel, diaryColours, diaryLineup, durationLabel } from './diary.ts';
import type { SaleItem } from './readiness.ts';

/** Series this site knows how to present. Members of an unknown series code are shown as separate products. */
export const knownSeries: Record<string, { name: string; durations: readonly { months: number; dated: boolean; undated: boolean }[]; colours: readonly string[] }> = {
  'coconenne-diary': { name: '하루를 모으는 다이어리', durations: diaryLineup, colours: Object.keys(diaryColours) },
};
export const DIARY_SERIES = 'coconenne-diary';

/** What a customer chooses: duration, undated or a dated year range, colour. */
export type Choice = { months: number; dated: boolean; yearFrom: number | null; yearTo: number | null; colour: string };

/** The choice a member stands for, or null when its details are incomplete (then it is never grouped). */
export function choiceOf(item: Pick<SaleItem, 'diary'>): Choice | null {
  const { durationMonths, dated, yearFrom, yearTo, colour } = item.diary;
  if (!durationMonths || dated === null || !colour) return null;
  if (dated && yearFrom === null) return null;
  return { months: durationMonths, dated, yearFrom: dated ? yearFrom : null, yearTo: dated ? yearTo ?? yearFrom : null, colour: colour.trim().toLowerCase() };
}
/** 'undated' or 'dated-2027-2028': the date-format option. */
export const formatKey = (choice: Choice) => (choice.dated ? `dated-${choice.yearFrom}-${choice.yearTo}` : 'undated');
const years = (choice: Choice) => (choice.yearTo !== null && choice.yearTo !== choice.yearFrom ? `${choice.yearFrom}–${choice.yearTo}` : `${choice.yearFrom}`);
export const formatLabel = (choice: Choice) => (choice.dated ? `날짜 있음 (${years(choice)})` : '날짜 없음');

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
  const key = (choice: Choice) => `${choice.months}|${formatKey(choice)}|${choice.colour}`;
  const counts = new Map<string, number>();
  for (const entry of list) counts.set(key(entry.choice), (counts.get(key(entry.choice)) ?? 0) + 1);
  return list.filter((entry) => counts.get(key(entry.choice)) === 1)
    .sort((a, b) => a.item.sortOrder - b.item.sortOrder || a.item.slug.localeCompare(b.item.slug));
}

/** One option button: a link to exactly one product, or no link with the reason. */
export type Option = { key: string; label: string; slug: string | null; current: boolean; note: string | null };
export type OptionGroup = { name: '기간' | '날짜' | '색상'; options: Option[] };

/**
 * Option groups for the product page of `current`. Changing one option keeps the other two exactly; if no
 * published member has that exact combination, the option has no link and says why. Nothing is ever
 * substituted (another colour, duration or date format). A dated choice with several year ranges for the new
 * duration keeps the same start year only if exactly one matches; otherwise the option asks to choose the date
 * format first.
 */
export function diaryOptions(members: readonly Member[], current: SaleItem): OptionGroup[] | null {
  const self = members.find((entry) => entry.item.slug === current.slug);
  const spec = current.series ? knownSeries[current.series] : undefined;
  if (!self || !spec) return null;
  const cur = self.choice;
  const find = (pred: (choice: Choice) => boolean) => members.filter((entry) => pred(entry.choice));

  const durations = [...new Set([...spec.durations.map((entry) => entry.months), ...members.map((entry) => entry.choice.months)])].sort((a, b) => a - b);
  const durationOptions = durations.map((months): Option => {
    if (months === cur.months) return { key: String(months), label: durationLabel(months), slug: current.slug, current: true, note: null };
    const sameColour = find((choice) => choice.months === months && choice.colour === cur.colour && choice.dated === cur.dated);
    let hit: Member | undefined;
    if (!cur.dated) hit = sameColour[0];
    else {
      const sameStart = sameColour.filter((entry) => entry.choice.yearFrom === cur.yearFrom);
      hit = sameColour.length === 1 ? sameColour[0] : sameStart.length === 1 ? sameStart[0] : undefined;
      if (!hit && sameColour.length > 1) return { key: String(months), label: durationLabel(months), slug: null, current: false, note: '날짜 범위를 먼저 고르세요' };
    }
    if (hit) return { key: String(months), label: durationLabel(months), slug: hit.item.slug, current: false, note: null };
    const lineup = spec.durations.find((entry) => entry.months === months);
    const note = lineup && cur.dated && !lineup.dated ? '날짜 없는 판만 있음' : lineup && !cur.dated && !lineup.undated ? '날짜 있는 판만 있음' : '준비 중';
    return { key: String(months), label: durationLabel(months), slug: null, current: false, note };
  });

  // Date formats for the current duration: undated, and each dated year range a published member has.
  const lineup = spec.durations.find((entry) => entry.months === cur.months);
  const formats = new Map<string, { label: string; choice: Choice | null }>();
  if (lineup?.undated || find((choice) => choice.months === cur.months && !choice.dated).length) formats.set('undated', { label: '날짜 없음', choice: null });
  for (const entry of find((choice) => choice.months === cur.months && choice.dated)) formats.set(formatKey(entry.choice), { label: formatLabel(entry.choice), choice: entry.choice });
  if (lineup?.dated && ![...formats.keys()].some((key) => key.startsWith('dated'))) formats.set('dated', { label: '날짜 있음', choice: null });
  const formatOptions = [...formats].sort(([a], [b]) => (a === 'undated' ? 1 : b === 'undated' ? -1 : a.localeCompare(b))).map(([key, value]): Option => {
    if (key === formatKey(cur)) return { key, label: value.label, slug: current.slug, current: true, note: null };
    const hit = find((choice) => choice.months === cur.months && formatKey(choice) === key && choice.colour === cur.colour)[0];
    return { key, label: value.label, slug: hit?.item.slug ?? null, current: false, note: hit ? null : '준비 중' };
  });

  const colours = [...new Set([...spec.colours, ...members.map((entry) => entry.choice.colour)])];
  const colourOptions = colours.map((colour): Option => {
    if (colour === cur.colour) return { key: colour, label: colourLabel(colour), slug: current.slug, current: true, note: null };
    const hit = find((choice) => choice.months === cur.months && formatKey(choice) === formatKey(cur) && choice.colour === colour)[0];
    return { key: colour, label: colourLabel(colour), slug: hit?.item.slug ?? null, current: false, note: hit ? null : '준비 중' };
  });
  return [{ name: '기간', options: durationOptions }, { name: '날짜', options: formatOptions }, { name: '색상', options: colourOptions }];
}

/** Lowest and highest price among members that can be ordered now; null when none can. */
export function priceRange(items: readonly SaleItem[]): { min: number; max: number } | null {
  const prices = items.filter((item) => item.orderable && item.price !== null).map((item) => item.price as number);
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null;
}

/** A catalog entry: one card per known series (its listed members), or one product. */
export type CatalogEntry =
  | { kind: 'series'; series: string; name: string; members: SaleItem[]; representative: SaleItem }
  | { kind: 'item'; item: SaleItem };

/**
 * Groups listed diaries: members of a known series become one card that links to a representative member
 * (the first orderable one in display order, else the first listed), so a filtered list still opens a product
 * that matches the filter. Everything else stays one card per product, in the original order.
 */
export function groupCatalog(items: readonly SaleItem[]): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seen = new Map<string, Extract<CatalogEntry, { kind: 'series' }>>();
  for (const item of items) {
    const series = item.series && knownSeries[item.series] && item.category === 'diary' && choiceOf(item) ? item.series : null;
    if (!series) { out.push({ kind: 'item', item }); continue; }
    const entry = seen.get(series);
    if (entry) { entry.members.push(item); continue; }
    const created = { kind: 'series' as const, series, name: knownSeries[series].name, members: [item], representative: item };
    seen.set(series, created);
    out.push(created);
  }
  for (const entry of seen.values()) entry.representative = entry.members.find((item) => item.orderable) ?? entry.members[0];
  return out;
}

/** Card line for a series: the durations, date formats and colour count among the listed members. */
export function seriesSummary(members: readonly SaleItem[]) {
  const choices = members.map(choiceOf).filter((choice): choice is Choice => choice !== null);
  const months = [...new Set(choices.map((choice) => choice.months))].sort((a, b) => a - b);
  const dated = choices.some((choice) => choice.dated);
  const undated = choices.some((choice) => !choice.dated);
  const colours = new Set(choices.map((choice) => choice.colour)).size;
  return [months.map(durationLabel).join(' · '), dated && undated ? '날짜 있음 · 없음' : dated ? '날짜 있음' : '날짜 없음',
    colours > 1 ? `${colours}가지 색상` : colours === 1 ? colourLabel(choices[0].colour) : ''].filter(Boolean).join(' · ');
}

/** What a catalog card shows. Prices come only from products that can be ordered now, and say so. */
export type CatalogCard = { key: string; slug: string; title: string; summary: string; price: string; coverPath: string | null; series: boolean };
export function catalogCards(items: readonly SaleItem[], won: (amount: number) => string, summaryOf: (item: SaleItem) => string): CatalogCard[] {
  return groupCatalog(items).map((entry) => {
    if (entry.kind === 'item') {
      const { item } = entry;
      return { key: item.slug, slug: item.slug, title: item.title, summary: summaryOf(item), coverPath: item.coverPath, series: false,
        price: item.orderable && item.price !== null ? won(item.price) : '판매 준비 중' };
    }
    const range = priceRange(entry.members);
    const price = !range ? '판매 준비 중' : range.min === range.max ? `${won(range.min)} (주문할 수 있는 판)` : `${won(range.min)}–${won(range.max)} (주문할 수 있는 판 기준)`;
    return { key: `series:${entry.series}`, slug: entry.representative.slug, title: entry.name, coverPath: entry.representative.coverPath, series: true,
      summary: `${seriesSummary(entry.members)} · 공개된 판 ${entry.members.length}종`, price };
  });
}
