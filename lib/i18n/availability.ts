// Storefront locale availability: which languages are public, and which are served only as a preview.
// One interface for every caller (proxy, layout, server pages, sign-in redirects). Pure module (relative imports)
// so node --test can load it.
//
// Two independent questions:
//   publication  Is this language open to everyone? Owner-controlled in Studio → 설정 → 언어 관리, stored in the
//                database (migration 17, private.storefront_locales, read through public.storefront_locale_publication;
//                lib/i18n/publication.ts), so changes take effect without a redeploy (DEC-086). Without a configured
//                Supabase project every language except Korean is unpublished (staticPublicationSource).
//   preview      May this request see an unpublished language? Granted only server-side:
//                - deployment preview: COCONENNE_PREVIEW_LOCALES on a non-production deployment (local review);
//                - operator preview: a Studio operator with an active grant and a verified MFA session
//                  (public.is_admin()), decided by the server from the session, never from a query parameter,
//                  a cookie flag or any other client value.
//
// Rules: Korean is always public and cannot be disabled. Language publication is independent of product
// publication, prices, currencies, orders and downloads: disabling a language never changes a product, SKU,
// purchase or library entry. If the publication settings cannot be loaded, only Korean is public.
import { defaultLocale, locales, localeSettings, type Locale } from './config.ts';
import { draftsShown } from '../site/environment.ts';

/** One language's publication setting (the future `storefront_locales` row). */
export type LocalePublication = { locale: Locale; published: boolean };

/** Where publication settings come from: the database (lib/i18n/publication.ts) or static (all unpublished). */
export type LocalePublicationSource = { name: 'static' | 'database'; load: () => Promise<readonly LocalePublication[]> | readonly LocalePublication[] };

/** Phase 2 source: no language other than Korean is published. */
export const staticPublicationSource: LocalePublicationSource = {
  name: 'static',
  load: () => locales.filter((code) => code !== defaultLocale).map((locale) => ({ locale, published: false })),
};

export type Env = Record<string, string | undefined>;

/**
 * For a deployment without a database (a hosting test): COCONENNE_PUBLIC_LOCALES=en says what the public site has open. It
 * is never read when a database is configured, and Japanese, which has not been published, is refused.
 */
export const declaredPublicationSource = (env: Env = process.env): LocalePublicationSource => {
  const listed = (env.COCONENNE_PUBLIC_LOCALES ?? '').split(',').map((code) => code.trim());
  return { name: 'static', load: () => locales.filter((code) => code !== defaultLocale).map((locale) => ({ locale, published: locale === 'en' && listed.includes(locale) })) };
};

/**
 * Publication rows as public.storefront_locale_publication() returns them ([{ locale, published }]). Rows for
 * languages this application does not know are dropped; anything malformed throws, so the caller falls back to
 * Korean-only availability rather than trusting a partial answer.
 */
export function parsePublication(rows: unknown): LocalePublication[] {
  if (!Array.isArray(rows)) throw new Error('storefront locale publication: not a list');
  const out: LocalePublication[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') throw new Error('storefront locale publication: malformed row');
    const { locale, published } = row as { locale?: unknown; published?: unknown };
    if (typeof locale !== 'string' || typeof published !== 'boolean') throw new Error('storefront locale publication: malformed row');
    if ((locales as readonly string[]).includes(locale)) out.push({ locale: locale as Locale, published });
  }
  return out;
}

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

/** Languages a deployment previews: COCONENNE_PREVIEW_LOCALES, refused on the real site and on deployments open to anyone. */
export function deploymentPreviewLocales(env: Env = process.env): Locale[] {
  if (!draftsShown(env)) return [];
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

/**
 * Internal request header from proxy.ts to the page render: the publication answer the proxy read fresh for this
 * request (`en,ja` = published non-default languages, empty = none, `fallback` = could not be read). The render then
 * decides exactly as the proxy did, without waiting for its own cached read to expire. The proxy deletes any copy a
 * client sends, on every request it handles (every page), before setting its own.
 */
export const forwardedPublicationHeader = 'x-coconenne-locale-publication';

export function encodeForwardedPublication(availability: Pick<LocaleAvailability, 'public' | 'source'>): string {
  return availability.source === 'fallback' ? 'fallback' : availability.public.filter((code) => code !== defaultLocale).join(',');
}

/** The proxy's answer as a publication source; `fallback` (or anything malformed) fails, which means Korean only. */
export function forwardedPublicationSource(value: string): LocalePublicationSource {
  return {
    name: 'database',
    load() {
      if (value === 'fallback' || !/^([a-z]{2,3}(-[A-Za-z0-9]{2,8})?)?(,[a-z]{2,3}(-[A-Za-z0-9]{2,8})?)*$/.test(value)) throw new Error('storefront locale publication unavailable');
      return parsePublication(value ? value.split(',').map((locale) => ({ locale, published: true })) : []);
    },
  };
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
 * Synchronous snapshot without the database: Korean plus this deployment's preview languages. Only the default for
 * pure helpers (safeNextPath); request handlers pass the live list (lib/i18n/publication.ts servedLocalesNow).
 */
export function servedLocalesSync(env: Env = process.env): Locale[] {
  return resolveAvailability(staticPublicationSource.load() as readonly LocalePublication[], { env }).served;
}

/**
 * Languages the header offers, only when there is more than one to choose from: the public languages, this
 * deployment's preview languages (local review), and the language of the page being shown. A Studio operator's
 * preview of an unpublished language therefore never adds links to the public pages they browse (the Korean
 * storefront looks the same to them as to everyone); inside a preview (`/en…` while English is unpublished) the
 * header offers that language next to the public ones. Previews are opened from Studio → 설정 → 언어 관리.
 */
export function switcherLocales(availability: Pick<LocaleAvailability, 'served'> & Partial<Pick<LocaleAvailability, 'public'>>,
  current?: Locale, env: Env = process.env): Locale[] {
  const reviewed = deploymentPreviewLocales(env);
  const shown = availability.public
    ? availability.served.filter((code) => availability.public!.includes(code) || reviewed.includes(code) || code === current)
    : availability.served;
  return shown.length > 1 ? shown : [];
}

/** Native names in display order (for tests and Studio's future Language Management list). */
export const localeNames = () => locales.map((code) => ({ code, name: localeSettings[code].nativeName }));
