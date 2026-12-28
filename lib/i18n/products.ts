// Localized presentation of the Korean Handwriting series for the English and Japanese storefronts (i18n Phase 1).
// Product content, kept apart from the interface dictionaries. Pure module (relative imports) for node --test.
//
// Facts (titles, months, pages, places) come from the owner's English-edition catalog (v1.0; the free file is now v1.1) (lib/i18n/editions.ts).
// Nothing here is a price, a download or a purchase.
//   en: the English-explained edition
//   ja: the Japanese-explained edition
import { editionCovers, editions, featuredEdition, koreanFreeWorkbook, type EditionId, type KoreanIssue } from './editions.ts';

export type ShowcaseLocale = 'en' | 'ja';

type Copy = {
  edition: EditionId;
  seriesTitle: string;
  freeTitle: string;
  monthName: (month: number) => string;
  place: Record<KoreanIssue['place'], string>;
  /** First topic of each month (catalog monthly_topics_en, in order). */
  topics: readonly string[];
  /** availableText/open: only where this storefront's own free workbook can be opened (English). */
  panelFree: { eyebrow: string; title: string; text: string; availableText?: string; open?: string };
  panelIssue: { eyebrow: (month: number) => string; title: (issue: KoreanIssue) => string; text: (issue: KoreanIssue) => string };
  books: { eyebrow: string; title: string; note: string };
  cardMeta: (issue: KoreanIssue) => string;
  coverAlt: (issue: KoreanIssue | null) => string;
  /** Visible label naming another edition's cover; null when the cover is the edition's own. */
  sampleLabel: string | null;
  /** Status shown wherever a price or download would be. */
  status: string;
};

const season = (month: number) => (month === 12 || month <= 2 ? 0 : month <= 5 ? 1 : month <= 8 ? 2 : 3);

const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const showcase: Record<ShowcaseLocale, Copy> = {
  en: {
    edition: featuredEdition.en,
    seriesTitle: '365 Days of Beautiful Korean Handwriting',
    freeTitle: 'Beautiful Korean Handwriting',
    monthName: (month) => enMonths[month - 1],
    place: {
      Seoul: 'Seoul', Jeonju: 'Jeonju', Jeju: 'Jeju', Jinhae: 'Jinhae', Boseong: 'Boseong', Suncheon: 'Suncheon',
      Gangneung: 'Gangneung', Busan: 'Busan', Gyeongju: 'Gyeongju', Sokcho: 'Sokcho', Suwon: 'Suwon', Pyeongchang: 'Pyeongchang',
    },
    topics: [
      'New year and wishes', 'Family members', 'Signs of spring', 'Cherry blossoms in Jinhae', 'Green tea fields', 'Hydrangeas in bloom',
      'Summer by the sea', 'A summer night in Busan', 'A walk near Cheomseongdae', 'Autumn in Seoraksan', 'Discover Suwon', 'Winter in Pyeongchang',
    ],
    panelFree: {
      eyebrow: 'First steps',
      title: 'Your first Hangul letters',
      text: `Beautiful Korean Handwriting · a ${koreanFreeWorkbook.days}-day beginner workbook · ${koreanFreeWorkbook.pages} pages. Free download coming soon.`,
      availableText: `Beautiful Korean Handwriting · a ${koreanFreeWorkbook.days}-day beginner workbook · ${koreanFreeWorkbook.pages} pages. Free to download, no sign-in needed.`,
      open: 'Open the free workbook',
    },
    panelIssue: {
      eyebrow: (month) => `${['Winter', 'Spring', 'Summer', 'Autumn'][season(month)]} in Korea`,
      title: (issue) => `${enMonths[issue.month - 1]} in ${issue.place}`,
      text: (issue) => `365 Days of Beautiful Korean Handwriting · ${enMonths[issue.month - 1]}. Coming soon.`,
    },
    books: {
      eyebrow: 'Korean handwriting workbooks',
      title: 'Which month will you write?',
      note: 'Twelve monthly workbooks that follow a year in Korea, each explained in English.',
    },
    cardMeta: (issue) => `PDF · ${issue.pages} pages · Coming soon`,
    coverAlt: (issue) => issue
      ? `Cover of 365 Days of Beautiful Korean Handwriting, ${enMonths[issue.month - 1]} (${issue.place})`
      : 'Cover of Beautiful Korean Handwriting, a 30-day beginner workbook',
    sampleLabel: null,
    status: 'Coming soon',
  },
  ja: {
    edition: featuredEdition.ja,
    seriesTitle: '365日、韓国語の手書き練習',
    freeTitle: 'ハングル美文字練習帳 はじめての30日間',
    monthName: (month) => `${month}月号`,
    place: {
      Seoul: 'ソウル', Jeonju: '全州', Jeju: '済州島', Jinhae: '鎮海', Boseong: '宝城', Suncheon: '順天',
      Gangneung: '江陵', Busan: '釜山', Gyeongju: '慶州', Sokcho: '束草', Suwon: '水原', Pyeongchang: '平昌',
    },
    topics: [
      '新年の願いごと', '家族のこと', '春のきざし', '鎮海の桜', '緑の茶畑', '咲きはじめたあじさい',
      '海辺の夏', '釜山の夏の夜', '瞻星台のあたりを散歩', '雪岳山の秋', '水原を歩く', '平昌の冬',
    ],
    panelFree: {
      eyebrow: 'はじめての方へ',
      title: 'ハングルを書いてみる',
      text: '日本語で解説する、30日間の無料練習帳です。',
    },
    panelIssue: {
      eyebrow: (month) => `${['冬', '春', '初夏', '秋'][season(month)]}の一冊`,
      title: (issue) => [
        '新しい年のソウルへ', '雪の残る全州へ', '菜の花が咲く済州島へ', '桜並木の鎮海へ', '新緑の茶畑、宝城へ', 'あじさいの咲く順天へ',
        '夏の海、江陵へ', '夏の夜の釜山へ', '秋の気配の慶州へ', '紅葉の雪岳山、束草へ', '晩秋の水原へ', '雪景色の平昌へ',
      ][issue.month - 1],
      text: (issue) => `365日、韓国語の手書き練習 ${issue.month}月号。日本語で解説しています。`,
    },
    books: {
      eyebrow: '韓国語の手書き練習帳',
      title: 'どの月から書いてみますか？',
      note: '韓国の1年をめぐる月刊12冊があります。解説はすべて日本語です。',
    },
    cardMeta: (issue) => `PDF・${issue.pages}ページ・日本語解説`,
    coverAlt: (issue) => issue
      ? `「365日、韓国語の手書き練習」${issue.month}月号の表紙`
      : '無料練習帳「ハングル美文字練習帳 はじめての30日間」の表紙',
    sampleLabel: null,
    status: '準備中',
  },
};

/** Cover rules for a storefront: whose covers it may show and whether they must carry the sample label. */
export function showcaseCovers(locale: ShowcaseLocale) {
  const copy = showcase[locale];
  const covers = editionCovers(copy.edition);
  if (!covers) return null;
  if (!covers.own && copy.sampleLabel === null) throw new Error(`${locale}: another edition's covers need a visible sample label`);
  return { ...covers, label: covers.own ? null : copy.sampleLabel, freeCover: koreanFreeWorkbook.cover, explanation: editions[copy.edition].explanation };
}
