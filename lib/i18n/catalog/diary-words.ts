// Diary wording for the English and Japanese storefronts (i18n Phase 2). Pure module (relative imports).
// Korean wording stays in lib/commerce/diary.ts (koDiaryWords). Only words change with the storefront language: the
// product (series, duration, record period, colour, SKU) is the same product in every language.
//
// The diary PDFs themselves are printed in Korean on every page (headings, prompts, dates with Korean weekdays,
// navigation and the usage notice; audit in docs/VALIDATION.md, session 54). Pages that sell or describe a diary in
// another language say so (catalog dictionaries: catalog.diary.fileLanguage).
import { koDiaryWords, type DiaryWords } from '../../commerce/diary.ts';
import type { DiaryDetails } from '../../commerce/readiness.ts';
import type { Locale } from '../config.ts';
import { diaryWords as homeDiaryWords } from '../home.ts';

const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const en: DiaryWords = {
  colour: (code) => homeDiaryWords.en.colours[code.trim().toLowerCase()] ?? code,
  duration: homeDiaryWords.en.duration,
  datedPeriod: (period) => `Dated ${period}`,
  dated: 'Dated',
  undated: 'Undated',
  year: (year) => String(year),
  edition: (series, duration, format) => `${series} · ${duration} · ${format}`,
  series: { 'coconenne-diary': 'Gathered Days Diary' },
  summaryPeriod: (choice, period) => (!choice.dated ? 'Undated · write in your own dates'
    : choice.monthFrom && choice.monthTo ? `Dated · ${enMonths[choice.monthFrom - 1]} ${choice.yearFrom} – ${enMonths[choice.monthTo - 1]} ${choice.yearTo}`
      : `Dated · ${period}`),
  colourCount: (count) => `${count} colours`,
  notOnSale: 'Not yet on sale',
  onSale: 'On sale',
  colourPreparing: 'Coming soon',
  separator: ' · ',
  format: 'Digital diary · PDF',
};

const ja: DiaryWords = {
  colour: (code) => homeDiaryWords.ja.colours[code.trim().toLowerCase()] ?? code,
  duration: homeDiaryWords.ja.duration,
  datedPeriod: (period) => `${period}年・日付入り`,
  dated: '日付入り',
  undated: '日付フリー',
  year: (year) => `${year}年`,
  edition: (series, duration, format) => `${series} ${duration}・${format}`,
  series: { 'coconenne-diary': '日々をあつめるダイアリー' },
  summaryPeriod: (choice, period) => (!choice.dated ? '日付フリー・日付は自分で書き込みます'
    : choice.monthFrom && choice.monthTo ? `日付入り・${choice.yearFrom}年${choice.monthFrom}月〜${choice.yearTo === choice.yearFrom ? '' : `${choice.yearTo}年`}${choice.monthTo}月`
      : `日付入り・${period}年`),
  colourCount: (count) => `全${count}色`,
  notOnSale: '販売準備中',
  onSale: '販売中',
  colourPreparing: '準備中',
  separator: '・',
  format: 'デジタルダイアリー（PDF）',
};

export const diaryWordsFor: Record<Locale, DiaryWords> = { ko: koDiaryWords, en, ja };

/** Fact lines of a diary product (the Korean original is diaryFacts in lib/commerce/readiness.ts). */
export function diaryFactsIn(locale: Exclude<Locale, 'ko'>, diary: DiaryDetails): string[] {
  const words = diaryWordsFor[locale];
  const facts: string[] = [];
  if (diary.dated === true && diary.yearFrom !== null) {
    const to = diary.yearTo ?? diary.yearFrom;
    facts.push(diary.monthFrom && diary.monthTo
      ? (locale === 'en' ? `Dated · ${enMonths[diary.monthFrom - 1]} ${diary.yearFrom} – ${enMonths[diary.monthTo - 1]} ${to}`
        : `日付入り・${diary.yearFrom}年${diary.monthFrom}月〜${to === diary.yearFrom ? '' : `${to}年`}${diary.monthTo}月`)
      : words.datedPeriod(`${diary.yearFrom}${to !== diary.yearFrom ? `–${to}` : ''}`));
  } else if (diary.dated === true) facts.push(words.dated);
  if (diary.dated === false) facts.push(locale === 'en' ? 'Undated (write in your own dates and start any time)' : '日付フリー（日付を書き込んで、いつからでも始められます）');
  if (diary.durationMonths) facts.push(locale === 'en' ? `${words.duration(diary.durationMonths)} of pages` : `${words.duration(diary.durationMonths)}分`);
  if (diary.colour) facts.push(locale === 'en' ? `Colour: ${words.colour(diary.colour)}` : `カラー：${words.colour(diary.colour)}`);
  return facts;
}
