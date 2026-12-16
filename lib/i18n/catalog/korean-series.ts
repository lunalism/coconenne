// Korean Handwriting, English-explained edition (editions['korean-handwriting-en']): its preview product pages
// (i18n Phase 2). Pure module. Facts and English/Korean text are the owner's verified catalog (korean-series-data.ts);
// the Japanese description is a translation of that text. Nothing here is a price, a file, a download or an order:
// the edition is status 'preview' and every page that shows it says it is not on sale.
import type { Locale } from '../config.ts';
import { koreanIssues, type KoreanIssue } from '../editions.ts';
import { koreanSeriesSource } from './korean-series-data.ts';

type Source = (typeof koreanSeriesSource)[number];

const pad = (month: number) => String(month).padStart(2, '0');

/** Product page of one monthly issue: /books/korean-handwriting-01 … -12 (and /en/…, /ja/…). */
export const koreanIssueSlug = (month: number) => `korean-handwriting-${pad(month)}`;
/** Page of the free beginner workbook of this edition. */
export const koreanFreePath = '/free-workbook/korean-handwriting';

export type KoreanSeriesEntry = {
  slug: string | null;
  issue: KoreanIssue | null;
  source: Source;
  cover: string;
  preview: string;
  pages: number;
  /** Dated lessons (monthly) or course days (free), from the catalog description. */
  days: number;
};

const sourceOf = (code: string) => {
  const found = koreanSeriesSource.find((entry) => entry.code === code);
  if (!found) throw new Error(`korean-series: no catalog entry ${code}`);
  return found;
};
const lessons = (source: Source) => Number(/(\d+) dated lessons|over (\d+) days/.exec(source.descriptionEn)?.slice(1).find(Boolean));

export const koreanFreeEntry: KoreanSeriesEntry = (() => {
  const source = sourceOf('00_Free');
  return { slug: null, issue: null, source, cover: '/covers/korean-handwriting-en-free.jpg', preview: '/previews/korean-handwriting/en-free.jpg', pages: source.pages, days: lessons(source) };
})();

export const koreanSeriesEntries: readonly KoreanSeriesEntry[] = koreanIssues.map((issue) => {
  const source = koreanSeriesSource.find((entry) => entry.code.startsWith(`${pad(issue.month)}_`));
  if (!source || source.pages !== issue.pages) throw new Error(`korean-series: catalog mismatch for month ${issue.month}`);
  return { slug: koreanIssueSlug(issue.month), issue, source, cover: issue.cover, preview: `/previews/korean-handwriting/en-${pad(issue.month)}.jpg`, pages: source.pages, days: lessons(source) };
});

export const findKoreanIssue = (slug: string) => koreanSeriesEntries.find((entry) => entry.slug === slug) ?? null;

const jaMonth = (month: number) => `${month}月号`;
const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Display text of an entry in a storefront language. The product name is the edition's own (English) title. */
export function koreanSeriesText(locale: Locale, entry: KoreanSeriesEntry) {
  const { source, issue } = entry;
  const month = issue ? (locale === 'ko' ? `${issue.month}월호` : locale === 'ja' ? jaMonth(issue.month) : enMonths[issue.month - 1]) : null;
  const description = locale === 'ko' ? source.descriptionKo : locale === 'en' ? source.descriptionEn
    : issue ? `「365日」シリーズの月刊デジタル手書き練習帳で、PDFは全${entry.pages}ページです。${issue.month}月号には日付入りのレッスンが${entry.days}日分あり、テーマごとの単語、短い表現、文法ひとつ、応用文、読み方のガイドと手書きの練習が入っています。`
      : `韓国語の手書きを${entry.days}日間で練習する、全${entry.pages}ページの無料入門練習帳です。ハングルの音節の組み立て、子音と母音、パッチム（終声）を紹介し、なぞり書きの練習と短い文の書き方の例を載せています。読み方の補助は学習者向けのおおよその目安で、国際音声記号（IPA）ではありません。`;
  return {
    /** The edition's title as published by the owner (English), Korean for the Korean storefront. */
    title: locale === 'ko' ? source.titleKo : source.titleEn,
    titleLang: locale === 'ko' ? 'ko' : 'en',
    month,
    place: issue?.place ?? null,
    description,
    /** Topics as printed in the PDF (English). */
    topics: source.topicsEn,
  };
}

export const koreanMonthName = (locale: Locale, month: number) => (locale === 'ko' ? `${month}월호` : locale === 'ja' ? jaMonth(month) : enMonths[month - 1]);
