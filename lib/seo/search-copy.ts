// Search titles and descriptions in each language's own shopping words (research of 2026-12-31, docs/SEO.md §Wording).
// Pure module (node --test). What Studio stores for a page (검색 제목, 검색 설명) always comes first.
//
// Every fact is one the page already states: length, dated or not, the record period, what one day holds, the editions and
// colours a purchase brings, page and day counts. App names (Goodnotes and others) are left out: which apps follow the links
// was not tested. The diaries hold a photo and a few lines a day and no schedule, so in English they are journals, not planners.
import type { Issue } from '../catalog.ts';
import type { DiaryPreviewGroup } from '../diary-previews.ts';
import type { KoreanSeriesEntry } from '../i18n/catalog/korean-series.ts';
import type { Locale } from '../i18n/config.ts';

export type SearchCopy = { title: string; description: string };
const enMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const enNumbers = ['', 'one', 'two', 'three', 'four', 'five'];

type Edition = Pick<DiaryPreviewGroup, 'months' | 'dated' | 'yearFrom' | 'yearTo'>;
/**
 * A diary edition. `colour`: the colour's name on the pages of the other colours, null on the page that stands for the diary.
 * `everyColour`: one purchase brings all five colours, as on the outside stores.
 */
export function diarySearch(locale: Locale, edition: Edition, { colour = null, everyColour = true, japanese = false }: { colour?: string | null; everyColour?: boolean; /** This diary has a Japanese PDF as well. */ japanese?: boolean } = {}): SearchCopy {
  const { months, dated, yearFrom: from, yearTo: to } = edition, years = months / 12, one = from === to;
  if (locale === 'ko') {
    const name = dated ? (one ? `${from} 디지털 다이어리 PDF, 1년 날짜형` : `${years}년 다이어리 PDF ${from}–${to}, 디지털 날짜형`)
      : months === 6 ? '날짜 없는 6개월 디지털 다이어리 PDF, 만년형 속지' : `날짜 없는 ${years}년 디지털 다이어리 PDF, 만년형 속지`;
    const body = dated && one ? `${from}년 1월 1일부터 12월 31일까지 날짜와 요일이 적힌 하루 한 장 디지털 다이어리입니다. 사진 한 장과 몇 줄의 기록을 남깁니다.`
      : dated ? `${from}년부터 ${to}년까지 ${years}년의 같은 날짜를 한 페이지에 모아 적는 디지털 다이어리입니다. 해마다 사진 한 장과 기록 줄이 있습니다.`
      : years <= 1 ? `원하는 달에 시작해 날짜를 직접 적는 ${years === 1 ? '1년' : '6개월'} 만년형 디지털 다이어리입니다. 하루 한 장에 사진과 몇 줄의 기록을 남깁니다.`
      : `원하는 달에 시작해 같은 날짜를 ${years}년 동안 한 페이지에 이어 적는 만년형 디지털 다이어리입니다. 연도와 날짜는 직접 적습니다.`;
    return { title: `${name}${colour ? ` · ${colour}` : ''} | 하루를 모으는 다이어리`, description: `${body} 페이지 사이를 오가는 링크가 있는 PDF이며 한국어판과 영어판이 있습니다.${everyColour ? ' 한 번 구매로 다섯 색을 모두 씁니다.' : ''}${colour ? ` 이 페이지의 색상은 ${colour}입니다.` : ''}` };
  }
  if (locale === 'en') {
    const name = dated ? (one ? `${from} Digital Journal (Dated PDF)` : `${years}-Year Digital Journal ${from}–${to} (Dated PDF)`)
      : months === 6 ? 'Undated 6-Month Digital Journal (PDF)' : `Undated ${years}-Year Digital Journal (PDF)`;
    const body = dated && one ? `A daily digital diary for ${from}: one dated page a day from January 1 to December 31, with room for a photo and a few lines.`
      : dated ? `See the same day of ${enNumbers[years]} years on one page, ${from} to ${to}. Each year has room for a photo and a few lines.`
      : years <= 1 ? `Start in any month: ${years === 1 ? 'a year' : 'six months'} of undated daily pages with room for a photo and a few lines.`
      : `Start in any month and write the same day of ${enNumbers[years]} years on one page. You fill in the dates and years yourself.`;
    return { title: `${name}${colour ? `, ${colour}` : ''} | Gathered Days Diary`, description: `${body} A hyperlinked PDF in an English or a Korean edition${everyColour ? ', all five colours in one purchase' : ''}.${colour ? ` This page shows ${colour}.` : ''}` };
  }
  const name = dated ? (one ? `${from}年 デジタル手帳・日記PDF（日付入り）` : `${years}年日記 デジタル版PDF ${from}〜${to}年（日付入り）`)
    : months === 6 ? '6か月 デジタル日記PDF（日付なし）' : `${years}年日記 デジタル版PDF（日付なし）`;
  const body = dated && one ? `${from}年1月1日から12月31日まで、日付と曜日が入った1日1ページのデジタルダイアリーです。写真1枚と数行の記録を残せます。`
    : dated ? `${from}年から${to}年まで、${years}年分の同じ日を1ページに書きためるデジタル日記です。年ごとに写真1枚と記録の欄があります。`
    : years <= 1 ? `好きな月から始められる、日付なしの${years === 1 ? '1年' : '6か月'}分のデジタル日記です。1日1ページに写真1枚と数行の記録を残せます。`
    : `好きな月から始めて、同じ日の記録を${years}年分、1ページに書きためるデジタル日記です。年と日付は自分で書き込みます。`;
  return { title: `${name}${colour ? `・${colour}` : ''}｜日々をあつめるダイアリー`, description: `${body}ページ間のリンク付きPDFで、${japanese ? '日本語版、英語版、韓国語版があります。' : '中身は韓国語版と英語版です（日本語版はありません）。'}${everyColour ? '1回のご購入で全5色が使えます。' : ''}${colour ? `このページのカラーは${colour}です。` : ''}` };
}

/** 365일 일본어 바른 글씨 습관, on the Korean page. */
export const bimojiSearch = (issue: Issue): SearchCopy => ({
  title: `일본어 글씨 교정 교재 PDF ${issue.month}월호 | 365일 일본어 바른 글씨 습관`,
  description: `하루 3쪽씩 단어, 일상 표현, 응용 문장을 따라 쓰는 일본어 손글씨 교본 ${issue.month}월호입니다. 해설은 한국어, A4 PDF ${issue.pages}쪽, ${issue.days}일 과정입니다. 이달의 주제는 ‘${issue.theme}’입니다.`,
});

/** A Korean handwriting issue, on the page in the language that explains it; null on the other pages. */
export function koreanIssueSearch(locale: Locale, entry: KoreanSeriesEntry): SearchCopy | null {
  const { issue } = entry;
  if (!issue) return null;
  if (locale === 'en' && entry.edition === 'korean-handwriting-en') return { title: `Korean Handwriting Workbook PDF: ${enMonths[issue.month - 1]} | 365 Days of Beautiful Korean Handwriting`,
    description: `Practise writing Korean by hand every day in ${enMonths[issue.month - 1]}. ${entry.days} daily lessons with themed words, everyday phrases and one grammar point, explained in English. ${entry.pages}-page PDF.` };
  if (locale === 'ja' && entry.edition === 'korean-handwriting-ja') return { title: `書いて覚える韓国語 練習帳PDF ${issue.month}月号｜365日、韓国語の手書き練習`,
    description: `1日3ページ、単語5つと表現3つ、例文1つを手で書いて覚える韓国語の練習帳、${issue.month}月号です。解説は日本語。${entry.days}日分、全${entry.pages}ページのPDFです。` };
  return null;
}

/** ハングル美文字練習帳 はじめての30日間, on the Japanese page. A printed book by another author has nearly the same name, so what it is comes first. */
export const koreanJaFreeSearch = (pages: number, days: number): SearchCopy => ({
  title: `ハングル練習プリント 無料PDF｜はじめての${days}日間（全${pages}ページ）・coconenne`,
  description: `ハングルをはじめて書く方のための無料の練習帳PDFです。子音と母音、パッチムから、ファンレターや日記の韓国語まで、日本語の解説を読みながら${days}日間で書いて覚えます。全${pages}ページ。`,
});
