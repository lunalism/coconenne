// Names of goods registered in Studio (migration 37). The database holds the same rules (private.goods_parent, private.diary_edition). Pure module.
import type { Locale } from '../i18n/config.ts';

/** <product>--<language of the PDF>. */
export const pdfKey = (parent: string, language: string) => `${parent}--${language}`;
export function pdfRef(key: string): { parent: string; language: string } | null {
  const found = /^([a-z0-9]+(?:-[a-z0-9]+)*)--([a-z]{2})$/.exec(key);
  return found ? { parent: found[1], language: found[2] } : null;
}
/** The 11 diaries (length and format) whose colours are product rows: `5year-dated-2027-2031`. An edition is added to one of these, never to each colour. */
export const isDiaryEdition = (key: string) => /^(6month-undated|[1-5]year-(undated|dated-20[2-9]\d(-20[2-9]\d)?))$/.test(key);
/** An address a new product may take: /products/<key>. Those of the built-in products stay theirs. */
export const itemKeyOk = (key: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(key) && key.length <= 60 && !/^(diary|bimoji|korean-handwriting|free)-/.test(key) && !isDiaryEdition(key);

/** The language a file is in, in the words of the page. */
export function languageName(code: string, locale: Locale): string {
  try { return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code; } catch { return code; }
}

/** Shelf sections the site knows from the start; Studio adds more and may rename these (kind category). */
export const builtInCategories: Readonly<Record<string, { shelf: 'books' | 'diaries'; sort: number; title: Record<Locale, string> }>> = {
  handwriting: { shelf: 'books', sort: 10, title: { ko: '손글씨 기초 교재', en: 'Handwriting basics', ja: '手書きの基本' } },
  monthly: { shelf: 'books', sort: 20, title: { ko: '월간 손글씨 교재', en: 'Monthly handwriting workbooks', ja: '月刊の手書き練習帳' } },
  conversation: { shelf: 'books', sort: 30, title: { ko: '회화와 문법 교재', en: 'Conversation and grammar', ja: '会話と文法の教材' } },
  other: { shelf: 'books', sort: 90, title: { ko: '그 밖의 교재', en: 'More books', ja: 'そのほかの教材' } },
  planner: { shelf: 'diaries', sort: 50, title: { ko: '플래너와 기록', en: 'Planners and journals', ja: 'プランナーと記録' } },
};
