// Storefront language publication from the database (migration 17, DEC-086): the publication source behind
// lib/i18n/availability.ts, and the server-side operator preview check. Used by proxy.ts, server components,
// server actions and route handlers; nothing here reaches the browser.
//
// Reads go to public.storefront_locale_publication() with the publishable key over GET (a stable SQL function, so
// PostgREST answers GET), never with a user's session: the answer is the same for everyone.
//   cached  Page renders. Next.js data cache, tag `storefront-locales`, at most 5 minutes old (a day where pages are stored:
//           the shortest read decides how long a page is kept). The Studio change action
//           calls updateTag('storefront-locales'), so the next request after a change re-reads the database.
//   fresh   proxy.ts, only for requests that ask for a non-default language (/en…, /ja…, or the home page with a
//           saved language choice). Never cached, so opening or closing a language takes effect at the very next
//           request even if a page render somewhere still holds a cached answer.
// Any failure (network, timeout, missing function before migration 17, malformed answer) throws inside the source;
// loadLocaleAvailability then answers Korean-only (`source: 'fallback'`). It never opens a language by mistake.
import { loadLocaleAvailability, parsePublication, declaredPublicationSource, type LocaleAvailability, type LocalePublicationSource } from '@/lib/i18n/availability';
import { pageCacheOn } from '@/lib/cache/routes';
import { ages, tags } from '@/lib/cache/tags';
import { supabaseConfig } from '@/lib/supabase/config';

/** Cache tag of the publication read; invalidated by the Studio change action. */
export const publicationTag = tags.languages;
const timeoutMs = 2500;

/** Publication source for this deployment: the database when Supabase is configured, otherwise what COCONENNE_PUBLIC_LOCALES declares (Korean only by default). */
export function publicationSource(mode: 'cached' | 'fresh'): LocalePublicationSource {
  let settings: ReturnType<typeof supabaseConfig>;
  try {
    settings = supabaseConfig();
  } catch {
    settings = null;
  }
  if (!settings) return declaredPublicationSource();
  const { url, publishableKey } = settings;
  return {
    name: 'database',
    async load() {
      const response = await fetch(`${url}/rest/v1/rpc/storefront_locale_publication`, {
        method: 'GET',
        headers: { apikey: publishableKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        ...(mode === 'fresh' ? { cache: 'no-store' as const } : { next: { revalidate: pageCacheOn() ? ages.site : 300, tags: [publicationTag, tags.all] } }),
      });
      if (!response.ok) throw new Error(`storefront locale publication: HTTP ${response.status}`);
      return parsePublication(await response.json());
    },
  };
}

/**
 * Availability for a request outside the page tree (server actions, route handlers): the cached publication read and
 * this deployment's preview languages. No operator preview here: these handlers only validate where to send a visitor
 * next, and the proxy decides again (with the operator check) when that page is requested.
 */
export const availabilityNow = (): Promise<LocaleAvailability> => loadLocaleAvailability(publicationSource('cached'));

/** Languages served now (see availabilityNow), for sign-in `next` paths and the logout redirect. */
export const servedLocalesNow = async () => (await availabilityNow()).served;
