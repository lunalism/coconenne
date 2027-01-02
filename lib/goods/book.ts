// What a learning book says about itself: its file name, its cover and the headings of its pages (Studio → 상품 등록, and scripts/product-info.mjs
// on the owner's computer). Rules alone, no service is asked. Everything is a suggestion with its ground; what is not certain stays open. Pure module.
import { volumeOf } from './import.ts';

export type Code = 'ko' | 'en' | 'ja';
export const languageNames: Record<Code, string> = { ko: '한국어', en: '영어', ja: '일본어' };
const nfc = (text: string) => text.normalize('NFC'), stem = (name: string) => nfc(name).replace(/\.pdf$/i, '');
/** camelCase and figures beside letters are words of their own. */
const apart = (name: string) => stem(name).replace(/([a-z])([A-Z])/g, '$1_$2').replace(/([A-Z]{2})([A-Z][a-z])/g, '$1_$2');

// ---- Languages. The language that is learnt and the one it is explained in are two things: “Korean” in a name says only the first.
const spoken: [Code, RegExp, RegExp][] = [['ko', /^(korean|한국어|韓国語)$/i, /^(ko|kr|kor)$/i], ['ja', /^(japanese|일본어|日本語)$/i, /^(ja|jp|jpn)$/i], ['en', /^(english|영어|英語)$/i, /^(en|eng)$/i]];
export type NameLanguages = { learning: Code | null; explanation: Code | null };
export function languagesOf(name: string): NameLanguages {
  const text = apart(name), hits: { code: Code; full: boolean; edition: boolean }[] = [];
  const find = /(?<![A-Za-z])(korean|kor|kr|ko|japanese|jpn|jp|ja|english|eng|en)(?![A-Za-z])([\s_-]*(?:edition|explained|explanation|version)(?![A-Za-z]))?|(한국어(?!\s*화자)|일본어(?!\s*화자)|영어|韓国語(?!話者)|日本語(?!話者)|英語)(\s*[_-]?\s*(?:로\s*)?(?:해설|설명|판(?!매)|版|解説|で解説))?|(한국인|일본인|韓国人|日本人|한국어\s*화자|일본어\s*화자|韓国語話者|日本語話者)(?:을|를|のため|を)/giu;
  for (const [, latin, latinEdition, own, ownEdition, people] of text.matchAll(find)) {
    if (people) { hits.push({ code: /^(한국|韓国)/.test(people) ? 'ko' : 'ja', full: true, edition: true }); continue; }
    const word = latin ?? own, [code, full] = spoken.find(([, whole, short]) => whole.test(word) || short.test(word))!;
    hits.push({ code, full: full.test(word), edition: !!(latinEdition || ownEdition) });
  }
  const one = (list: typeof hits) => { const all = [...new Set(list.map((hit) => hit.code))]; return all.length === 1 ? all[0] : null; };
  const editions = hits.filter((hit) => hit.edition), rest = hits.filter((hit) => !hit.edition), at = rest.findIndex((hit) => hit.full), subject = at < 0 ? null : rest[at].code;
  const others = at < 0 ? rest : rest.filter((_, n) => n !== at);
  return { learning: subject, explanation: editions.length ? one(editions) : one(others) };
}

// ---- Addresses and names without the words of the workshop.
const workshop = /^(final|completed?|expanded|revised|revision|draft|print|printing|preview|fixed|new|copy|full|audit|reaudit|optimi[sz]ed|r\d{1,2}|v\d{1,2}|ver\d{0,2}|\d{1,4}p|(19|20)\d{6}|\d{6}|최종|최종본|수정|수정본|개정중|인쇄|인쇄용|제작|제작용|완성|완성본|미리보기|最終|修正版|印刷用|制作用|完成)$/i;
const volumeWord = /(?:vol(?:ume)?[._\s-]*0*\d{1,3}(?!\d)|第?\s*0*\d{1,3}\s*(?:권|탄|巻))/i;
/** The words of a name: the shop's own name, the volume and, at the end or after the volume, what the workshop wrote for itself are left out.
 *  Years, colours and names stay, also a “Complete” that begins a title. */
export function nameWords(name: string): string[] {
  const text = apart(name).replace(/(?<![A-Za-z0-9])v\d+(?:\.\d+)+/gi, ' '), cut = volumeWord.exec(text), split = (part: string) => part.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const before = split(cut ? text.slice(0, cut.index) : text), after = cut ? split(text.slice(cut.index + cut[0].length)) : [];
  if (!cut) while (before.length > 1 && workshop.test(before.at(-1)!)) before.pop(); else while (before.length > 1 && /^(r\d+|v\d+|final|최종)$/i.test(before.at(-1)!)) before.pop();
  return [...before, ...after.filter((word) => !workshop.test(word))].filter((word) => !/^coconenne$/i.test(word));
}
const inLatin: [RegExp, string][] = [[/비즈니스|ビジネス/g, ' business '], [/한국어|韓国語/g, ' korean '], [/일본어|日本語/g, ' japanese '], [/영어|英語/g, ' english '], [/손글씨|手書き/g, ' handwriting '], [/회화|会話/g, ' conversation '], [/문법|文法/g, ' grammar '], [/단어|単語/g, ' words ']];
const short: Record<string, string> = { kr: 'ko', kor: 'ko', jp: 'ja', jpn: 'ja', eng: 'en' };
/** kitchen-korean-ja-01. Empty when nothing of the name can stand in an address. */
export function addressOf(name: string, volume: number | null): string {
  let words = nameWords(name).join(' '); for (const [from, to] of inLatin) words = words.replace(from, to);
  const parts = words.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((word) => short[word] ?? word), tail = volume && volumeWord.test(apart(name)) ? `-${String(volume).padStart(2, '0')}` : '', plain = parts.join('-').slice(0, 56 - tail.length).replace(/-+$/, '');
  return plain ? plain + tail : '';
}
/** Another address when this one belongs to something else already. */
export function freeAddress(key: string, taken: (key: string) => boolean): string { for (let n = 2; n < 100; n += 1) if (!taken(`${key}-${n}`)) return `${key}-${n}`; return ''; }

// ---- Lines of a page, from the pieces PDF.js gives.
/** `top`: where the line stands, 0 at the upper edge and 1 at the lower one. */
export type Row = { text: string; size: number; top: number };
type Piece = { str?: string; transform?: readonly number[] };
export function rowsOf(pieces: readonly Piece[], height: number): Row[] {
  const all = pieces.flatMap(({ str, transform: t }) => (str?.trim() && t ? [{ text: str.trim(), x: t[4], y: height - t[5], size: Math.hypot(t[2], t[3]) }] : [])).sort((a, b) => a.y - b.y || a.x - b.x), lines: (typeof all)[] = [];
  for (const one of all) { const last = lines.at(-1); if (last && Math.abs(last[0].y - one.y) < 1.2) last.push(one); else lines.push([one]); }
  return lines.map((line) => ({ text: nfc(line.sort((a, b) => a.x - b.x).map((one) => one.text).join(' ')), size: Math.max(...line.map((one) => one.size)), top: height ? line[0].y / height : 0 }));
}
const lettersOf = (rows: readonly Row[]) => rows.reduce((sum, row) => sum + row.text.replace(/[^\p{L}\p{N}]/gu, '').length, 0);
const bare = (text: string) => text.replace(/[\d０-９–—\-~〜#.:：·•|/()（）［］\[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
/** The words that name a page: its first lines, and the large ones near the top. */
function headings(rows: readonly Row[]): Row[] {
  const largest = Math.max(0, ...rows.filter((row) => row.top < 0.4).map((row) => row.size)), sizes = rows.map((row) => row.size).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] ?? 0;
  return rows.filter((row, n) => (n < 3 && row.top < 0.16) || (row.top < 0.4 && largest > usual * 1.3 && row.size >= largest * 0.85));
}

// ---- What kind of page it is.
export type Kind = 'cover' | 'expression' | 'dialogue' | 'comparison' | 'writing' | 'handwriting' | 'correction' | 'test' | 'contents' | 'guide' | 'index' | 'notice' | 'blank' | 'other';
export const kindNames: Record<Kind, string> = { cover: '표지', expression: '핵심 표현', dialogue: '실전 회화', comparison: '비교 연습', writing: '작문', handwriting: '필기 연습', correction: '오류 교정', test: '문제', contents: '목차', guide: '사용법', index: '색인', notice: '판권·참고 자료', blank: '빈 쪽', other: '종류를 알 수 없는 쪽' };
const aside: [Kind, RegExp][] = [['contents', /^(目次|もくじ|목차|차례|contents|table of contents)|(목차|目次)$/i], ['guide', /使い方|使用方法|사용\s*방법|사용법|활용법|이 책의|^(学習)?ガイド|how to use|^(user )?guide$|発音.*(見方|の注意)|^attachment basics/i],
  ['index', /索引|색인|찾아보기|\bindex$/i], ['notice', /奥付|参照資料|参考文献|판권|저작권|참고\s*(자료|문헌)|著作権|copyright|licen[cs]e|^references/i]];
const learning: [Kind, RegExp][] = [['expression', /^(핵심\s*|회화\s*)?(필수\s*)?표현(?!\s*(비교|목록))|^(必須|核心)?表現|^(key )?(expression|pattern)s?\b|^文型(?!比較)|^[いな]?\s*(동사|형용사|명사|動詞|形容詞|名詞)(?!\s*[개個])|^(verb|adjective|noun|adverb)s?\b/i], ['dialogue', /^(상황|실전|모범)?\s*회화|^(模範|実践)?会話|^(model )?(dialogue|conversation|role-?\s?play)s?\b/i],
  ['comparison', /^(문형|표현)?\s*비교|^比較|^comparisons?\b/i], ['correction', /^(오류|오용)\s*(교정|정정)|^誤用|^error correction/i], ['writing', /^(응용\s*)?작문|^(応用)?作文|^(sentence )?writing\b/i], ['handwriting', /^(반복\s*)?필기|^따라\s*쓰기|^손글씨|^(反復)?筆記|^書き取り|^なぞり|^(hand)writing|^copying/i], ['test', /^(종합|최종)?\s*(테스트|시험|문제)|^(最終|総合)?テスト|^(final )?(test|quiz|exercises?)\b/i]];
export function kindOf(rows: readonly Row[], page: number): Kind {
  if (page === 1) return 'cover';
  if (lettersOf(rows) < 12) return 'blank';
  const heads = headings(rows).map((row) => bare(row.text));
  for (const list of [aside, learning]) for (const head of heads) if (head.length <= 48) for (const [kind, test] of list) if (test.test(head)) return kind;
  return 'other';
}

// ---- Answers. Only a page that is headed so, repeats the word or lists solutions is called one; a page that merely speaks of them is told apart.
export type Answers = 'answers' | 'mention' | 'none' | 'unsure' | 'unread';
export const answerNames: Record<Answers, string> = { answers: '정답 쪽으로 보임', mention: '정답을 언급하는 안내', none: '', unsure: '정답이 있는지 확인 필요', unread: '글자가 없어 판정 불가' };
const term = /解答例?|模範(?:解答|回答)|回答例|正解|答え合わせ|정답(?!게|다[.\s]|다$)|해답|모범\s*답안|답안|answer\s*keys?|\banswers\b/giu, points = /巻末|後ろ|最後のページ|別冊|권말|뒤쪽|뒤에|책\s*끝|맨\s*뒤|at the (back|end)|are (at|in|on|examples)|see (page|p\.)/i;
const named = /^(模範)?(解答|正解)(例|・解説|と解説|・解答例|集)?$|(解答例?|模範解答|回答例|正解|解答・解説|答え合わせ)$|^(解答|模範解答|答え合わせ)(?![はをがのにも])|(정답|해답|답안)(\s*(예시|예|및\s*해설|과\s*해설|해설|모음))?$|^(정답|해답|모범\s*답안)(?![은는이가을를의에로도게])|\banswers?( keys?)?$|^((extra|model|sample|final test|test|practice) )?(answer keys?|answers)(?! (are|is|will|may|can)\b)|^solutions$/iu;
export function answersOn(rows: readonly Row[], page = 0): Answers {
  if (lettersOf(rows) < 12) return 'unread';
  const text = rows.map((row) => row.text).join('\n'), count = (text.match(term) ?? []).length, heads = new Set(headings(rows)), kind = page === 1 ? 'cover' : kindOf(rows, page || 2);
  const headed = rows.some((row) => { const line = bare(row.text); return line.length <= 80 && !points.test(row.text) && !/[。!?！？]$|다\.$/.test(row.text.trim()) && named.test(line) && (heads.has(row) || (named.exec(line)![0].length >= line.length - 1)); });
  // 1. ② 2. ③ 3. ①: solutions in a row, without any word for them.
  const solved = (text.match(/(?:^|\s)\d{1,3}\s*[.)）:：]?\s*[①②③④⑤○×◯✕](?=\s|$)/gu) ?? []).length;
  if (kind === 'contents' || kind === 'index') return count ? 'mention' : 'none';
  if (solved >= 5 || headed && !((kind === 'guide' || kind === 'notice') && !rows.slice(0, 2).some((row) => named.test(bare(row.text))))) return 'answers';
  if (!count) return /^\s*solutions\b/im.test(text) && kind === 'other' ? 'unsure' : 'none';
  if (kind === 'guide' || kind === 'notice' || kind === 'cover') return 'mention';
  if (count >= 3) return 'answers';
  const open = rows.filter((row) => new RegExp(term.source, 'iu').test(row.text));
  return open.every((row) => points.test(row.text) || /[。!?！？.]\s*$/.test(row.text) && row.text.length > 24) ? 'mention' : 'unsure';
}

// ---- Pages worth showing: different ways of learning rather than five openings of the book.
export type Seen = { page: number; kind: Kind; answers: Answers; head: string; letters: number };
export function seenPage(rows: readonly Row[], page: number, before: Seen | null = null): Seen {
  const kind = kindOf(rows, page), found = answersOn(rows, page), head = headings(rows).map((row) => row.text).join(' · ').slice(0, 120);
  // Answers that go on over the page have no heading again.
  return { page, kind, answers: found === 'none' && kind === 'other' && before?.answers === 'answers' ? 'unsure' : found, head, letters: lettersOf(rows) };
}
const shown: Kind[] = ['expression', 'dialogue', 'handwriting', 'comparison', 'writing'];
/** The last part of a book holds answers and what buyers pay for: nothing is offered from there. */
export const lastOffered = (total: number) => Math.max(2, Math.floor(total * 0.8));
export const seenEnough = (pages: readonly Seen[]) => shown.every((kind) => pages.some((page) => page.kind === kind && page.answers === 'none'));
export type Offer = { page: number; why: string };
export function recommend(pages: readonly Seen[], total: number, count = 3, order: readonly Kind[] = shown): Offer[] {
  const good = pages.filter((one) => one.page > 1 && one.page <= lastOffered(total) && one.answers === 'none' && one.letters >= 40), chosen: Seen[] = [], word = (one: Seen) => bare(one.head).split(' ')[0];
  for (const kind of order) { const first = good.find((one) => one.kind === kind); if (first && chosen.length < count) chosen.push(first); }
  for (const fresh of [true, false]) for (const one of good) { if (chosen.length >= count || !chosen.length) break; if (order.includes(one.kind) && !chosen.includes(one) && (!fresh || chosen.every((other) => word(other) !== word(one)))) chosen.push(one); }
  return chosen.sort((a, b) => a.page - b.page).map((one) => ({ page: one.page, why: kindNames[one.kind] }));
}

// ---- The cover.
export const scriptOf = (text: string): Code | null => (/[ぁ-んァ-ヶ]/.test(text) ? 'ja' : /[가-힣]/.test(text) ? 'ko' : /[一-龠]/.test(text) ? 'ja' : /[A-Za-z]{3}/.test(text) ? 'en' : null);
export type Cover = { titles: Partial<Record<Code, string>>; subtitle: { code: Code; text: string } | null; volume: number | null; learning: Code | null; explanation: Code | null; /** What the cover counts up: “표현 40 · 회화 12”. */ inside: string };
/** Names are taken only where the cover is that of a volume or the file's own title says the same: any other large print proves nothing. */
const readerOf = (rows: readonly Row[]): Code | null => { const all = [...new Set(rows.filter((row) => /(人|話者)のため|(인|화자)[을를] 위한|edition|[語]版|解説|해설/i.test(row.text)).map((row) => languagesOf(row.text).explanation).filter(Boolean))]; return all.length === 1 ? all[0] : null; };
export function readCover(rows: readonly Row[], meta: { title?: string | null; subject?: string | null } = {}): Cover {
  const title = nfc(meta.title ?? ''), subject = nfc(meta.subject ?? ''), volume = volumeOf(rows.map((row) => /(vol(?:ume)?[._\s]*\d+|\d+\s*권|第\s*\d+\s*巻)/i.exec(row.text)?.[0]).find(Boolean) ?? '');
  const own = rows.filter((row) => !/^\W*(coconenne|vol(ume)?\b)/i.test(row.text) && !/^[A-Z ]+\W+vol\W*\d+\W*$/i.test(row.text) && !/(のための|を?위한)\s*$/.test(row.text) && scriptOf(row.text)), largest = Math.max(0, ...own.map((row) => row.size)), out: Cover = { titles: {}, subtitle: null, volume, learning: null, explanation: readerOf(rows), inside: '' };
  const large = own.filter((row) => row.size >= largest * 0.6 && row.size >= 18), last = Math.max(0, ...large.map((row) => row.top));
  for (const row of large) { const code = scriptOf(row.text)!; if ((volume || title.includes(row.text)) && row.text.length <= 80 && !out.titles[code]) out.titles[code] = row.text; }
  if (!Object.keys(out.titles).length) return out;
  const taughtIn = [...new Set(Object.values(out.titles).map((text) => languagesOf(text).learning).filter(Boolean))]; if (taughtIn.length === 1) out.learning = taughtIn[0];
  const under = own.find((row) => !large.includes(row) && row.top > last && row.size >= largest * 0.4 && row.size >= 14) ?? own.find((row) => subject && row.text === subject);
  if (under && under.text.length <= 100) out.subtitle = { code: scriptOf(under.text)!, text: under.text };
  out.inside = own.find((row) => row.top > last && row !== under && /\d/.test(row.text) && /[·•/]/.test(row.text) && row.text.length <= 120)?.text ?? '';
  return out;
}
/** The language most headings are in. A book for learners holds two languages on every page; its headings are for the reader. */
export function readerLanguage(pages: readonly Seen[]): Code | null {
  const found = pages.filter((one) => one.page > 1 && one.kind !== 'other' && one.kind !== 'blank').map((one) => scriptOf(bare(one.head).split(' ')[0])).filter(Boolean) as Code[], most = (['ko', 'en', 'ja'] as const).map((code) => [code, found.filter((one) => one === code).length] as const).sort((a, b) => b[1] - a[1])[0];
  return found.length >= 4 && most[1] >= found.length * 0.75 ? most[0] : null;
}

const numbered: Record<Code, (title: string, volume: number, under: string) => string> = { ko: (title, n, under) => `${title} ${n}권${under ? `｜${under}` : ''}`, ja: (title, n, under) => `${title} Vol.${String(n).padStart(2, '0')}${under ? `｜${under}` : ''}`, en: (title, n, under) => `${title} Vol. ${String(n).padStart(2, '0')}${under ? `: ${under}` : ''}` };
/** Names for the shop, in the languages the cover is printed in and in no other. */
export function titlesFrom(cover: Cover, volume: number | null): Partial<Record<Code, string>> {
  const out: Partial<Record<Code, string>> = {};
  for (const code of ['ko', 'en', 'ja'] as const) { const title = cover.titles[code], under = cover.subtitle?.code === code ? cover.subtitle.text : ''; if (title) { const whole = volume ? numbered[code](title, volume, under) : under ? `${title}｜${under}` : title; out[code] = whole.length <= 120 ? whole : volume ? numbered[code](title, volume, '') : title; } }
  return out;
}
const taught: Record<Code, Record<Code, string>> = { ja: { ko: '韓国語', ja: '日本語', en: '英語' }, ko: { ko: '한국어', ja: '일본어', en: '영어' }, en: { ko: 'Korean', ja: 'Japanese', en: 'English' } };
/** One sentence or two out of what is printed on the cover and counted in the file. Without a subtitle there is nothing to say: empty. */
export function introduce(cover: Cover, facts: { learning: string | null; explanation: string | null; pages: number; paper: string }): string {
  const code = facts.explanation as Code, learnt = facts.learning as Code, under = cover.subtitle;
  if (!under || under.code !== code || !taught[code]?.[learnt]) return '';
  const inside = scriptOf(cover.inside) === code ? cover.inside.split(/\s*[·•/]\s*/).filter(Boolean) : [], size = `${facts.paper ? `${facts.paper}, ` : ''}${facts.pages}`;
  if (code === 'ja') return `「${under.text}」をテーマにした、日本語解説付きの${taught.ja[learnt]}教材（PDF・${facts.paper ? `${facts.paper}・` : ''}${facts.pages}ページ）です。${inside.length ? `${inside.join('、')}を収録しています。` : ''}`;
  if (code === 'ko') return `‘${under.text}’ 주제의 ${taught.ko[learnt]} 교재입니다. 한국어 해설, PDF ${size}쪽.${inside.length ? ` 구성: ${inside.join(', ')}.` : ''}`;
  return `${under.text}: a ${taught.en[learnt]} workbook explained in English (PDF, ${size} pages).${inside.length ? ` Inside: ${inside.join(', ')}.` : ''}`;
}

// ---- Several sources for one value: the first that speaks is taken, and one that says otherwise is named.
export type Source<T> = { value: T | null | undefined; from: string };
export function settleOn<T>(sources: readonly Source<T>[]): { value: T | null; from: string; others: { value: T; from: string }[] } {
  const given = sources.filter((one): one is { value: T; from: string } => one.value !== null && one.value !== undefined && one.value !== ''), first = given[0];
  return first ? { ...first, others: given.filter((one, n) => one.value !== first.value && given.findIndex((other) => other.value === one.value) === n) } : { value: null, from: '', others: [] };
}
