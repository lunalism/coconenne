/**
 * English or Japanese text that quotes labels printed in Korean (diary pages): each run of Hangul is marked
 * lang="ko", so it gets the Korean typeface and pronunciation while the sentence keeps the page's language.
 */
export function MarkKorean({ text }: { text: string }) {
  const parts = text.split(/([가-힣ㄱ-ㆎ][가-힣ㄱ-ㆎ0-9_\s~·.,!?]*[가-힣ㄱ-ㆎ]|[가-힣ㄱ-ㆎ])/);
  return <>{parts.map((part, index) => (index % 2 === 1 ? <span key={index} lang="ko">{part}</span> : part))}</>;
}
