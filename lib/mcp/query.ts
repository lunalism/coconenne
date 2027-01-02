// A caller's words for a product, read into the few things that tell products apart. Pure module.
// It only recognises; it never guesses: words it does not know leave the search without a filter, and no filter means no result.
import type { Language } from '../i18n/editions.ts';
import type { Kind } from './products.ts';

export type Wanted = { kind?: Kind; practiceLanguage?: Language; fileLanguage?: Language; durationMonths?: number; dated?: boolean; volume?: string; free?: boolean };
const numbers: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, one: 1, two: 2, three: 3, four: 4, five: 5, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5,
  ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, um: 1, dois: 2, três: 3, quatro: 4 };
const word = Object.keys(numbers).join('|');
const years = new RegExp(`(\\d{1,2}|${word})[\\s-]*(?:개년|년짜리|년|年|years?|yr|ans?\\b|años?|anos?|jahre?s?|ปี|năm)`, 'u');
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const kinds: readonly [Kind, RegExp][] = [
  ['diary', /다이어리|일기|diar(?:y|ies|io)|diário|journal|planner|ダイアリー|日記|手帳|日记|日記本|agenda|tagebuch|ไดอารี่|nhật ký/u],
  ['workbook', /교재|손글씨|워크북|workbook|handwriting|教材|練習帳|手書き|美文字|ワークブック|练习|習字|字帖|手写|cahier|écriture|cuaderno|escritura|caderno|caligrafia|arbeitsbuch|handschrift|übungsheft|แบบฝึก|คัดลายมือ|luyện viết|vở|활용표|活用表|conjugation/u],
];
const free = /무료|공짜|free(?!dom)|無料|免费|免費|gratuit|gratis|grátis|kostenlos|ฟรี|miễn phí|샘플|sample|サンプル|muestra|amostra|échantillon/u;
const languages: readonly [Language, string][] = [['ja', '일본어|일어|japanese|日本語|日语|日語|japonais|japonés|japonês|japanisch|ญี่ปุ่น|nhật'], ['ko', '한국어|한글|korean|hangu?l|韓国語|ハングル|韩语|韓語|韩文|coréen|coreano|koreanisch|เกาหลี|hàn'], ['en', '영어|영문|english|英語|英语|anglais|inglés|inglês|englisch|อังกฤษ|anh']];

export function readQuery(raw: string): Wanted {
  let text = raw.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
  const out: Wanted = {};
  // “explained in Japanese” and “Japanese edition” name the text in the file, not what is practised.
  for (const [code, names] of languages) {
    const explained = new RegExp(`(?:${names})\\s*(?:로 된 |로 |で(?:の)?)?(?:해설|설명|판|버전|쓰인|解説付き|解説|説明|書かれた|版)(?:의|の)?|(?:explained|written|instructions|explanations|edition)\\s+in\\s+(?:${names})|(?:${names})[\\s-]*(?:edition|version|explained|explanations?|instructions)`, 'u');
    if (explained.test(text)) { out.fileLanguage = code; text = text.replace(explained, ' '); break; }
  }
  for (const [kind, pattern] of kinds) if (pattern.test(text)) { out.kind = kind; break; }
  if (free.test(text)) { out.free = true; }
  if (out.kind !== 'diary') for (const [code, names] of languages) if (new RegExp(names, 'u').test(text)) { if (code !== 'en') out.practiceLanguage = code; break; }
  if (/만년형|undated|日付なし|日付のない|万年|無日期|无日期|sans date|sin fecha|sem data|undatiert/u.test(text)) out.dated = false;
  else if (/날짜형|날짜가 있|\bdated|日付入り|日付あり|日付つき|带日期|datiert/u.test(text)) out.dated = true;

  const half = /6\s*(?:개월|か月|ヶ月|カ月|个月|個月|months?|mois|meses|monate|เดือน|tháng)|반년|半年|half a year|six[\s-]months?/u.test(text), whole = /12\s*(?:개월|か月|ヶ月|カ月|个月|個月|months?|mois|meses|monate|เดือน|tháng)|twelve[\s-]months?/u.test(text);
  if (out.kind === 'workbook') {
    const issue = /(?:^|[^\d~〜-])(\d{1,2})\s*(?:월호|월|月号|月)(?!\s*[~〜-])/u.exec(text), named = months.findIndex((name) => new RegExp(`\\b${name}\\b`).test(text));
    if (whole || /전권|전체|1년|12\s*권|12\s*冊|12\s*volumes?|full[\s-]year|whole year|all twelve|全巻|全12|1年分/u.test(text)) out.volume = 'full';
    else if (half || /상반기|6\s*권|6\s*冊|1\s*[~〜–-]\s*6|january\s*(?:to|–|-)\s*june|half/u.test(text)) out.volume = 'half';
    else if (issue && Number(issue[1]) >= 1 && Number(issue[1]) <= 12) out.volume = issue[1].padStart(2, '0');
    else if (named >= 0) out.volume = String(named + 1).padStart(2, '0');
  } else {
    const found = years.exec(text);
    if (half) out.durationMonths = 6; else if (whole) out.durationMonths = 12;
    else if (found) out.durationMonths = (numbers[found[1]] ?? Number(found[1])) * 12;
    if (out.durationMonths && !out.kind && !out.practiceLanguage) out.kind = 'diary';
  }
  return out;
}
/** What a book is about, in the caller's words and in a title alike: a question about business is never answered with handwriting. */
const topics: readonly RegExp[] = [/손글씨|글씨|handwriting|手書き|美文字|手写|習字|字帖|écriture|escritura|caligrafia|handschrift|คัดลายมือ|luyện viết/u, /활용|conjugat|活用/u, /문법|grammar|grammaire|gramática|grammatik|文法|语法|語法/u, /회화|대화|conversation|conversación|conversação|dialog|speaking|会話|会话|會話/u, /비즈니스|직장|business|ビジネス|商务|商務|negocios|negócios|geschäft/u];
const level = (text: string) => text.normalize('NFKC').toLowerCase();
export const topicsOf = (text: string): number[] => topics.flatMap((pattern, n) => (pattern.test(level(text)) ? [n] : []));
/** “3권”, “vol. 3”, “第3巻”: one volume of a series. Months are read by readQuery. */
export function volumeNumber(raw: string): number | null {
  const found = /(?:vol(?:ume)?\.?\s*|第\s*|제\s*)(\d{1,2})|(\d{1,2})\s*(?:권|탄|편|巻|卷|冊目)/u.exec(level(raw)), n = Number(found?.[1] ?? found?.[2]);
  return found && n >= 1 ? n : null;
}
const runs = (text: string) => level(text).match(/[a-z]{4,}|[\p{Script=Hangul}]{2,}|[\p{Script=Han}]{2,}|[\p{Script=Katakana}ー]{2,}/gu) ?? [];
const plainWords = new Set(['with', 'your', 'from', 'book', 'books', 'volume', 'korean', 'japanese', 'english', 'explained', 'free', 'learn', 'study', 'language', 'much', 'does', 'cost', 'price', 'have', '얼마', '가격', '무료', '있어요', '주세요', '価格', '無料', '値段', '教材', '英語']);
/** Whether the caller used a word that only this title has; `common`: titles whose words name nothing in particular. */
export function namesIt(raw: string, title: string, common: readonly string[]): boolean {
  const said = level(raw), usual = level(common.join(' '));
  return runs(title).some((word) => !plainWords.has(word) && !usual.includes(word) && said.includes(word));
}
export const nothingWanted = (wanted: Wanted) => Object.values(wanted).every((value) => value === undefined);
