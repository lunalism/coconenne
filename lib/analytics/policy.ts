// Visitor analytics policy (Umami, DEC-050). Pure module: used by the browser tracker filter, the server
// configuration and node --test. Deny by default: only the public pages listed here are ever counted,
// only the events listed here are ever sent, and every payload is rebuilt from an allowlist.

import { pathLocale, type Locale } from '../i18n/config.ts';
import { siteEnvironment, type SiteEnvironment } from '../site/environment.ts';

type Env = Record<string, string | undefined>;

/** Public pages that may be counted. Everything else (studio, demo, login, auth, library, orders, …) is excluded. */
const allowedPaths: readonly RegExp[] = [
  /^\/$/,
  /^\/books$/,
  /^\/books\/bimoji-monthly-(0[1-9]|1[0-2])$/,
  /^\/diaries$/,
  // Korean handwriting, explained in English and in Japanese.
  /^\/books\/korean-handwriting-(ja-)?(0[1-9]|1[0-2])$/,
  // Products registered in Studio: generated URLs only ({category code}-{6+ digits}); no ids or queries.
  /^\/products\/[a-z][a-z0-9]{1,19}-\d{6,}$/,
  /^\/free-workbook(\/korean-handwriting(-ja)?)?$/,
  /^\/fonts\/fumiune$/,
  /^\/apps\/mellow$/,
  /^\/projects$/,
  /^\/about$/,
];
/**
 * Addresses a product may have (the rule of the database). One that is not known above may be that of a product nobody
 * should hear of yet, so it counts only when its page was sent to this visitor as public: `confirmed`.
 */
const productPath = /^\/(books|products)\/[a-z0-9][a-z0-9-]{0,62}$/;

function parted(path: string): { clean: string; page: string } | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/', locale = pathLocale(clean);
  return { clean, page: locale ? clean.slice(locale.length + 1) || '/' : clean };
}

/** An address that could count, if its page says that it is public. Never enough by itself. */
export function countableAddress(path: string): string | null {
  const parts = parted(path);
  return parts && (productPath.test(parts.page) || allowedPaths.some((pattern) => pattern.test(parts.page))) ? parts.clean : null;
}

/** The language of the page that was read, by its address. Not the language of the browser, and not a country. */
export const pageLanguage = (path: string): Locale => pathLocale(path) ?? 'ko';

/**
 * Normalises a path (no query, no hash, no trailing slash) and returns it only if it may be counted. The same
 * public pages in another storefront locale (/en/books, /ja) count under their own prefixed path, so locales stay
 * apart in the reports; the internal /ko prefix is never a public URL (the proxy redirects it) and is not counted.
 */
export function countablePath(path: string, confirmed?: ReadonlySet<string>): string | null {
  const parts = parted(path);
  if (!parts) return null;
  if (confirmed) return confirmed.has(parts.clean) ? countableAddress(parts.clean) : null;
  return allowedPaths.some((pattern) => pattern.test(parts.page)) ? parts.clean : null;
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
export function sanitizeAnalyticsPayload(type: unknown, payload: unknown, origin: string, confirmed?: ReadonlySet<string>): Payload | null {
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
  const path = countablePath(page.pathname, confirmed);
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

/** The one site whose visitors are counted. Another address of the same deployment (a preview, the host's own name) is not it. */
export const countedHosts: readonly string[] = ['coconenne.net'];
/** localStorage: 'off' takes this browser out, 'on' is the operator's choice to be counted. Written by Studio and /visit-settings only. */
export const visitMark = 'cn-visit-count';

const loopbackName = (name: string) => name === '127.0.0.1' || name === 'localhost';
/** A collector on this computer: the stand-in of the tests. Nothing it gets leaves the computer. */
const localCollector = (config: TrackingConfig) => loopbackName(new URL(config.scriptUrl).hostname);

/** Whether the visitor in front of this page is counted. Asked in the browser: pages are kept and the same for everybody. */
export function visitCounts(config: TrackingConfig, visitor: { hostname: string; automated: boolean; excluded: boolean; drafts: boolean }): boolean {
  if (visitor.excluded || visitor.drafts) return false;
  if (localCollector(config)) return loopbackName(visitor.hostname);
  return !visitor.automated && countedHosts.includes(visitor.hostname);
}

export type DeviceState = { /** Whether a visit from this browser at this address would count while collection is on. */ counted: boolean; mark: 'off' | 'on' | 'unset' | 'blocked'; why: 'chosen' | 'automated' | 'blocked' | 'host' | null };
/** What holds for this browser, in the order the tracker decides it. `mark`: what is stored; `other`: the tracker's own switch-off mark. */
export function deviceState(seen: { mark: string | null; other: boolean; readable: boolean; automated: boolean; hostname: string }): DeviceState {
  const mark = !seen.readable ? 'blocked' : seen.mark === 'off' || seen.other ? 'off' : seen.mark === 'on' ? 'on' : 'unset';
  const why = mark === 'blocked' ? 'blocked' : mark === 'off' ? 'chosen' : seen.automated ? 'automated' : !countedHosts.includes(seen.hostname) ? 'host' : null;
  return { counted: why === null, mark, why };
}

export type TrackingConfig = { scriptUrl: string; websiteId: string; hostUrl: string | null };

/**
 * Collection is off unless COCONENNE_ANALYTICS_TRACKING=1, the script URL and website id are valid, and this is the real site
 * (lib/site/environment.ts). On somebody's own computer only a collector on that computer will do, and it must be
 * named (UMAMI_HOST_URL): without a name the tracker reports to Umami itself, wherever its script came from. A preview or test
 * deployment has none at all, whatever its settings say.
 * These values are public by nature (they appear in every page); the API key is never part of them.
 */
export function trackingConfigFrom(env: Env): TrackingConfig | null {
  if (env.COCONENNE_ANALYTICS_TRACKING !== '1') return null;
  const script = safeUrl(env.UMAMI_SCRIPT_URL);
  const websiteId = env.UMAMI_WEBSITE_ID?.trim() ?? '';
  if (!script || !isUuid(websiteId)) return null;
  const host = env.UMAMI_HOST_URL?.trim() ? safeUrl(env.UMAMI_HOST_URL) : null;
  if (env.UMAMI_HOST_URL?.trim() && !host) return null;
  const { service, stage } = siteEnvironment(env), addresses = host ? [script, host] : [script];
  if (!(service ? addresses.every((url) => !loopback(url)) : stage === 'local' && host && addresses.every(loopback))) return null;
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
  /** Which site this is. Only the real one collects. */
  place: SiteEnvironment;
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
    place: siteEnvironment(env),
    trackingSwitch: env.COCONENNE_ANALYTICS_TRACKING === '1',
    websiteId: setting(websiteId, isUuid(websiteId)),
    scriptUrl: setting(env.UMAMI_SCRIPT_URL, safeUrl(env.UMAMI_SCRIPT_URL) !== null),
    hostUrl: setting(env.UMAMI_HOST_URL, safeUrl(env.UMAMI_HOST_URL) !== null),
    dashboardUrl,
    dashboard: setting(env.UMAMI_DASHBOARD_URL, dashboardUrl !== null),
  };
}
