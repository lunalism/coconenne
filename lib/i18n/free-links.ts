import 'server-only';
import { koreanFreePath } from '@/lib/i18n/catalog/korean-series';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';

/**
 * The free workbook a storefront features (locale-independent path): Korean the Japanese-handwriting one, English and
 * Japanese the English-explained Korean Handwriting one where that edition is served.
 */
export async function freeWorkbookPath(locale: Locale) {
  return locale !== defaultLocale && editionServed('korean-handwriting-en', (await currentAvailability()).served) ? koreanFreePath : '/free-workbook';
}
