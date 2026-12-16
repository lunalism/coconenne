import { KoreanHome } from '@/components/home/korean-home';
import { ShowcaseHome } from '@/components/home/showcase-home';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { currentLocale } from '@/lib/i18n/server';

export const dynamic = 'force-dynamic';

/**
 * Homepage. One concept F structure (components/home/sections.tsx) for every storefront language, each with its
 * own content: Korean features Japanese handwriting workbooks explained in Korean; English and Japanese feature the
 * Korean Handwriting series explained in their language (i18n Phase 1, previews only).
 */
export default async function Home() {
  const locale = await currentLocale();
  if (locale === 'ko') return <KoreanHome />;
  return <ShowcaseHome locale={locale} freeAvailable={locale === 'en' && (await koreanFreeAvailable()) !== null} />;
}
