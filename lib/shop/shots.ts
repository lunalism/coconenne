// The pictures of a product page as the gallery takes them. Pure module (types and the built-in workbooks' pages).
import { issues, type Issue } from '../catalog.ts';
import { bimojiCopy } from '../i18n/catalog/bimoji-copy.ts';
import { koreanMonthName, koreanSeriesText, type KoreanSeriesEntry } from '../i18n/catalog/korean-series.ts';
import type { Locale } from '../i18n/config.ts';
import { freePreviews, issuePreviews, type Preview } from '../previews.ts';
import { shopCopy } from './copy.ts';
import { pagesShown } from './pictures.ts';

export type Shot = { src: string; width: number; height: number; /** Given for pictures managed in Studio, which come in their own sizes. */ srcSet?: string; /** The same sizes as AVIF. */ avif?: string; unoptimized?: boolean; /** This site's own file of the same page, for when the storage does not send it. */ original?: string;
  /** “PDF page 3 of 95”. */ where: string; title: string; caption: string; alt: string; /** Which colour it shows, when not the chosen one. */ note?: string; /** Said only in the review copy. */ pending?: string };

/** Inside pages that are not in the public repository: which of them may be shown here (lib/shop/approved.ts). */
export type Extra = { ko: boolean; en: boolean; ja: boolean; pending: boolean };
export const extraPages = (): Extra => ({ ko: pagesShown('workbook-ko'), en: pagesShown('workbook-en'), ja: pagesShown('workbook-ja'), pending: process.env.PENDING_PREVIEWS === '1' });

const a4 = { width: 1241, height: 1754 } as const;
const coverShot = (locale: Locale, src: string, alt: string, total: number): Shot => ({ src, width: 900, height: 1273, where: shopCopy[locale].page(1, total), title: shopCopy[locale].cover, caption: alt, alt });
const shotOf = (locale: Locale, item: Preview): Shot => ({ src: item.src, width: item.width ?? a4.width, height: item.height ?? a4.height, where: shopCopy[locale].page(item.page, item.total), title: item.title, caption: item.caption, alt: item.alt, unoptimized: item.unoptimized });

const lastWords: Record<Locale, (days: number) => [string, string]> = {
  ko: (days) => [`${days}일차 3/3 · 마지막 쪽`, '첫날과 같은 구성으로 한 달을 마칩니다. 첫날에 쓴 글씨와 나란히 놓고 달라진 점을 볼 수 있습니다.'],
  en: (days) => [`Day ${days}, page 3 of 3 · The last page`, 'The month ends on the same layout it began with, so you can compare your handwriting with day 1.'],
  ja: (days) => [`${days}日目 3/3・最後のページ`, '1日目と同じ構成で1か月を終えます。1日目に書いた文字と並べて、変化を比べられます。'],
};
/** 365일 일본어 바른 글씨 습관: cover, guide, the three pages of day 1, and the last page where it may be shown. */
export function issueShots(locale: Locale, issue: Issue, have = extraPages()): Shot[] {
  const pages = (locale === 'ko' ? issuePreviews(issue) : bimojiCopy[locale].previews(issue)).map((item) => shotOf(locale, item)), short = locale === 'ko' ? issue.shortTitle : bimojiCopy[locale].issueShort(issue), [title, caption] = lastWords[locale](issue.days);
  return [coverShot(locale, issue.cover, locale === 'ko' ? issue.coverAlt : bimojiCopy[locale].coverAlt(issue), issue.pages), ...pages,
    ...(have.ko ? [{ ...a4, src: `/previews/workbook-ko/ko-${String(issue.month).padStart(2, '0')}-p${String(issue.pages).padStart(3, '0')}.jpg`, where: shopCopy[locale].page(issue.pages, issue.pages), title, caption, alt: `${short} · ${title}` }] : [])];
}
export const bimojiFreeShots = (locale: Locale, cover: { src: string; alt: string; pages: number }): Shot[] =>
  [coverShot(locale, cover.src, cover.alt, cover.pages), ...(locale === 'ko' ? freePreviews : bimojiCopy[locale].freePreviews).map((item) => shotOf(locale, item))];

type Words = readonly [page: number, title: string, caption: string];
const monthly: Record<Locale, (first: string, days: number) => readonly Words[]> = {
  en: (first) => [[2, 'How to use it, and the month’s topics', 'How the three daily pages work, a key to the romanization, and every topic of the month on one page.'],
    [3, 'Day 1, page 1 of 3 · Vocabulary', `Five words for “${first}”, each with its reading and meaning. Trace the pale letters, then fill the empty squares.`],
    [4, 'Day 1, page 2 of 3 · Everyday Korean', 'Three expressions for the same topic, each marked with its tone. Trace them, then write them yourself.'],
    [5, 'Day 1, page 3 of 3 · Grammar and free writing', 'One example sentence with its grammar point. Trace it, write it without the model, then answer in your own words.']],
  ja: (first) => [[2, '練習の進め方と今月のテーマ', '1日3ページの進め方、ローマ字の読み方、ひと月分のテーマを1ページにまとめています。'],
    [3, '1日目 1/3・単語の練習', `「${first}」の単語を5つ。読みと意味を確かめ、薄い字をなぞってから空いたマスに書きます。`],
    [4, '1日目 2/3・日常会話', '同じテーマの表現を3つ、意味と話し方を確かめながらなぞり、自分でも書きます。'],
    [5, '1日目 3/3・例文と文法', '例文1つと文法を確かめてなぞります。お手本を見ずに書いたあと、自分の言葉で書きます。']],
  ko: (first) => [[2, '학습 안내와 이달의 주제', '하루 3쪽을 쓰는 방법과 로마자 읽는 법, 한 달의 주제를 한 쪽에 정리했습니다.'],
    [3, '1일차 1/3 · 단어', `‘${first}’ 주제의 단어 5개를 읽기와 뜻으로 확인하고, 옅은 글자를 따라 쓴 뒤 빈칸에 씁니다.`],
    [4, '1일차 2/3 · 일상 표현', '같은 주제의 표현 3개를 말투와 함께 보고 따라 쓴 뒤 직접 씁니다.'],
    [5, '1일차 3/3 · 문법과 자유 쓰기', '예문 하나와 문법을 확인해 따라 쓰고, 견본 없이 쓴 뒤 나만의 문장을 적습니다.']],
};
const beginner: Record<Locale, readonly Words[]> = {
  en: [[2, 'Guide, plan and contents', 'How to practice, the 30-day plan and what is on every page.'], [5, 'Letters become syllables', 'How consonants and vowels join into one block, with models to trace.'], [7, 'Basic consonants 1', 'The first consonants: read the model, trace the gray letters, then write on your own.'],
    [28, 'Syllable practice 1', 'Consonants and vowels put together, written as whole syllables.'], [45, 'Everyday essentials', 'Short words and phrases you can use the same day.'], [77, 'Write to your favorite artist', 'Near the end of the course you write a short fan letter of your own.']],
  ja: [[2, 'ハングルで書いてみよう', '練習の進め方と30日間の計画、全体の内容を1ページにまとめています。'], [5, '子音と母音を組み合わせよう', '子音と母音がひとつの文字になるしくみを、お手本をなぞりながら確かめます。'], [7, '基本の子音 1', 'お手本を見て、薄い字をなぞってから、自分で書きます。'],
    [28, '音節を組み立てよう 1', '子音と母音を組み合わせて、ひとつの音節として書きます。'], [45, '毎日使う言葉', 'その日から使える短い言葉と表現を書きます。'], [77, '好きなアーティストに手紙を書こう', '練習の終わりには、自分の言葉で短い手紙を書きます。']],
  ko: [[2, '학습 안내와 목차', '연습 방법과 30일 계획, 전체 구성을 한 쪽에 정리했습니다.'], [5, '자음과 모음의 결합', '자음과 모음이 한 글자가 되는 방법을 견본을 따라 쓰며 익힙니다.'], [7, '기본 자음 1', '견본을 보고 옅은 글자를 따라 쓴 뒤 직접 씁니다.'],
    [28, '음절 연습 1', '자음과 모음을 합쳐 음절로 씁니다.'], [45, '매일 쓰는 말', '바로 쓸 수 있는 짧은 말과 표현을 씁니다.'], [77, '좋아하는 가수에게 쓰는 편지', '과정이 끝날 무렵 짧은 팬레터를 직접 씁니다.']],
};
/**
 * A Korean handwriting workbook. Pages of the edition explained in Japanese are shown only in the review copy (`pending`) until
 * its files are known to be the ones on sale; elsewhere that edition keeps the one page that was public before.
 */
export function koreanShots(locale: Locale, entry: KoreanSeriesEntry, have = extraPages()): Shot[] {
  const japanese = entry.edition === 'korean-handwriting-ja', lang = japanese ? 'ja' : 'en', full = have[lang] && (!japanese || have.pending), t = shopCopy[locale];
  const text = koreanSeriesText(locale, entry), month = entry.issue?.month, name = month ? koreanMonthName(locale, month) : text.title, code = month ? String(month).padStart(2, '0') : 'free';
  const cover = coverShot(locale, entry.cover, `${text.title} · ${t.cover}`, entry.pages), pending = japanese && full ? t.pending : undefined;
  if (!full) return [cover, { src: entry.preview, width: 900, height: 1273, where: t.sampleOf, title: t.sampleOf, caption: '', alt: `${name} · ${t.sampleOf}` }];
  const words: Words[] = month ? [...monthly[locale](entry.topics[0], entry.days), [entry.pages, ...lastWords[locale](entry.days)]] : [...beginner[locale]];
  return [{ ...cover, pending }, ...words.map(([page, title, caption]) => ({ ...a4, src: `/previews/workbook-${lang}/${lang}-${code}-p${String(page).padStart(3, '0')}.jpg`, where: t.page(page, entry.pages), title, caption, alt: `${name} · ${title}`, pending }))];
}
export const monthCount = issues.length;
