// Korean particle for “to/as” after a word: “로” after a vowel or ㄹ, otherwise “으로” (e.g. 공개로, 준비 중으로,
// 보관으로, 일본어로). Pure; words not ending in a Hangul syllable get “로”.
export function ro(word: string) {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}로`;
  const final = code % 28;
  return `${word}${final === 0 || final === 8 ? '로' : '으로'}`;
}
