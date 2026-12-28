// Social sharing cards (1200 × 630, public/og/<name>.jpg), written by `node scripts/brand-assets.mjs cards`.
// Pure data module (relative .ts imports): the generator and lib/seo/metadata.ts read the same list.
//
// Every word on a card is copy the storefront already shows (page titles, meta titles, approved labels); every
// image is a published cover from public/covers or a genuine Mellow screen from public/portfolio. No price, rating, review, sales claim, slogan, interior page or
// customer information ever goes on a card.
import { freeWorkbook, issues, seriesTitle } from '../catalog.ts';
import type { Locale } from '../i18n/config.ts';
import { koreanSeriesSource } from '../i18n/catalog/korean-series-data.ts';
import { appScreens } from '../portfolio/assets.ts';
import { mellow } from '../portfolio/mellow-copy.ts';

export type Card = {
  name: string;
  locale: Locale;
  /** Small line above the title. */
  eyebrow: string;
  /** Title lines (already broken where the page breaks them). */
  title: readonly string[];
  /** Optional line under the title (an existing description phrase). */
  note?: string;
  /** Published covers (public paths), drawn on the right; none → the “c.” mark. */
  covers: readonly string[];
  /** Mellow app screens (public paths): beside the covers, or alone on the Mellow card. */
  screens?: readonly string[];
  /** Text alternative for og:image:alt / twitter:image:alt. */
  alt: string;
  /** The same in the other languages whose pages share this card. */
  altIn?: Partial<Record<Locale, string>>;
};

const pad = (n: number) => String(n).padStart(2, '0');
const enIssue = (month: number) => koreanSeriesSource.find((entry) => entry.code.startsWith(`${pad(month)}_`))!;
const enFree = koreanSeriesSource.find((entry) => entry.code === '00_Free')!;
const screen = (locale: Locale, index: number) => Object.values(appScreens(locale)[index].webp).at(-1)!;
const diaryCovers = ['/covers/diary-1year-dated-2027-sage.jpg', '/covers/diary-3year-dated-2027-2029-rose-beige.jpg', '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg'];

export const cardList: readonly Card[] = [
  { name: 'home-ko', locale: 'ko', eyebrow: 'Made by Chris', title: ['앱과 글자,', '기록의 도구'], note: 'iPhone 앱 Mellow, 손글씨 교재, 디지털 다이어리, 서체 FUMIUNE',
    covers: [freeWorkbook.cover, diaryCovers[0]], screens: [screen('ko', 4)], alt: 'coconenne: iPhone 앱 Mellow 화면, 일본어 손글씨 워크북과 디지털 다이어리 표지' },
  { name: 'home-en', locale: 'en', eyebrow: 'Made by Chris', title: ['Apps, letters', 'and diaries'], note: 'Mellow for iPhone, handwriting workbooks, digital diaries and FUMIUNE',
    covers: ['/covers/korean-handwriting-en-free.jpg', diaryCovers[0]], screens: [screen('en', 4)], alt: 'coconenne: a Mellow screen and the covers of a Korean handwriting workbook and a digital diary' },
  { name: 'home-ja', locale: 'ja', eyebrow: 'Made by Chris', title: ['アプリと文字、', '記録の道具'], note: 'iPhoneアプリMellow、手書き練習帳、デジタルダイアリー、書体FUMIUNE',
    covers: ['/covers/korean-handwriting-ja-free.jpg', diaryCovers[0]], screens: [screen('ja', 4)], alt: 'coconenne：Mellowの画面と、韓国語の手書き練習帳、デジタルダイアリーの表紙' },
  ...(['ko', 'en', 'ja'] as const).map((locale): Card => ({ name: `mellow-${locale}`, locale, eyebrow: mellow[locale].label, title: locale === 'ja' ? mellow.ja.line.split(/(?<=、)\u200b?/) : [mellow[locale].line], covers: [],
    screens: [screen(locale, 1), screen(locale, 4)], alt: { ko: 'Mellow의 편집 화면과 최종 확인 화면', en: 'Mellow screens: editing clips and saving the finished video', ja: 'Mellowの編集画面と最終確認画面' }[locale] })),
  { name: 'bimoji-free', locale: 'ko', eyebrow: `무료 워크북 · A4 PDF ${freeWorkbook.pages}쪽`, title: ['하루 한 장,', '일본어 손글씨 교정'], note: freeWorkbook.plan,
    covers: [freeWorkbook.cover], alt: `${freeWorkbook.title} 표지 (표지 제목 ${freeWorkbook.printedTitle})`,
    altIn: { en: `Cover of the free Japanese handwriting workbook (${freeWorkbook.printedTitle})`, ja: `無料の日本語手書き練習帳「${freeWorkbook.printedTitle}」の表紙` } },
  { name: 'korean-free', locale: 'en', eyebrow: `Free workbook · A4 PDF · ${enFree.pages} pages`, title: ['Beautiful Korean', 'Handwriting'], note: '30-Day Beginner Workbook · explained in English',
    covers: ['/covers/korean-handwriting-en-free.jpg'], alt: `Cover of ${enFree.titleEn}` },
  { name: 'bimoji-series', locale: 'ko', eyebrow: '월간 교재 · 1월호부터 12월호까지', title: ['365일 일본어', '바른 글씨 습관'], note: '1월호부터 12월호까지, 하루 3쪽씩 따라 쓰는 일본어 손글씨',
    covers: [issues[0].cover, issues[3].cover, issues[9].cover], alt: `${seriesTitle} 1월호, 4월호, 10월호 표지` },
  { name: 'korean-series', locale: 'en', eyebrow: 'Twelve monthly workbooks', title: ['365 Days of Beautiful', 'Korean Handwriting'], note: 'Explained in English',
    covers: ['/covers/korean-handwriting-en-01.jpg', '/covers/korean-handwriting-en-04.jpg', '/covers/korean-handwriting-en-10.jpg'], alt: 'Covers of the January, April and October issues of 365 Days of Beautiful Korean Handwriting' },
  { name: 'korean-ja-free', locale: 'ja', eyebrow: '無料の教材・A4 PDF・83ページ', title: ['美しい韓国語の', '手書き文字'], note: '30日間の入門練習帳・日本語解説',
    covers: ['/covers/korean-handwriting-ja-free.jpg'], alt: '韓国語の手書き練習帳（日本語解説）無料版の表紙' },
  { name: 'korean-series-ja', locale: 'ja', eyebrow: '1月号から12月号まで', title: ['365日、美しい', '韓国語の手書き'], note: '日本語解説の韓国語手書き練習帳',
    covers: ['/covers/korean-handwriting-ja-01.jpg', '/covers/korean-handwriting-ja-free.jpg'], alt: '日本語解説の韓国語手書き練習帳、1月号と無料版の表紙' },
  ...issues.map((issue): Card => ({ name: issue.slug, locale: 'ko', eyebrow: `월간 교재 · A4 PDF ${issue.pages}쪽 · ${issue.days}일 과정`,
    title: ['365일 일본어', '바른 글씨 습관', `${issue.month}월호`], covers: [issue.cover], alt: issue.coverAlt,
    altIn: { en: `Cover of the Japanese handwriting workbook, issue ${issue.month}`, ja: `日本語の手書き練習帳 ${issue.month}月号の表紙` } })),
  ...Array.from({ length: 12 }, (_, i): Card => {
    const entry = enIssue(i + 1);
    const month = entry.titleEn.split(' — ')[1];
    return { name: `korean-handwriting-${pad(i + 1)}`, locale: 'en', eyebrow: `Monthly workbook · A4 PDF · ${entry.pages} pages`,
      title: ['365 Days of Beautiful', 'Korean Handwriting', month], note: 'Explained in English', covers: [`/covers/korean-handwriting-en-${pad(i + 1)}.jpg`], alt: `Cover of ${entry.titleEn}` };
  }),
  { name: 'diaries-ko', locale: 'ko', eyebrow: '디지털 다이어리 · PDF', title: ['하루를 모으는 다이어리'], note: '6개월부터 5년까지, 날짜가 있는 판과 없는 판',
    covers: diaryCovers, alt: '하루를 모으는 다이어리 표지 세 가지 (1년, 3년, 5년)' },
  { name: 'diaries-en', locale: 'en', eyebrow: 'Digital diaries · PDF', title: ['Gathered Days Diary'], note: 'From six months to five years, dated or undated',
    covers: diaryCovers, alt: 'Three Gathered Days Diary covers (one, three and five years)' },
  { name: 'diaries-ja', locale: 'ja', eyebrow: 'デジタルダイアリー・PDF', title: ['日々をあつめるダイアリー'], note: '6か月から5年まで、日付入りとフリー日付',
    covers: diaryCovers, alt: '日々をあつめるダイアリーの表紙3種（1年・3年・5年）' },
  { name: 'fumiune-ko', locale: 'ko', eyebrow: '서체 개발', title: ['FUMIUNE'], note: '한국어, 영어, 일본어를 함께 지원할 다국어 서체를 준비하고 있습니다.', covers: [], alt: 'FUMIUNE 서체 개발 이야기' },
  { name: 'fumiune-en', locale: 'en', eyebrow: 'Typeface in progress', title: ['FUMIUNE'], note: 'A typeface that writes Korean, English and Japanese together', covers: [], alt: 'FUMIUNE, a typeface in progress' },
  { name: 'fumiune-ja', locale: 'ja', eyebrow: '書体の開発', title: ['FUMIUNE'], note: '韓国語・英語・日本語をいっしょに書ける、多言語の書体', covers: [], alt: '書体FUMIUNEの開発' },
];

export const cardByName = new Map(cardList.map((card) => [card.name, card]));
/** Served path of a card image. */
export const cardPath = (name: string) => `/og/${name}.jpg`;
export const cardSize = { width: 1200, height: 630 } as const;
