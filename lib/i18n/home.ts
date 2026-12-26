// Words shared by the diary pages in English and Japanese (i18n Phase 1). Pure module.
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
