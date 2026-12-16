// Storefront locale availability: which languages are public, and which are served only as a preview.
// One interface for every caller (proxy, layout, server pages, sign-in redirects). Pure module (relative imports)
// so node --test can load it.
//
// Two independent questions:
//   publication  Is this language open to everyone? Owner-controlled. Phase 2 has no database: every language
//                except Korean is unpublished (staticPublicationSource). Phase 4 replaces the source with the
//                `storefront_locales` table edited in Studio (Settings → Language Management), so publication
//                changes take effect without a redeploy (docs/DECISIONS.md DEC-084).
//   preview      May this request see an unpublished language? Granted only server-side:
//                - deployment preview: COCONENNE_PREVIEW_LOCALES on a non-production deployment (local review);
//                - operator preview (Phase 4): a Studio operator with an active grant and a verified MFA session,
//                  decided by the server from the session, never from a query parameter or a client flag.
//
// Rules: Korean is always public and cannot be disabled. Language publication is independent of product
// publication, prices, currencies, orders and downloads: disabling a language never changes a product, SKU,
// purchase or library entry. If the publication settings cannot be loaded, only Korean is public.
import { defaultLocale, locales, localeSettings, type Locale } from './config.ts';

/** One language's publication setting (the future `storefront_locales` row). */
export type LocalePublication = { locale: Locale; published: boolean };

/** Where publication settings come from. Phase 2: static (all unpublished). Phase 4: the database, cached. */
export type LocalePublicationSource = { name: 'static' | 'database'; load: () => Promise<readonly LocalePublication[]> | readonly LocalePublication[] };

/** Phase 2 source: no language other than Korean is published. */
export const staticPublicationSource: LocalePublicationSource = {
  name: 'static',
  load: () => locales.filter((code) => code !== defaultLocale).map((locale) => ({ locale, published: false })),
};

export type Env = Record<string, string | undefined>;

/** Who is asking, as decided on the server. `operator` (Phase 4) is a Studio operator with verified MFA. */
export type PreviewAccess = { env?: Env; operator?: boolean };

export type LocaleAvailability = {
  /** Open to everyone, in display order. Always starts with Korean. */
  public: Locale[];
  /** Served to this request: public languages plus any preview this request may see, in display order. */
  served: Locale[];
  /** Served to this request only as a preview: never cached publicly, never indexed. */
  preview: Locale[];
  /** 'fallback' when the settings could not be loaded (then only Korean is public). */
  source: LocalePublicationSource['name'] | 'fallback';
};

/** Languages a deployment previews: COCONENNE_PREVIEW_LOCALES, refused outright on the Vercel production deployment. */
export function deploymentPreviewLocales(env: Env = process.env): Locale[] {
  if (env.VERCEL_ENV === 'production') return [];
  const listed = new Set((env.COCONENNE_PREVIEW_LOCALES ?? '').split(',').map((code) => code.trim()).filter(Boolean));
  return locales.filter((code) => code !== defaultLocale && listed.has(code));
}

/**
 * Availability from publication settings (null = could not be loaded) and the request's preview access.
 * Unknown locales in the settings are ignored; Korean is public whatever a setting says.
 */
export function resolveAvailability(publications: readonly LocalePublication[] | null, access: PreviewAccess = {},
  source: LocaleAvailability['source'] = 'static'): LocaleAvailability {
  const published = new Set<Locale>([defaultLocale]);
  for (const entry of publications ?? []) if (entry.published && locales.includes(entry.locale)) published.add(entry.locale);
  const pub = locales.filter((code) => code === defaultLocale || published.has(code));
  const previewable = new Set<Locale>(deploymentPreviewLocales(access.env ?? process.env));
  if (access.operator) for (const code of locales) previewable.add(code);
  const served = locales.filter((code) => pub.includes(code) || previewable.has(code));
  return { public: pub, served, preview: served.filter((code) => !pub.includes(code)), source: publications === null ? 'fallback' : source };
}

/** Loads the settings and resolves availability; any failure means Korean-only public availability. */
export async function loadLocaleAvailability(source: LocalePublicationSource = staticPublicationSource, access: PreviewAccess = {}): Promise<LocaleAvailability> {
  let publications: readonly LocalePublication[] | null = null;
  try {
    publications = await source.load();
  } catch {
    publications = null;
  }
  return resolveAvailability(publications, access, source.name);
}

/**
 * Synchronous snapshot for code that cannot await (sign-in `next` validation, the logout handler). Exact while the
 * source is static; Phase 4 callers that need the live setting use loadLocaleAvailability.
 */
export function servedLocalesSync(env: Env = process.env): Locale[] {
  return resolveAvailability(staticPublicationSource.load() as readonly LocalePublication[], { env }).served;
}

/** The header shows languages only when there is more than one to choose from. */
export const switcherLocales = (availability: Pick<LocaleAvailability, 'served'>) => (availability.served.length > 1 ? availability.served : []);

/** Native names in display order (for tests and Studio's future Language Management list). */
export const localeNames = () => locales.map((code) => ({ code, name: localeSettings[code].nativeName }));
