import { cache } from 'react';
import { locale as localeParam } from 'next/root-params';
import { loadLocaleAvailability, type LocaleAvailability } from '@/lib/i18n/availability';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import { messages, type Messages } from '@/lib/i18n/messages';

/**
 * Locale availability for this request (lib/i18n/availability.ts), loaded once per render. Phase 4 adds the
 * operator preview here, decided from the verified session on the server.
 */
export const currentAvailability = cache((): Promise<LocaleAvailability> => loadLocaleAvailability());

/**
 * The storefront locale of the current request, from the app/[locale] root segment (Server Components only;
 * Server Actions and Route Handlers cannot read root params and take the locale from the path they return to).
 * The proxy only lets served locales through, so anything unexpected falls back to Korean.
 */
export async function currentLocale(): Promise<Locale> {
  const value = await localeParam();
  return isLocale(value) && (await currentAvailability()).served.includes(value) ? value : defaultLocale;
}

/** Interface dictionary for the current request. */
export async function currentMessages(): Promise<{ locale: Locale; t: Messages }> {
  const locale = await currentLocale();
  return { locale, t: messages[locale] };
}
