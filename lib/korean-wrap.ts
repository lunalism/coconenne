// Korean line wrapping on diary pages (DEC-078). With `word-break: keep-all` lines break only at spaces; this marks the
// few spaces that sit inside one unit of meaning, so a line never ends between them:
//   - colour names (“더스티 블루”, “로즈 베이지”, “아쿠아 2027”);
//   - dates (“2027년 1월 1일 금요일”, “2월 29일”), page labels (“383쪽 중 5쪽”) and a number with its counter
//     (“열두 달”, “한 장”, “다섯 해”, “네 칸”);
//   - a verb in its -아/-어 form followed by an auxiliary verb (“써 내려가면”, “남겨 보세요”, “비워 두어도”),
//     “-고 있다” (“기다리고 있어요”) and “수 있다/없다” (“수 있어요”).
// The text itself is never changed (no non-breaking spaces are inserted): segments are returned for rendering as
// nowrap spans. Each decision is about one pair of neighbouring words; a glued run is at most three words.

export type KoSegment = { text: string; glue: boolean };

const colourPairs: [string, string][] = [['더스티', '블루'], ['로즈', '베이지'], ['아쿠아', '2027']];
const auxiliaries = ['보', '봐', '볼', '봤', '두어', '둔', '둘', '둬', '두고', '주', '줄', '준', '줘', '있', '내려', '놓', '버리', '쓰', '써'];

/** -아/-어 connective form: last syllable without a final consonant, vowel ㅏ ㅐ ㅓ ㅕ ㅘ ㅝ (써, 남겨, 이어, 비워). */
function connective(word: string) {
  if (/(에서|며)$/.test(word)) return false; // particle “에서”, ending “-며”: not a connective form
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return false;
  return code % 28 === 0 && [0, 1, 4, 6, 9, 14].includes(Math.floor(code / 28) % 21);
}

/** Whether the space between two neighbouring words must not become a line break. */
export function keepTogether(a: string, b: string) {
  if (colourPairs.some(([x, y]) => a.endsWith(x) && b.startsWith(y))) return true;
  if (/\d{4}년$/.test(a) && /^\d{1,2}월/.test(b)) return true;
  if (/\d{1,2}월$/.test(a) && /^\d{1,2}일/.test(b)) return true;
  if (/\d{1,2}일$/.test(a) && /^[월화수목금토일]요일/.test(b)) return true;
  if (/\d+쪽$/.test(a) && b === '중') return true;
  if (a === '중' && /^\d+쪽/.test(b)) return true;
  if (a === '수' && /^(있|없)/.test(b)) return true;
  if (/^(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열두|몇)$/.test(a) && /^(달|해|장|칸|번|줄|권|쪽)/.test(b)) return true;
  if (a.endsWith('고') && /^[가-힣]/.test(a) && b.startsWith('있')) return true;
  return /^[가-힣]+$/.test(a) && connective(a) && auxiliaries.some((x) => b.startsWith(x));
}

export function koSegments(text: string): KoSegment[] {
  const words = text.split(' ');
  const glued: KoSegment[] = [];
  for (let i = 0; i < words.length; i++) {
    let j = i;
    while (j + 1 < words.length && j - i < 2 && keepTogether(words[j], words[j + 1])) j += 1;
    if (j > i) glued.push({ text: words.slice(i, j + 1).join(' '), glue: true });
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
