import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { perRequest } from '@/lib/cache/render';
import { KoreanSeriesPage, type FreeDownload } from '@/components/korean-series-page';
import { koreanFreeAccess, koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { pageMetadata } from '@/lib/seo/metadata';
import { koreanFreeInline, koreanFreePages } from '@/lib/i18n/catalog/korean-free-pages';
import { megabytesIn } from '@/lib/i18n/format';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { koreanFreeEntry, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { englishFreeGuide } from '@/lib/i18n/catalog/free-guides';
import { faqPage, webPage, workbook } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';

/** Served only where the English-explained edition is (editionServed): a Korean-only deployment answers 404. */
async function served() {
  return editionServed('korean-handwriting-en', (await currentAvailability()).served);
}

export async function generateMetadata(): Promise<Metadata> {
  if (!(await served())) return {};
  const locale = await currentLocale();
  const text = koreanSeriesText(locale, koreanFreeEntry);
  // Primary (English storefront) only while the download is public in Storage; a local review copy never counts.
  const page = { kind: 'korean-free' as const, downloadPublic: koreanFreeAccess().state === 'public' };
  // SEO Phase 3 (DEC-088): the approved English search title and description while the English page offers the
  // download (they promise a no-sign-in download); sharing keeps a short title for messenger previews.
  if (locale === 'en' && (await koreanFreeAvailable())) {
    const guide = englishFreeGuide;
    return pageMetadata({ page, title: guide.search.title, absoluteTitle: true, description: guide.search.description, card: 'korean-free', social: guide.social });
  }
  return pageMetadata({ page, title: text.title, description: text.description, card: 'korean-free' });
}

/**
 * Beautiful Korean Handwriting, the English-explained free beginner workbook (owner file v1.1, SHA-256 verified by the
 * catalog generator). Only where it is available (koreanFreeAvailable, decided per request on the server: published in
 * public Storage, or local review) does the English page offer the download and every page; otherwise it says the free
 * download is coming soon. Korean and Japanese pages describe the workbook only; the Japanese-explained workbook has its
 * own page and is never replaced by this file.
 */
export default async function KoreanFreeWorkbook() {
  if (!(await served())) notFound();
  await perRequest(); // availability is read per request, never baked into a build
  const locale = await currentLocale();
  const available = locale === 'en' ? await koreanFreeAvailable() : null;
  const download: FreeDownload | undefined = available ? {
    url: available.pdf, size: megabytesIn(koreanFreeEntry.source.bytes),
    pages: koreanFreePages(catalogMessages.en.koreanSeries, koreanSeriesText('en', koreanFreeEntry).title, available.pageBase), inline: koreanFreeInline,
  } : undefined;
  const text = koreanSeriesText(locale, koreanFreeEntry);
  const guide = download ? englishFreeGuide : null;
  // Only a public Storage copy is named as the download in structured data; a local review route never is.
  const access = koreanFreeAccess();
  const publicPdf = access.state === 'public' ? access.pdf : null;
  return <>
    <StructuredData page={{ kind: 'korean-free', downloadPublic: publicPdf !== null }} nodes={({ canonical, language }) => {
      const item = workbook({
        // One workbook, identified by its public landing page (the English page); each language names it as its page shows it.
        path: '/en/free-workbook/korean-handwriting', name: text.title, description: text.description,
        url: absoluteUrl('/en/free-workbook/korean-handwriting'), cover: koreanFreeEntry.cover, teachesLanguage: 'ko', pdfLanguages: ['ko', 'en'],
        pages: koreanFreeEntry.pages, topics: koreanFreeEntry.source.topicsEn, educationalLevel: 'Beginner', free: true,
        copyrightNotice: '© coconenne. For personal study and home printing. No unauthorized sharing, resale or redistribution.',
        download: download && publicPdf ? { url: publicPdf, size: download.size, name: koreanFreeEntry.source.file } : null,
      });
      return [
        webPage({ type: 'ItemPage', canonical, name: text.title, description: guide ? guide.search.description : text.description, language, mainEntity: item['@id'] as string }),
        item,
        ...(guide ? [faqPage(canonical, language, guide.faq)] : []),
      ];
    }} />
    <KoreanSeriesPage locale={locale} entry={koreanFreeEntry} download={download} guide={guide} />
  </>;
}
