// Editorial homepage content per storefront locale (i18n Phase 1): content examples, not interface strings.
// Pure module. Korean entries are the existing approved copy, unchanged.
import type { Locale } from './config.ts';

export type Story = { glyph: string; glyphLang: 'ja' | 'ko'; label: string; title: string };

/** “글씨 옆의 작은 이야기”: labelled on the page as a content example (no articles exist yet). */
export const stories: Record<Locale, readonly Story[]> = {
  ko: [
    { glyph: 'き', glyphLang: 'ja', label: '글자의 모양', title: '인쇄체와 손글씨의 ‘き’는 왜 다를까요?' },
    { glyph: '秋', glyphLang: 'ja', label: '계절의 일본어', title: '가을을 담은 일본어 한 문장' },
    { glyph: '紙', glyphLang: 'ja', label: '연습의 시간', title: '종이와 태블릿, 어떻게 시작할까요?' },
  ],
  en: [
    { glyph: 'ㄱ', glyphLang: 'ko', label: 'Letter shapes', title: 'Why does ㄱ look different in print and by hand?' },
    { glyph: '눈', glyphLang: 'ko', label: 'Seasonal Korean', title: 'A Korean sentence for the first snow' },
    { glyph: '글', glyphLang: 'ko', label: 'Practice time', title: 'Paper or tablet: where to begin?' },
  ],
  ja: [
    { glyph: 'ㄱ', glyphLang: 'ko', label: '文字のかたち', title: '活字と手書きの「ㄱ」は、なぜ違うのでしょう？' },
    { glyph: '눈', glyphLang: 'ko', label: '季節の韓国語', title: '初雪の日に書きたい、韓国語のひとこと' },
    { glyph: '글', glyphLang: 'ko', label: '練習の時間', title: '紙とタブレット、どちらから始めますか？' },
  ],
};

/** Diary colour names and lengths for the English and Japanese storefronts (Korean: lib/commerce/diary.ts). */
export const diaryWords = {
  en: {
    colours: { sage: 'Sage', oatmeal: 'Oatmeal', dusty_blue: 'Dusty Blue', rose_beige: 'Rose Beige', aqua_2027: 'Aqua 2027' } as Record<string, string>,
    duration: (months: number) => (months >= 12 && months % 12 === 0 ? `${months / 12} ${months === 12 ? 'year' : 'years'}` : `${months} months`),
    coverAlts: [
      'Six-month undated diary, Oatmeal cover',
      '2027 one-year dated diary, Sage cover',
      'Two-year undated diary, Dusty Blue cover',
      '2027–2029 three-year dated diary, Rose Beige cover',
      '2027–2031 five-year dated diary, Aqua 2027 cover',
    ],
  },
  ja: {
    colours: { sage: 'セージ', oatmeal: 'オートミール', dusty_blue: 'ダスティブルー', rose_beige: 'ローズベージュ', aqua_2027: 'アクア2027' } as Record<string, string>,
    duration: (months: number) => (months >= 12 && months % 12 === 0 ? `${months / 12}年` : `${months}か月`),
    coverAlts: [
      '6か月・フリー日付のダイアリー、オートミールの表紙',
      '2027年・1年の日付入りダイアリー、セージの表紙',
      '2年・フリー日付のダイアリー、ダスティブルーの表紙',
      '2027〜2029年・3年の日付入りダイアリー、ローズベージュの表紙',
      '2027〜2031年・5年の日付入りダイアリー、アクア2027の表紙',
    ],
  },
} as const;
