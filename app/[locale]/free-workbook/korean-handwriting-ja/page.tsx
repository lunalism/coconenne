import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KoreanSeriesPage } from '@/components/korean-series-page';
import { str } from '@/lib/content/content';
import { freeKeys } from '@/lib/content/defaults';
import { hiddenProducts, ownText } from '@/lib/content/server';
import { koreanJaFreeEntry, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { webPage, workbook } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';

/** Served only where the Japanese-explained edition is: while Japanese is public or previewed. */
const served = async () => editionServed('korean-handwriting-ja', (await currentAvailability()).served) && !(await hiddenProducts()).has(freeKeys.koreanJa);
const page = { kind: 'korean-ja-free' as const };

export async function generateMetadata(): Promise<Metadata> {
  if (!(await served())) return {};
  const locale = await currentLocale(), text = koreanSeriesText(locale, koreanJaFreeEntry), own = await ownText('product', freeKeys.koreanJa, locale);
  return pageMetadata({ page, title: str(own.meta_title) || str(own.title) || text.title, description: str(own.meta_description) || str(own.summary) || text.description, card: 'korean-ja-free' });
}

/** ハングル美文字練習帳 はじめての30日間. The file is handed out on the store: no copy of it is published on this site. */
export default async function KoreanJapaneseFreeWorkbook() {
  if (!(await served())) notFound();
  const locale = await currentLocale(), text = koreanSeriesText(locale, koreanJaFreeEntry), path = '/ja/free-workbook/korean-handwriting-ja';
  return <>
    <StructuredData page={page} nodes={({ canonical, language }) => {
      const item = workbook({ path, name: text.title, description: text.description, url: absoluteUrl(path), cover: koreanJaFreeEntry.cover, teachesLanguage: 'ko', pdfLanguages: ['ko', 'ja'],
        pages: koreanJaFreeEntry.pages, topics: [...koreanJaFreeEntry.topics], educationalLevel: 'Beginner', free: true });
      return [webPage({ type: 'ItemPage', canonical, name: text.title, description: text.description, language, mainEntity: item['@id'] as string }), item];
    }} />
    <KoreanSeriesPage locale={locale} entry={koreanJaFreeEntry} />
  </>;
}
