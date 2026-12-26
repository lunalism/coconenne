// Visitor analytics policy (Umami, DEC-050). Pure module: used by the browser tracker filter, the server
// configuration and node --test. Deny by default: only the public pages listed here are ever counted,
// only the events listed here are ever sent, and every payload is rebuilt from an allowlist.

import { pathLocale } from '../i18n/config.ts';

type Env = Record<string, string | undefined>;

/** Public pages that may be counted. Everything else (studio, demo, login, auth, library, orders, …) is excluded. */
const allowedPaths: readonly RegExp[] = [
  /^\/$/,
  /^\/books$/,
  /^\/books\/bimoji-monthly-(0[1-9]|1[0-2])$/,
  /^\/diaries$/,
  // Products registered in Studio: generated URLs only ({category code}-{6+ digits}); no ids or queries.
  /^\/products\/[a-z][a-z0-9]{1,19}-\d{6,}$/,
  /^\/free-workbook$/,
  /^\/fonts\/fumiune$/,
  /^\/apps\/mellow$/,
  /^\/projects$/,
  /^\/about$/,
];

/**
 * Normalises a path (no query, no hash, no trailing slash) and returns it only if it may be counted. The same
 * public pages in another storefront locale (/en/books, /ja) count under their own prefixed path, so locales stay
 * apart in the reports; the internal /ko prefix is never a public URL (the proxy redirects it) and is not counted.
 */
export function countablePath(path: string): string | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const locale = pathLocale(clean);
  const page = locale ? clean.slice(locale.length + 1) || '/' : clean;
  return allowedPaths.some((pattern) => pattern.test(page)) ? clean : null;
}

/** Minimal custom events. A free-PDF event is a button click, never a completed download. */
export const analyticsEvents = {
  free_pdf_click: { label: '무료 PDF 버튼 클릭', placements: ['top', 'bottom'] },
} as const;
export type AnalyticsEvent = keyof typeof analyticsEvents;

type Payload = Record<string, unknown>;

/**
 * The tracker's data-before-send hook, as a pure function. It receives every payload the Umami tracker
 * is about to send and returns a rebuilt payload or null (cancel). Only type "event" (pageviews and the
 * events above) is allowed; identify, performance and error payloads are cancelled. The page URL must be a
 * countable path on this site; query strings, hashes, titles, tags, distinct ids and any other fields are
 * dropped; a same-site referrer is dropped and an external referrer is reduced to its origin
 * (no path, query or fragment). Event data keeps only the allowed placement.
 */
export function sanitizeAnalyticsPayload(type: unknown, payload: unknown, origin: string): Payload | null {
  if (type !== 'event' || !payload || typeof payload !== 'object') return null;
  const input = payload as Payload;
  let site: URL;
  let page: URL;
  try {
    site = new URL(origin);
    page = new URL(String(input.url ?? ''), site);
  } catch {
    return null;
  }
  if (page.origin !== site.origin) return null;
  const path = countablePath(page.pathname);
  if (!path) return null;
  if (typeof input.website !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.website)) return null;

  const out: Payload = { website: input.website, hostname: site.hostname, url: `${site.origin}${path}` };
  if (typeof input.screen === 'string' && /^\d{1,5}x\d{1,5}$/.test(input.screen)) out.screen = input.screen;
  if (typeof input.language === 'string' && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(input.language)) out.language = input.language;
  if (typeof input.salt === 'string' && /^[\dT:-]{4,13}$/.test(input.salt)) out.salt = input.salt;
  const referrer = cleanReferrer(input.referrer, site);
  if (referrer) out.referrer = referrer;

  if (input.name !== undefined) {
    const name = input.name as AnalyticsEvent;
    if (!(name in analyticsEvents)) return null;
    out.name = name;
    const data = input.data && typeof input.data === 'object' ? (input.data as Payload) : {};
    const placements: readonly string[] = analyticsEvents[name].placements;
    if (typeof data.placement === 'string' && placements.includes(data.placement)) out.data = { placement: data.placement };
  }
  return out;
}

function cleanReferrer(value: unknown, site: URL): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, site);
    if (url.origin === site.origin) return null; // internal moves are not referrers (and may be private pages)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const loopback = (url: URL) => url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
function safeUrl(value: string | undefined): URL | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol !== 'https:' && !loopback(url)) || url.username || url.password || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

export type TrackingConfig = { scriptUrl: string; websiteId: string; hostUrl: string | null };

/**
 * Collection is off unless COCONENNE_ANALYTICS_TRACKING=1 and the script URL and website id are valid.
 * These values are public by nature (they appear in every page); the API key is never part of them.
 */
export function trackingConfigFrom(env: Env): TrackingConfig | null {
  if (env.COCONENNE_ANALYTICS_TRACKING !== '1') return null;
  const script = safeUrl(env.UMAMI_SCRIPT_URL);
  const websiteId = env.UMAMI_WEBSITE_ID?.trim() ?? '';
  if (!script || !isUuid(websiteId)) return null;
  const host = env.UMAMI_HOST_URL?.trim() ? safeUrl(env.UMAMI_HOST_URL) : null;
  if (env.UMAMI_HOST_URL?.trim() && !host) return null;
  return { scriptUrl: script.href, websiteId, hostUrl: host ? host.href.replace(/\/$/, '') : null };
}

export type ReaderConfig = { apiUrl: string; apiKey: string; websiteId: string };

/** Studio reading: UMAMI_API_URL + UMAMI_API_KEY (server-only secret) + UMAMI_WEBSITE_ID; otherwise "not configured". */
export function readerConfigFrom(env: Env): ReaderConfig | null {
  const api = safeUrl(env.UMAMI_API_URL);
  const apiKey = env.UMAMI_API_KEY?.trim() ?? '';
  const websiteId = env.UMAMI_WEBSITE_ID?.trim() ?? '';
  if (!api || apiKey.length < 8 || /\s/.test(apiKey) || !isUuid(websiteId)) return null;
  return { apiUrl: api.href.replace(/\/$/, ''), apiKey, websiteId };
}

/**
 * Link to the owner's own Umami dashboard (Hobby mode, DEC-051). Only an https address without credentials,
 * query or hash; public share links (`/share/…`) are refused so Studio never points at a public dashboard.
 * The link opens Umami's sign-in; nothing is embedded.
 */
export function dashboardUrlFrom(env: Env): string | null {
  const url = safeUrl(env.UMAMI_DASHBOARD_URL);
  if (!url || url.protocol !== 'https:' || /(^|\/)share(\/|$)/i.test(url.pathname)) return null;
  return url.href;
}

type Setting = 'set' | 'missing' | 'invalid';
const setting = (raw: string | undefined, valid: boolean): Setting => (!raw?.trim() ? 'missing' : valid ? 'set' : 'invalid');

export type AnalyticsStatus = {
  /** 'dashboard' (Hobby: figures are read in Umami itself) or 'api' (a future paid/self-hosted mode with a reader key). */
  mode: 'dashboard' | 'api';
  collecting: boolean;
  trackingSwitch: boolean;
  websiteId: Setting;
  scriptUrl: Setting;
  hostUrl: Setting;
  dashboardUrl: string | null;
  dashboard: Setting;
};

/** What Studio shows on 방문 분석. Contains no secret: never the API key, only whether a reader is configured. */
export function analyticsStatusFrom(env: Env): AnalyticsStatus {
  const websiteId = env.UMAMI_WEBSITE_ID?.trim() ?? '';
  const dashboardUrl = dashboardUrlFrom(env);
  return {
    mode: readerConfigFrom(env) ? 'api' : 'dashboard',
    collecting: trackingConfigFrom(env) !== null,
    trackingSwitch: env.COCONENNE_ANALYTICS_TRACKING === '1',
    websiteId: setting(websiteId, isUuid(websiteId)),
    scriptUrl: setting(env.UMAMI_SCRIPT_URL, safeUrl(env.UMAMI_SCRIPT_URL) !== null),
    hostUrl: setting(env.UMAMI_HOST_URL, safeUrl(env.UMAMI_HOST_URL) !== null),
    dashboardUrl,
    dashboard: setting(env.UMAMI_DASHBOARD_URL, dashboardUrl !== null),
  };
}
