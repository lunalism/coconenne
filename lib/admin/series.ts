// Studio: diary series membership and series pricing (DEC-069). Pure; relative imports so node --test can load it.
// Nothing here assigns or prices anything: it lists exact targets, proposed changes and problems for the operator
// to review. The database re-checks everything (public.studio_set_series, public.studio_series_prices).
import { colourLabel, durationLabel } from '../commerce/diary.ts';
import { knownSeries } from '../commerce/diary-series.ts';

/** A diary-kind product as Studio reads it (operators read every product, drafts included). */
export type StudioDiary = {
  slug: string; title: string; status: string; price_krw: number | null; series: string | null;
  duration_months: number | null; dated: boolean | null; year_from: number | null; year_to: number | null; colour: string | null;
};

/** Approved duration prices (owner decision, session 45): same for every colour and date format. Editable before applying. */
export const approvedDiaryPrices: Record<number, number> = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 };

const choiceKey = (p: StudioDiary) => `${p.duration_months}|${p.dated ? `dated-${p.year_from}-${p.year_to ?? p.year_from}` : 'undated'}|${(p.colour ?? '').trim().toLowerCase()}`;
export const choiceText = (p: StudioDiary) => [p.duration_months ? durationLabel(p.duration_months) : '기간 없음',
  p.dated === null ? '날짜 형식 없음' : p.dated ? `날짜 있음${p.year_from ? ` ${p.year_from}${p.year_to && p.year_to !== p.year_from ? `–${p.year_to}` : ''}` : ''}` : '날짜 없음',
  p.colour ? colourLabel(p.colour) : '색상 없음'].join(' · ');

/** Why a product cannot join the series as it is (empty: it can). Never guesses missing details. */
export function memberProblems(p: StudioDiary, series: string): string[] {
  const spec = knownSeries[series];
  const out: string[] = [];
  if (!spec) return ['알 수 없는 시리즈'];
  if (p.series && p.series !== series) out.push(`다른 시리즈(${p.series})에 속함`);
  if (!p.duration_months) out.push('기간 없음');
  if (p.dated === null) out.push('날짜 형식 없음');
  if (!p.colour) out.push('색상 없음');
  if (p.dated && !p.year_from) out.push('날짜 있는 판인데 시작 연도 없음');
  const line = spec.durations.find((entry) => entry.months === p.duration_months);
  if (p.duration_months && !line) out.push(`${durationLabel(p.duration_months)}은 이 시리즈 구성에 없음`);
  if (line && p.dated === true && !line.dated) out.push(`${durationLabel(line.months)}은 날짜 없는 판만 있음`);
  if (line && p.dated === false && !line.undated) out.push(`${durationLabel(line.months)}은 날짜 있는 판만 있음`);
  if (p.colour && !spec.colours.includes(p.colour.trim().toLowerCase())) out.push(`이 시리즈에 없는 색상 ‘${p.colour}’`);
  return out;
}

export type SeriesReview = {
  members: StudioDiary[];
  /** Not yet members, complete and unique: may be added once the operator selects and confirms them. */
  candidates: StudioDiary[];
  /** Diary products that cannot be added as they are, with reasons (including two products with the same choice). */
  blocked: { product: StudioDiary; reasons: string[] }[];
};

/**
 * Sorts diary products for one series. Category alone never makes a candidate: details must be complete and
 * fit the series' durations, date formats and colours, and no two products may stand for the same choice
 * (both are then blocked, never one picked). Members stay members; their problems are listed too.
 */
export function reviewSeries(products: readonly StudioDiary[], series: string): SeriesReview {
  const members = products.filter((p) => p.series === series);
  const others = products.filter((p) => p.series !== series);
  const blocked: SeriesReview['blocked'] = [];
  const open: StudioDiary[] = [];
  for (const p of others) {
    const reasons = memberProblems(p, series);
    if (reasons.length) blocked.push({ product: p, reasons }); else open.push(p);
  }
  const taken = new Map(members.map((p) => [choiceKey(p), p.slug]));
  const counts = new Map<string, string[]>();
  for (const p of open) counts.set(choiceKey(p), [...(counts.get(choiceKey(p)) ?? []), p.slug]);
  const candidates: StudioDiary[] = [];
  for (const p of open) {
    const same = [...(counts.get(choiceKey(p)) ?? []).filter((slug) => slug !== p.slug), ...(taken.has(choiceKey(p)) ? [taken.get(choiceKey(p))!] : [])];
    if (same.length) blocked.push({ product: p, reasons: [`같은 선택지의 다른 상품: ${same.join(', ')}`] });
    else candidates.push(p);
  }
  for (const p of members) {
    const reasons = memberProblems(p, series);
    if (reasons.length) blocked.push({ product: p, reasons: ['시리즈에 속함', ...reasons] });
  }
  const order = (a: StudioDiary, b: StudioDiary) => a.slug.localeCompare(b.slug);
  return { members: [...members].sort(order), candidates: candidates.sort(order), blocked: blocked.sort((a, b) => order(a.product, b.product)) };
}

/** A parsed duration price table: whole won 1–10,000,000 per duration; invalid entries reported. */
export function parsePriceTable(values: Record<string, string>): { prices: Record<number, number>; errors: string[] } {
  const prices: Record<number, number> = {};
  const errors: string[] = [];
  for (const [months, raw] of Object.entries(values)) {
    const text = raw.replace(/[,\s원₩]/g, '');
    if (text === '') continue;
    const amount = /^\d{1,8}$/.test(text) ? Number(text) : NaN;
    if (!(amount >= 1 && amount <= 10_000_000)) errors.push(`${durationLabel(Number(months))}: 1원~1,000만 원 정수`);
    else prices[Number(months)] = amount;
  }
  return { prices, errors };
}

export type PricePreview = {
  rows: { slug: string; title: string; status: string; choice: string; current: number | null; proposed: number | null; change: boolean }[];
  /** Members whose duration has no price in the table: applying is refused until it has one. */
  missing: string[];
  changes: number; unchanged: number;
  /** What the operator saw, sent with the request: the database refuses if any of it changed (CN_STALE_PREVIEW). */
  expected: Record<string, number | null>;
};

/** The exact effect of applying `prices` to the current members, before anything is sent. */
export function pricePreview(members: readonly StudioDiary[], prices: Record<number, number>): PricePreview {
  const rows = [...members].sort((a, b) => (a.duration_months ?? 0) - (b.duration_months ?? 0) || a.slug.localeCompare(b.slug)).map((p) => {
    const proposed = p.duration_months ? prices[p.duration_months] ?? null : null;
    return { slug: p.slug, title: p.title, status: p.status, choice: choiceText(p), current: p.price_krw, proposed, change: proposed !== null && proposed !== p.price_krw };
  });
  return {
    rows, missing: rows.filter((row) => row.proposed === null).map((row) => row.slug),
    changes: rows.filter((row) => row.change).length, unchanged: rows.filter((row) => row.proposed !== null && !row.change).length,
    expected: Object.fromEntries(members.map((p) => [p.slug, p.price_krw])),
  };
}
