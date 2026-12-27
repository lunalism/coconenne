import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { edition, locale as localeParam } from 'next/root-params';
import { supabaseConfig } from '@/lib/supabase/config';
import { operatorPreview } from '@/lib/auth/session';
import { forwardedPublicationHeader, forwardedPublicationSource, loadLocaleAvailability, type LocaleAvailability } from '@/lib/i18n/availability';
import { publicationSource } from '@/lib/i18n/publication';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import { messages, type Messages } from '@/lib/i18n/messages';

/**
 * Locale availability for this request (lib/i18n/availability.ts), loaded once per render: the database publication,
 * this deployment's preview languages, and the operator preview, decided from the verified session on the server
 * (signed-out visitors never trigger a session lookup). The publication is the answer proxy.ts read fresh for this
 * request when it read one (pages in a non-default language), otherwise the cached read (Korean pages; invalidated
 * by Studio, lib/i18n/publication.ts).
 */
export const currentAvailability = cache(async (): Promise<LocaleAvailability> => {
  if ((await edition()) !== undefined) {
    // A stored page is everybody's: no session, no header. Without the languages it is not made at all (lib/cache/read.ts).
    const stored = await loadLocaleAvailability(publicationSource('cached'));
    if (stored.source === 'fallback' && supabaseConfig()) throw new Error('storefront locale publication unavailable');
    return { ...stored, served: stored.public, preview: [] };
  }
  const forwarded = (await headers()).get(forwardedPublicationHeader);
  const source = forwarded === null ? publicationSource('cached') : forwardedPublicationSource(forwarded);
  return loadLocaleAvailability(source, { operator: await operatorPreview() });
});

/**
 * The storefront locale of the current request, from the app/[locale] root segment (Server Components only;
 * Server Actions and Route Handlers cannot read root params and take the locale from the path they return to).
 * The proxy only lets served locales through, so anything unexpected falls back to Korean.
 */
export async function currentLocale(): Promise<Locale> {
  const value = (await edition()) ?? (await localeParam());
  return isLocale(value) && (await currentAvailability()).served.includes(value) ? value : defaultLocale;
}

/** Interface dictionary for the current request. */
export async function currentMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await currentLocale();
  return { locale, t: messages[locale] };
}

/** A stored page of a language that is not open is a 404 (proxy.ts sends visitors here without asking the database). */
export async function openEdition(): Promise<void> {
  const value = await edition();
  if (value !== undefined && (!isLocale(value) || !(await currentAvailability()).served.includes(value))) notFound();
}
