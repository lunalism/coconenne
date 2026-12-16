// Locale-aware display formats (i18n Phase 2). Pure module. Formatting only: a price is always the stored KRW amount
// of the product row; no conversion, no other currency (currency is independent of the storefront language).
import { won } from '../catalog.ts';
import { isDefaultLocale, type Locale } from './config.ts';

const intl: Record<Exclude<Locale, 'ko'>, string> = { en: 'en-US', ja: 'ja-JP' };

/** A KRW amount as text: Korean exactly as before (won), others in their own number format, still in KRW. */
export function priceIn(locale: Locale, amount: number): string {
  if (isDefaultLocale(locale)) return won(amount);
  return new Intl.NumberFormat(intl[locale], { style: 'currency', currency: 'KRW' }).format(amount);
}

/** A file size in megabytes (“20.1 MB”), the same in every language. */
export const megabytesIn = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;
