// LOCAL REVIEW ONLY: synthetic visitor analytics for /demo/studio (DEC-050). Not Umami data.
// Deterministic per day so screenshots and tests are stable; totals are internally consistent
// (daily pageviews sum to the total; country, device and page counts never exceed their totals).

import type { Metric, VisitorRange, VisitorResult } from '../analytics/umami.ts';
import type { Scenario } from './studio-fixtures.ts';

const DAY = 86_400_000;
const hash = (text: string) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7);
const split = (total: number, parts: [string, number][]): Metric[] =>
  parts.map(([key, weight]) => ({ key, count: Math.floor(total * weight) })).filter((row) => row.count > 0);

export function visitorFixture(scenario: Scenario | 'off', range: VisitorRange): VisitorResult {
  if (scenario === 'off') return { ok: false, code: 'not_configured' };
  if (scenario === 'error') return { ok: false, code: 'timeout' };
  const daily: { day: string; pageviews: number; visitors: number }[] = [];
  for (let t = Date.parse(`${range.from}T00:00:00Z`); t <= Date.parse(`${range.to}T00:00:00Z`); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    const pageviews = scenario === 'empty' ? 0 : 18 + (hash(day) % 47);
    daily.push({ day, pageviews, visitors: Math.round(pageviews * 0.42) });
  }
  const pageviews = daily.reduce((sum, day) => sum + day.pageviews, 0);
  const visitors = Math.round(pageviews * 0.45);
  const visits = Math.round(visitors * 1.3);
  const pages = split(pageviews, [['/', 0.34], ['/free-workbook', 0.2], ['/books', 0.14], ['/books/bimoji-monthly-12', 0.08], ['/books/bimoji-monthly-01', 0.07],
    ['/books/bimoji-monthly-02', 0.05], ['/fonts/fumiune', 0.04]]);
  return {
    ok: true,
    data: {
      visitors, visits, pageviews, bounces: Math.round(visits * 0.41), daily, pages,
      countries: split(visitors, [['KR', 0.63], ['JP', 0.17], ['US', 0.07], ['TW', 0.04], ['CA', 0.02], ['DE', 0.01], ['FR', 0.01]]),
      devices: split(visitors, [['mobile', 0.58], ['desktop', 0.36], ['tablet', 0.06]]),
      referrers: split(visitors, [['search.naver.com', 0.21], ['www.google.com', 0.16], ['www.instagram.com', 0.09], ['blog.naver.com', 0.05], ['t.co', 0.02]]),
      freePdfClicks: Math.round((pages.find((page) => page.key === '/free-workbook')?.count ?? 0) * 0.3),
    },
  };
}
