// Social sharing cards (1200 × 630, public/og/<name>.jpg), written by `node scripts/brand-assets.mjs cards`.
// Pure data module (relative .ts imports): the generator and lib/seo/metadata.ts read the same list.
//
// Every word on a card is copy the storefront already shows (page titles, meta titles, approved labels); every
// image is a published cover from public/covers. No price, rating, review, sales claim, slogan, interior page or
// customer information ever goes on a card.
import { freeWorkbook, issues, seriesTitle } from '../catalog.ts';
import type { Locale } from '../i18n/config.ts';
import { koreanSeriesSource } from '../i18n/catalog/korean-series-data.ts';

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
  /** Text alternative for og:image:alt / twitter:image:alt. */
  alt: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
const enIssue = (month: number) => koreanSeriesSource.find((entry) => entry.code.startsWith(`${pad(month)}_`))!;
const enFree = koreanSeriesSource.find((entry) => entry.code === '00_Free')!;
const diaryCovers = ['/covers/diary-1year-dated-2027-sage.jpg', '/covers/diary-3year-dated-2027-2029-rose-beige.jpg', '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg'];

export const cardList: readonly Card[] = [
  { name: 'home-ko', locale: 'ko', eyebrow: '손으로 쓰는 시간', title: ['쓰는 즐거움.', '한 장에서, 한 권으로.'], note: '일본어 손글씨 교재와 기록하는 디지털 다이어리.',
    covers: [freeWorkbook.cover, issues[0].cover, diaryCovers[0]], alt: 'coconenne: 무료 일본어 손글씨 워크북, 월간 교재, 디지털 다이어리 표지' },
  { name: 'home-en', locale: 'en', eyebrow: 'Time to write by hand', title: ['Discover Korea,', 'one page at a time.'], note: 'Korean handwriting workbooks that follow the seasons in Korea',
    covers: ['/covers/korean-handwriting-en-free.jpg', '/covers/korean-handwriting-en-01.jpg', diaryCovers[0]], alt: 'coconenne: covers of the free Korean handwriting workbook, a monthly workbook and a digital diary' },
  { name: 'home-ja', locale: 'ja', eyebrow: '手で書く時間', title: ['一文字ずつ、', '韓国語を', 'もっと身近に。'], note: 'ハングルの基本から、季節を感じる言葉まで。',
    covers: ['/covers/korean-handwriting-en-free.jpg', diaryCovers[0]], alt: 'coconenne：韓国語の手書き練習帳とデジタルダイアリーの表紙' },
  { name: 'bimoji-free', locale: 'ko', eyebrow: `무료 워크북 · A4 PDF ${freeWorkbook.pages}쪽`, title: ['하루 한 장,', '일본어 손글씨 교정'], note: freeWorkbook.plan,
    covers: [freeWorkbook.cover], alt: `${freeWorkbook.title} 표지 (표지 제목 ${freeWorkbook.printedTitle})` },
  { name: 'korean-free', locale: 'en', eyebrow: `Free workbook · A4 PDF · ${enFree.pages} pages`, title: ['Beautiful Korean', 'Handwriting'], note: '30-Day Beginner Workbook · explained in English',
    covers: ['/covers/korean-handwriting-en-free.jpg'], alt: `Cover of ${enFree.titleEn}` },
  { name: 'bimoji-series', locale: 'ko', eyebrow: '월간 교재 · 1월호부터 12월호까지', title: ['365일 일본어', '바른 글씨 습관'], note: '1월호부터 12월호까지, 하루 3쪽씩 따라 쓰는 일본어 손글씨',
    covers: [issues[0].cover, issues[3].cover, issues[9].cover], alt: `${seriesTitle} 1월호, 4월호, 10월호 표지` },
  { name: 'korean-series', locale: 'en', eyebrow: 'Twelve monthly workbooks', title: ['365 Days of Beautiful', 'Korean Handwriting'], note: 'Explained in English',
    covers: ['/covers/korean-handwriting-en-01.jpg', '/covers/korean-handwriting-en-04.jpg', '/covers/korean-handwriting-en-10.jpg'], alt: 'Covers of the January, April and October issues of 365 Days of Beautiful Korean Handwriting' },
  ...issues.map((issue): Card => ({ name: issue.slug, locale: 'ko', eyebrow: `월간 교재 · A4 PDF ${issue.pages}쪽 · ${issue.days}일 과정`,
    title: ['365일 일본어', '바른 글씨 습관', `${issue.month}월호`], covers: [issue.cover], alt: issue.coverAlt })),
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
  { name: 'diaries-ja', locale: 'ja', eyebrow: 'デジタルダイアリー・PDF', title: ['日々をあつめるダイアリー'], note: '6か月から5年まで、日付入りと日付フリー',
    covers: diaryCovers, alt: '日々をあつめるダイアリーの表紙3種（1年・3年・5年）' },
  { name: 'fumiune-ko', locale: 'ko', eyebrow: '서체 개발', title: ['FUMIUNE'], note: '한국어, 영어, 일본어를 함께 지원할 다국어 서체를 준비하고 있습니다.', covers: [], alt: 'FUMIUNE 서체 개발 이야기' },
  { name: 'fumiune-en', locale: 'en', eyebrow: 'Typeface in progress', title: ['FUMIUNE'], note: 'A typeface that writes Korean, English and Japanese together', covers: [], alt: 'FUMIUNE, a typeface in progress' },
  { name: 'fumiune-ja', locale: 'ja', eyebrow: '書体の開発', title: ['FUMIUNE'], note: '韓国語・英語・日本語をいっしょに書ける、多言語の書体', covers: [], alt: '書体FUMIUNEの開発' },
];

export const cardByName = new Map(cardList.map((card) => [card.name, card]));
/** Served path of a card image. */
export const cardPath = (name: string) => `/og/${name}.jpg`;
export const cardSize = { width: 1200, height: 630 } as const;
