import 'server-only';
import { koreanFreePath, koreanJaFreePath } from '@/lib/i18n/catalog/korean-series';
import type { Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';

/**
 * The free workbook a storefront features (locale-independent path): Korean the Japanese-handwriting one, English and
 * Japanese the Korean-handwriting one explained in their language, where that edition is served.
 */
export async function freeWorkbookPath(locale: Locale) {
  const { served } = await currentAvailability();
  if (locale === 'ja' && editionServed('korean-handwriting-ja', served)) return koreanJaFreePath;
  return locale === 'en' && editionServed('korean-handwriting-en', served) ? koreanFreePath : '/free-workbook';
}
