import { KoreanHome } from '@/components/home/korean-home';
import { ShowcaseHome } from '@/components/home/showcase-home';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { currentLocale, currentMessages } from '@/lib/i18n/server';
import { pageMetadata } from '@/lib/seo/metadata';

export const dynamic = 'force-dynamic';

/** Home page search and sharing metadata: the dictionary's site title and description (unchanged copy). */
export async function generateMetadata() {
  const { locale, t } = await currentMessages();
  return pageMetadata({ page: { kind: 'home' }, title: t.meta.title, absoluteTitle: true, description: t.meta.description, card: `home-${locale}` });
}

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
