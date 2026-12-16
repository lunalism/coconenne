import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { KoreanSeriesPage, type FreeDownload } from '@/components/korean-series-page';
import { koreanFreeAccess, koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { pageMetadata } from '@/lib/seo/metadata';
import { koreanFreeInline, koreanFreePages } from '@/lib/i18n/catalog/korean-free-pages';
import { megabytesIn } from '@/lib/i18n/format';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { koreanFreeEntry, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';

/** Served only where the English-explained edition is (editionServed): a Korean-only deployment answers 404. */
async function served() {
  return editionServed('korean-handwriting-en', (await currentAvailability()).served);
}

export async function generateMetadata(): Promise<Metadata> {
  if (!(await served())) return {};
  const locale = await currentLocale();
  const text = koreanSeriesText(locale, koreanFreeEntry);
  // Primary (English storefront) only while the download is public in Storage; a local review copy never counts.
  return pageMetadata({ page: { kind: 'korean-free', downloadPublic: koreanFreeAccess().state === 'public' }, title: text.title, description: text.description, card: 'korean-free' });
}

/**
 * Beautiful Korean Handwriting, the English-explained free beginner workbook (owner file v1.1, SHA-256 verified by the
 * catalog generator). Only where it is available (koreanFreeAvailable, decided per request on the server: published in
 * public Storage, or local review) does the English page offer the download and every page; otherwise it says the free
 * download is coming soon. Korean and Japanese pages describe the workbook only: the
 * Japanese-explained edition is planned (準備中) and is never replaced by this file.
 */
export default async function KoreanFreeWorkbook() {
  if (!(await served())) notFound();
  await connection(); // availability is read per request, never baked into a build
  const locale = await currentLocale();
  const available = locale === 'en' ? await koreanFreeAvailable() : null;
  const download: FreeDownload | undefined = available ? {
    url: available.pdf, size: megabytesIn(koreanFreeEntry.source.bytes),
    pages: koreanFreePages(catalogMessages.en.koreanSeries, koreanSeriesText('en', koreanFreeEntry).title, available.pageBase), inline: koreanFreeInline,
  } : undefined;
  return <KoreanSeriesPage locale={locale} entry={koreanFreeEntry} download={download} />;
}
