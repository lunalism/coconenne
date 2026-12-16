// Korean line wrapping on diary pages (DEC-078). With `word-break: keep-all` lines break only at spaces; this marks the
// few spaces that sit inside one unit of meaning, so a line never ends between them:
//   - colour names (“더스티 블루”, “로즈 베이지”, “아쿠아 2027”);
//   - dates (“2027년 1월 1일 금요일”, “2월 29일”), page labels (“383쪽 중 5쪽”) and a number with its counter
//     (“열두 달”, “한 장”, “다섯 해”, “네 칸”);
//   - a verb in its -아/-어 form followed by an auxiliary verb (“써 내려가면”, “남겨 보세요”, “비워 두어도”),
//     “-고 있다” (“기다리고 있어요”) and the whole “-ㄹ 수 있다/없다” construction (“볼 수 있습니다”, not only
//     “수 있습니다”, which left the verb alone at a line end: “크게 볼 / 수 있습니다.”);
//   - a short quoted field name (“‘오늘의 기록’”, “‘이달을 기억할 한마디’”), at most MAX_EMS wide;
//   - a short word joined by middle dots (“목차·이달·이전·다음”, “년·월·일”), which browsers may otherwise break after a “·”.
// The text itself is never changed (no non-breaking spaces are inserted): segments are returned for rendering as
// nowrap spans. A glued run is at most four words and MAX_EMS wide, so it always fits a 320 px column; a
// longer run is not glued and the line breaks naturally. Sentence-level layout (e.g. a short action sentence on its
// own line) belongs in the page composition, not in these rules.

export type KoSegment = { text: string; glue: boolean };

/** Longest glued run, as an estimated width in em: 15 em is 240 px at 16 px Pretendard, which still fits the narrowest
 *  column (320 px viewport, list indent included). */
export const MAX_EMS = 15;

/** Estimated width in em: Hangul (and other wide characters) 1, a space 0.3, digits, Latin and punctuation 0.6. */
export function ems(text: string) {
  let width = 0;
  for (const ch of text) width += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u3000-\u30ff\u4e00-\u9fff]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.6;
  return width;
}

const colourPairs: [string, string][] = [['더스티', '블루'], ['로즈', '베이지'], ['아쿠아', '2027']];
const auxiliaries = ['보', '봐', '볼', '봤', '두어', '둔', '둘', '둬', '두고', '둡', '주', '줄', '준', '줘', '있', '내려', '놓', '버리', '쓰', '써'];

/** -아/-어 connective form: last syllable without a final consonant, vowel ㅏ ㅐ ㅓ ㅕ ㅘ ㅝ (써, 남겨, 이어, 비워). */
function connective(word: string) {
  if (/(에서|며)$/.test(word)) return false; // particle “에서”, ending “-며”: not a connective form
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return false;
  return code % 28 === 0 && [0, 1, 4, 6, 9, 14].includes(Math.floor(code / 28) % 21);
}

/** Last syllable has the final consonant ㄹ (볼, 오갈, 다를, 쓸): the -ㄹ form before 수/것/때. */
function rieulForm(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 === 8;
}

/** Whether the space between two neighbouring words must not become a line break. */
export function keepTogether(a: string, b: string) {
  if (colourPairs.some(([x, y]) => a.endsWith(x) && b.startsWith(y))) return true;
  if (b === '·' && a !== '·') return true; // a spaced separator ends the line, never starts one (DEC-081)
  if (/^[가-힣]{1,3}$/.test(a) && /^\d+(가지|개|쪽|장|권)/.test(b)) return true; // “색상 5가지”, “단어 5개”, “하루 3쪽” (DEC-081)
  if (/\d{4}년$/.test(a) && /^\d{1,2}월/.test(b)) return true;
  if (/\d{1,2}월$/.test(a) && /^\d{1,2}일/.test(b)) return true;
  if (/\d{1,2}일$/.test(a) && /^[월화수목금토일]요일/.test(b)) return true;
  if (/\d+쪽$/.test(a) && b === '중') return true;
  if (a === '중' && /^\d+쪽/.test(b)) return true;
  if (a === '수' && /^(있|없)/.test(b)) return true;
  if (/[가-힣]$/.test(a) && rieulForm(a) && b === '수') return true; // also “재판매·재배포할 수”
  if (/^‘?(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열두|몇)$/.test(a) && /^(달|해|장|칸|번|줄|권|쪽)/.test(b)) return true;
  if (a.endsWith('고') && /^[가-힣]/.test(a) && b.startsWith('있')) return true;
  return /^[가-힣]+$/.test(a) && connective(a) && auxiliaries.some((x) => b.startsWith(x));
}

export function koSegments(text: string): KoSegment[] {
  // Words are split at spaces, and also after a range dash that leads into another year (“1월–2028년” → “1월–”,
  // “2028년”): the browser may break a line after “–”, so a run never glues across it. A range within one year
  // (“1월–12월”) stays one word. `joins[k]` is what follows word k (a space,
  // or nothing after a dash). Without this, “2027년 1월–2028년 12월 ·” was one 158 px nowrap run, wider than a
  // two-column diary card at 320 px (133 px), and /diaries overflowed the viewport by 6 px (VALIDATION, session 60).
  const words: string[] = [];
  const joins: string[] = [];
  for (const word of text.split(' ')) {
    const parts = word.split(/(?<=\S–)(?=\d{4}년)/);
    parts.forEach((part, index) => { words.push(part); joins.push(index < parts.length - 1 ? '' : ' '); });
  }
  const span = (from: number, to: number) => words.slice(from, to + 1).map((word, k) => (from + k < to ? word + joins[from + k] : word)).join('');
  // Tokens are words, except that a short quoted name (‘…’, with what is attached to its closing quote) is one token.
  const tokens: [number, number][] = [];
  for (let i = 0; i < words.length; i++) {
    const close = words[i].includes('‘') && !words[i].includes('’') ? words.findIndex((w, k) => k > i && w.includes('’')) : -1;
    if (close > i && ems(span(i, close)) <= MAX_EMS) { tokens.push([i, close]); i = close; }
    else tokens.push([i, i]);
  }
  const dotted = ([from, to]: [number, number]) => from === to && /\S·\S/.test(words[from]) && ems(words[from]) <= MAX_EMS;
  const glued: KoSegment[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let j = i;
    while (j + 1 < tokens.length && joins[tokens[j][1]] === ' ' && keepTogether(words[tokens[j][1]], words[tokens[j + 1][0]])
      && tokens[j + 1][1] - tokens[i][0] + 1 <= 4 && ems(span(tokens[i][0], tokens[j + 1][1])) <= MAX_EMS) j += 1;
    if (j > i || tokens[i][1] > tokens[i][0] || dotted(tokens[i])) glued.push({ text: span(tokens[i][0], tokens[j][1]), glue: true });
    i = j;
  }
  return merge(glued, text);
}

/** Rebuilds segments so that their concatenation is exactly the input text. */
function merge(segments: KoSegment[], text: string): KoSegment[] {
  const result: KoSegment[] = [];
  let at = 0;
  for (const seg of segments) {
    const index = text.indexOf(seg.text, at);
    if (index > at) result.push({ text: text.slice(at, index), glue: false });
    result.push(seg);
    at = index + seg.text.length;
  }
  if (at < text.length) result.push({ text: text.slice(at), glue: false });
  return result;
}
