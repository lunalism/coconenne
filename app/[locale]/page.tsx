import { KoreanHome } from '@/components/home/korean-home';
import { ShowcaseHome } from '@/components/home/showcase-home';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { currentLocale, currentMessages } from '@/lib/i18n/server';
import { pageMetadata } from '@/lib/seo/metadata';
import { ids, webPage } from '@/lib/seo/jsonld';
import { StructuredData } from '@/lib/seo/structured-data';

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
  const { locale, t } = await currentMessages();
  // SEO Phase 3 (DEC-088): the one Organization and WebSite, and this home page.
  const data = <StructuredData page={{ kind: 'home' }} home nodes={({ canonical, language }) =>
    [webPage({ canonical, name: t.meta.title, description: t.meta.description, language, about: ids.organization })]} />;
  if (locale === 'ko') return <>{data}<KoreanHome /></>;
  return <>{data}<ShowcaseHome locale={locale} freeAvailable={locale === 'en' && (await koreanFreeAvailable()) !== null} /></>;
}
