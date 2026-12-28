// Korean Handwriting, explained in English and in Japanese (editions['korean-handwriting-en'], ['korean-handwriting-ja']):
// their product pages. Two editions are two products with their own addresses. Pure module. Facts and English/Korean text
// of the English edition are the owner's verified catalog (korean-series-data.ts); those of the Japanese edition were read
// from its files (korean-series-ja-data.ts). Nothing here is a price, a file, a download or an order.
import type { Locale } from '../config.ts';
import { koreanIssues, type KoreanIssue } from '../editions.ts';
import { koreanSeriesSource } from './korean-series-data.ts';
import { koreanJaFreeTopics, koreanJaTopics } from './korean-series-ja-data.ts';

type Source = (typeof koreanSeriesSource)[number];
export type KoreanEditionId = 'korean-handwriting-en' | 'korean-handwriting-ja';

const pad = (month: number) => String(month).padStart(2, '0');

/** Product page of one monthly issue: /books/korean-handwriting-01 … -12, explained in Japanese …-ja-01 … -ja-12. */
export const koreanIssueSlug = (month: number, edition: KoreanEditionId = 'korean-handwriting-en') => `korean-handwriting-${edition === 'korean-handwriting-ja' ? 'ja-' : ''}${pad(month)}`;
/** Page of the free beginner workbook of each edition. */
export const koreanFreePath = '/free-workbook/korean-handwriting';
export const koreanJaFreePath = '/free-workbook/korean-handwriting-ja';

export type KoreanSeriesEntry = {
  edition: KoreanEditionId;
  slug: string | null;
  issue: KoreanIssue | null;
  cover: string;
  preview: string;
  pages: number;
  /** Dated lessons (monthly) or course days (free). */
  days: number;
  /** As printed in the PDF, in the language of its explanations. */
  topics: readonly string[];
};
export type KoreanEnglishEntry = KoreanSeriesEntry & { source: Source };

const sourceOf = (code: string) => {
  const found = koreanSeriesSource.find((entry) => entry.code === code);
  if (!found) throw new Error(`korean-series: no catalog entry ${code}`);
  return found;
};
const lessons = (source: Source) => Number(/(\d+) dated lessons|over (\d+) days/.exec(source.descriptionEn)?.slice(1).find(Boolean));

export const koreanFreeEntry: KoreanEnglishEntry = (() => {
  const source = sourceOf('00_Free');
  return { edition: 'korean-handwriting-en', slug: null, issue: null, source, topics: source.topicsEn, cover: '/covers/korean-handwriting-en-free.jpg', preview: '/previews/korean-handwriting/en-free.jpg', pages: source.pages, days: lessons(source) };
})();

export const koreanSeriesEntries: readonly KoreanEnglishEntry[] = koreanIssues.map((issue) => {
  const source = koreanSeriesSource.find((entry) => entry.code.startsWith(`${pad(issue.month)}_`));
  if (!source || source.pages !== issue.pages) throw new Error(`korean-series: catalog mismatch for month ${issue.month}`);
  return { edition: 'korean-handwriting-en', slug: koreanIssueSlug(issue.month), issue, source, topics: source.topicsEn, cover: issue.cover, preview: `/previews/korean-handwriting/en-${pad(issue.month)}.jpg`, pages: source.pages, days: lessons(source) };
});

/** Explained in Japanese: 83 pages over 30 days, and the same months and page counts as the English edition. */
export const koreanJaFreeEntry: KoreanSeriesEntry = { edition: 'korean-handwriting-ja', slug: null, issue: null, topics: koreanJaFreeTopics, cover: '/covers/korean-handwriting-ja-free.jpg', preview: '/previews/korean-handwriting/ja-free.jpg', pages: 83, days: 30 };
/** Only January's file has a Japanese cover; the others are printed with the English edition's cover, so that is what is shown. */
export const koreanJaEntries: readonly KoreanSeriesEntry[] = koreanIssues.map((issue, index) => ({
  edition: 'korean-handwriting-ja', slug: koreanIssueSlug(issue.month, 'korean-handwriting-ja'), issue, topics: koreanJaTopics[index],
  cover: issue.month === 1 ? '/covers/korean-handwriting-ja-01.jpg' : issue.cover, preview: `/previews/korean-handwriting/ja-${pad(issue.month)}.jpg`, pages: issue.pages, days: koreanJaTopics[index].length,
}));

export const koreanEditions = {
  'korean-handwriting-en': { entries: koreanSeriesEntries as readonly KoreanSeriesEntry[], free: koreanFreeEntry as KoreanSeriesEntry, freePath: koreanFreePath, language: 'en' },
  'korean-handwriting-ja': { entries: koreanJaEntries, free: koreanJaFreeEntry, freePath: koreanJaFreePath, language: 'ja' },
} as const;

export const findKoreanIssue = (slug: string) => [...koreanSeriesEntries, ...koreanJaEntries].find((entry) => entry.slug === slug) ?? null;
/** The same month explained in the other language. */
export const koreanSibling = (entry: KoreanSeriesEntry): KoreanSeriesEntry => {
  const other = koreanEditions[entry.edition === 'korean-handwriting-en' ? 'korean-handwriting-ja' : 'korean-handwriting-en'];
  return entry.issue ? other.entries[entry.issue.month - 1] : other.free;
};

const jaMonth = (month: number) => `${month}月号`;
const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const koreanMonthName = (locale: Locale, month: number) => (locale === 'ko' ? `${month}월호` : locale === 'ja' ? jaMonth(month) : enMonths[month - 1]);
/** Names of the Japanese edition, as on its product pages. */
export const koreanJaTitle = '365日、韓国語の手書き練習', koreanJaFreeTitle = 'ハングル美文字練習帳 はじめての30日間';

/** What the Japanese edition's files hold, in each page language. */
const jaDescription = (locale: Locale, { issue, days, pages }: KoreanSeriesEntry) => issue ? {
  ja: `毎日のテーマに沿って韓国語を手で書く、月刊の手書き練習帳です。${issue.month}月号は${days}日分、全${pages}ページ。1日3ページで、単語5つ、表現3つ、例文1つを練習し、文法のポイントを確かめてから自分の文を書きます。解説は日本語です。`,
  en: `A monthly workbook for writing Korean by hand, one theme a day. The ${enMonths[issue.month - 1]} issue has ${days} days on ${pages} pages. Each day has three pages: five words, three expressions and one example sentence, then a grammar point and a sentence of your own. The explanations are in Japanese.`,
  ko: `날마다 하나의 주제로 한국어를 손으로 쓰는 월간 교재입니다. ${issue.month}월호는 ${days}일 과정, 전체 ${pages}쪽입니다. 하루 3쪽씩 단어 5개, 표현 3개, 예문 1개를 연습하고 문법을 확인한 뒤 자신의 문장을 씁니다. 해설은 일본어입니다.`,
}[locale] : {
  ja: `ハングルをはじめて書く方のための、全${pages}ページの無料練習帳です。文字のしくみ、子音と母音、パッチムから始めて、音楽やドラマ、食べ物、旅行の言葉を書き、後半ではファンレターや日記にも挑戦します。1日2〜3ページ、${days}日間が目安です。`,
  en: `A free ${pages}-page workbook for writing Hangul for the first time, explained in Japanese. It starts with how the letters work, consonants, vowels and batchim, goes on to words about music, dramas, food and travel, and ends with a fan letter and a diary entry. The suggested pace is two or three pages a day for ${days} days.`,
  ko: `한글을 처음 쓰는 분을 위한 전체 ${pages}쪽의 무료 교재이며 해설은 일본어입니다. 글자의 짜임과 자음, 모음, 받침부터 시작해 음악과 드라마, 음식, 여행에 관한 말을 쓰고, 뒤에서는 팬레터와 일기도 써 봅니다. 하루 2~3쪽, ${days}일을 기준으로 합니다.`,
}[locale];

/** Display text of an entry in a storefront language. The product name is the edition's own title. */
export function koreanSeriesText(locale: Locale, entry: KoreanSeriesEntry) {
  const { issue } = entry, month = issue ? koreanMonthName(locale, issue.month) : null;
  const shared = { month, place: issue?.place ?? null, topics: entry.topics, topicsLang: koreanEditions[entry.edition].language };
  if (entry.edition === 'korean-handwriting-ja') return { ...shared, title: issue ? `${koreanJaTitle} — ${jaMonth(issue.month)}` : koreanJaFreeTitle, titleLang: 'ja' as const, description: jaDescription(locale, entry) };
  const { source } = entry as KoreanEnglishEntry;
  const description = locale === 'ko' ? source.descriptionKo : locale === 'en' ? source.descriptionEn
    : issue ? `「365日」シリーズの月刊デジタル手書き練習帳で、PDFは全${entry.pages}ページです。${issue.month}月号には日付入りのレッスンが${entry.days}日分あり、テーマごとの単語、短い表現、文法ひとつ、応用文、読み方のガイドと手書きの練習が入っています。解説は英語です。`
      : `韓国語の手書きを${entry.days}日間で練習する、全${entry.pages}ページの無料入門練習帳です。解説は英語です。ハングルの音節の組み立て、子音と母音、パッチム（終声）を紹介し、なぞり書きの練習と短い文の書き方の例を載せています。読み方の補助は学習者向けのおおよその目安で、国際音声記号（IPA）ではありません。`;
  /** The edition's title as published by the owner (English), Korean for the Korean storefront. */
  return { ...shared, title: locale === 'ko' ? source.titleKo : source.titleEn, titleLang: locale === 'ko' ? 'ko' as const : 'en' as const, description };
}
