// Which visits are answered from stored pages. Pure module (relative imports, node --test); proxy.ts asks it.
//
// app/site-cache/[edition] holds the same public pages as app/[locale], rendered once and kept until their content changes
// or their time is up. Only a plain visit goes there. Everything with a person or a secret in it (Studio, sign-in, the API,
// drafts, every form post) stays in the per-request tree, and so does the whole site while COCONENNE_PAGE_CACHE is not “on”.
import { defaultLocale, isTranslatedPath, type Locale } from '../i18n/config.ts';
import { parseDiaryFilter } from '../commerce/diary-filter.ts';
import { switchesFrom, salesMode } from '../site/switches.ts';

export type Env = Record<string, string | undefined>;
export const cacheSegment = 'site-cache';
/** Set by Studio's preview for this browser. It only leaves the stored pages; who may see a draft is decided on the server. */
export const draftCookie = 'cn_draft';

/** Stored pages are the same for everybody, so they need a site on which nobody but the operator signs in. */
export function pageCacheOn(env: Env = process.env): boolean {
  return env.COCONENNE_PAGE_CACHE?.trim() === 'on' && salesMode(env) === 'external' && !switchesFrom(env).member_login;
}

const fixed = new Set(['/', '/projects', '/about', '/apps/mellow', '/fonts/fumiune', '/books', '/diaries', '/free-workbook',
  '/free-workbook/korean-handwriting', '/free-workbook/korean-handwriting-ja', '/terms', '/privacy', '/refund', '/license', '/faq']);
const slugged = /^\/((books|products|projects)\/[a-z0-9][a-z0-9-]{0,79}|apps\/[a-z][a-z0-9-]{0,39}\/(support|privacy|terms))$/;
/** Parameters that other sites add to a link and no page reads. Next.js adds `_rsc` to its own requests. */
const ignored = /^(_rsc|utm_[a-z_]+|gclid|gbraid|wbraid|fbclid|igsh|igshid|msclkid|yclid|n_[a-z_]+|ref|si)$/;
const filters = new Set(['duration', 'format', 'year', 'colour']);

/** The diary filters as path segments, in one fixed order, so that one view is stored once. Null: not one of our own links. */
export function diaryFilterPath(query: URLSearchParams): string | null {
  const values: Record<string, string> = {};
  for (const [key, value] of query) { if (values[key] !== undefined) return null; values[key] = value; }
  const filter = parseDiaryFilter(values);
  if (filter.colour && !/^[a-z][a-z_]{1,23}$/.test(filter.colour)) return null;
  const parts = [filter.duration === null ? '' : `duration-${filter.duration}`, filter.format ? `format-${filter.format}` : '',
    filter.year === null ? '' : `year-${filter.year}`, filter.colour ? `colour-${filter.colour}` : ''].filter(Boolean);
  return parts.map((part) => `/${part}`).join('');
}
/** The same back again, for the page. */
export const diaryFilterQuery = (parts: readonly string[] = []): Record<string, string> =>
  Object.fromEntries(parts.map((part) => { const at = part.indexOf('-'); return [part.slice(0, at), part.slice(at + 1)]; }));

/** Where a visit is answered from, or null for the per-request tree. `path` has no language prefix. */
export function storedPage(locale: Locale, path: string, query: URLSearchParams): string | null {
  const inner = path.length > 1 ? path.replace(/\/+$/, '') : path;
  if (!fixed.has(inner) && !slugged.test(inner)) return null;
  if (locale !== defaultLocale && !isTranslatedPath(inner)) return null;
  const own = new URLSearchParams([...query].filter(([key]) => !ignored.test(key)));
  let tail = '';
  if (own.size > 0) {
    if (inner !== '/diaries' || [...own.keys()].some((key) => !filters.has(key))) return null;
    const view = diaryFilterPath(own);
    if (view === null) return null;
    tail = view;
  }
  return `/${cacheSegment}/${locale}${inner === '/' ? '' : inner}${tail}`;
}
/** Every unknown address shows the same page: stored once per language. */
export const storedMissing = (locale: Locale) => `/${cacheSegment}/${locale}/missing`;
