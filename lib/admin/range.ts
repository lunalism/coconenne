// Studio date ranges on Asia/Seoul calendar days (DEC-047). Pure module, unit-tested.
// A range [from, to] covers [from 00:00 KST, to + 1 day 00:00 KST). Korea has no DST, so +09:00 is exact.

export type RangeKey = '7d' | '30d' | 'custom';
export type StudioRange = { key: RangeKey; from: string; to: string; start: string; end: string; days: number; invalid: boolean };

export const MAX_RANGE_DAYS = 367; // matches studio_metrics (to - from <= 366)
const DAY = 86_400_000;
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** Today's date in Seoul (YYYY-MM-DD). */
export const seoulToday = (now = new Date()) => new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
/** UTC instant of 00:00 KST on the given Seoul date. */
export const seoulStart = (date: string) => new Date(`${date}T00:00:00+09:00`).toISOString();
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
/** Seoul calendar date of an instant. */
export const seoulDate = (instant: string) => seoulToday(new Date(instant));

function build(key: RangeKey, from: string, to: string, invalid = false): StudioRange {
  return { key, from, to, start: seoulStart(from), end: seoulStart(addDays(to, 1)),
    days: Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1, invalid };
}

/**
 * range=7d|30d: the last 7/30 Seoul days including today. Otherwise from/to (inclusive Seoul dates) make
 * a custom range. A malformed, reversed or over-long custom range falls back to 30 days with invalid=true,
 * so the page can say so instead of silently showing something else.
 */
export function parseRange(query: { range?: unknown; from?: unknown; to?: unknown }, now = new Date()): StudioRange {
  const today = seoulToday(now);
  if (query.range === '7d') return build('7d', addDays(today, -6), today);
  if (query.range === '30d' || (query.range === undefined && query.from === undefined && query.to === undefined)) {
    return build('30d', addDays(today, -29), today);
  }
  const { from, to } = query;
  if (isDate(from) && isDate(to) && from <= to) {
    const range = build('custom', from, to);
    if (range.days <= MAX_RANGE_DAYS) return range;
  }
  return build('30d', addDays(today, -29), today, true);
}

/** Query string for a range, for links that keep the current range. */
export const rangeQuery = (range: StudioRange): Record<string, string> =>
  range.key === 'custom' ? { from: range.from, to: range.to } : { range: range.key };

export const rangeLabel = (range: StudioRange) =>
  `${range.key === '7d' ? '최근 7일' : range.key === '30d' ? '최근 30일' : '직접 지정'} · ${range.from} ~ ${range.to} (한국 시간)`;
