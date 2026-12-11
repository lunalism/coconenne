import { share, type Metric } from './umami.ts';

// Country display for Studio → 방문 분석 (API mode). Pure, so unit tests can import it.
const pct = (value: number | null) => (value === null ? '해당 없음' : `${(value * 100).toFixed(1)}%`);

const regionNames = (() => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }); } catch { return null; } })();
export function countryName(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return '알 수 없음';
  try { return regionNames?.of(code) ?? code; } catch { return code; }
}
/**
 * Country rows on a fixed scale of all estimated visitors: each listed country's value ÷ total visitors.
 * No “rest” or “unknown” row is derived: Umami does not document that per-country visitor counts add up
 * to the visitors total (empty countries are left out, and additivity of distinct counts across rows is
 * unverified), so a subtraction would present an unexplained difference as if it were a country.
 */
export function countryRows(countries: Metric[], visitors: number, top: number) {
  return countries.filter((row) => /^[A-Z]{2}$/.test(row.key) && row.count > 0).slice(0, top)
    .map((row) => ({ name: countryName(row.key), value: row.count, extra: pct(share(row.count, visitors)) }));
}
