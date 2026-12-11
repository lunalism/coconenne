// Server-side reader for Umami's API (DEC-050). Called only from Studio pages after requireAdmin().
// Pure apart from fetch, which is injectable for tests; the API key never leaves this module and is never
// part of a returned value or error code.

import type { ReaderConfig } from './policy.ts';

export type VisitorRange = { from: string; to: string; start: string; end: string };
export type Metric = { key: string; count: number };
export type VisitorAnalytics = {
  /** Umami: unique sessions (hash of website, IP, User-Agent and a rotating salt). Estimated people, not accounts. */
  visitors: number;
  visits: number;
  pageviews: number;
  bounces: number;
  daily: { day: string; pageviews: number; visitors: number }[];
  countries: Metric[];
  referrers: Metric[];
  pages: Metric[];
  devices: Metric[];
  /** free_pdf_click events: button clicks, not completed downloads. */
  freePdfClicks: number;
};
export type VisitorResult =
  | { ok: true; data: VisitorAnalytics }
  | { ok: false; code: 'not_configured' | 'timeout' | 'unauthorized' | 'not_found' | 'rate_limited' | 'upstream' | 'invalid_response' | 'network' };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
const TIMEOUT_MS = 5000;

const toNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);

/** The Umami query window for a Studio range: [from 00:00 KST, to+1 00:00 KST) as epoch milliseconds. */
export function umamiWindow(range: VisitorRange) {
  return { startAt: Date.parse(range.start), endAt: Date.parse(range.end) - 1, timezone: 'Asia/Seoul' };
}

class Failure extends Error {
  readonly code: Exclude<VisitorResult, { ok: true }>['code'];
  constructor(code: Exclude<VisitorResult, { ok: true }>['code']) { super(code); this.code = code; }
}

export async function fetchVisitorAnalytics(config: ReaderConfig | null, range: VisitorRange, fetchImpl: Fetch = fetch): Promise<VisitorResult> {
  if (!config) return { ok: false, code: 'not_configured' };
  const window = umamiWindow(range);
  const get = async (path: string, extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ startAt: String(window.startAt), endAt: String(window.endAt), timezone: window.timezone, ...extra });
    let response: Response;
    try {
      response = await fetchImpl(`${config.apiUrl}/websites/${config.websiteId}/${path}?${params}`, {
        headers: { Authorization: `Bearer ${config.apiKey}`, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new Failure(error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'timeout' : 'network');
    }
    if (response.status === 401 || response.status === 403) throw new Failure('unauthorized');
    if (response.status === 404) throw new Failure('not_found');
    if (response.status === 429) throw new Failure('rate_limited');
    if (!response.ok) throw new Failure('upstream');
    try {
      return await response.json() as unknown;
    } catch {
      throw new Failure('invalid_response');
    }
  };
  const metrics = async (type: string, limit: number) => {
    const rows = await get('metrics', { type, limit: String(limit) });
    if (!Array.isArray(rows)) throw new Failure('invalid_response');
    return rows.map((row) => {
      const y = toNumber((row as { y?: unknown }).y);
      const x = (row as { x?: unknown }).x;
      if (y === null) throw new Failure('invalid_response');
      return { key: typeof x === 'string' && x ? x : '', count: y };
    });
  };
  try {
    // Six requests per page view of Studio; Umami Cloud allows 50 per 15 s per key.
    const [stats, series, countries, referrers, pages, devices, events] = await Promise.all([
      get('stats'), get('pageviews', { unit: 'day' }), metrics('country', 50), metrics('referrer', 10), metrics('path', 10), metrics('device', 10), metrics('event', 20),
    ]);
    const s = stats as Record<string, unknown>;
    const visitors = toNumber(s.visitors), visits = toNumber(s.visits), pageviews = toNumber(s.pageviews), bounces = toNumber(s.bounces);
    if (visitors === null || visits === null || pageviews === null || bounces === null) throw new Failure('invalid_response');
    const daily = dailySeries(range, series);
    return {
      ok: true,
      data: {
        visitors, visits, pageviews, bounces, daily, countries, referrers, devices,
        pages: pages.filter((page) => page.key),
        freePdfClicks: events.find((event) => event.key === 'free_pdf_click')?.count ?? 0,
      },
    };
  } catch (error) {
    return { ok: false, code: error instanceof Failure ? error.code : 'invalid_response' };
  }
}

/** Every Seoul day in the range, filled with zeros where Umami returns nothing. */
function dailySeries(range: VisitorRange, body: unknown) {
  const read = (rows: unknown) => {
    const map = new Map<string, number>();
    if (!Array.isArray(rows)) throw new Failure('invalid_response');
    for (const row of rows as { x?: unknown; y?: unknown }[]) {
      const y = toNumber(row.y);
      if (typeof row.x !== 'string' || y === null) throw new Failure('invalid_response');
      map.set(row.x.slice(0, 10), (map.get(row.x.slice(0, 10)) ?? 0) + y);
    }
    return map;
  };
  const data = body as { pageviews?: unknown; sessions?: unknown };
  const views = read(data?.pageviews);
  const sessions = read(data?.sessions ?? []);
  const days: { day: string; pageviews: number; visitors: number }[] = [];
  for (let day = range.from; day <= range.to; day = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
    days.push({ day, pageviews: views.get(day) ?? 0, visitors: sessions.get(day) ?? 0 });
  }
  return days;
}

/** Share of the period's estimated visitors, for the country table; null when there are none. */
export const share = (count: number, total: number) => (total > 0 ? count / total : null);
