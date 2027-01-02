// Words that must not reach visitors: what a draft leaves behind, and what a rehearsal leaves behind. Pure module with relative imports
// for node --test. A problem stops publication; a warning is told and left to the operator, because an ordinary sentence may say the
// same word. The database checks unsettled and malformed text again and has the last word.
import { looksMade, sellerFields, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import { identityKeys, inline, isPolicyToken, policyTexts, unsettled } from '../policies/content.ts';
import type { PolicyLocale, PolicyText } from '../policies/types.ts';

/** Words that belong to a draft. `unsettled` also stops publication in the database. */
export const unfinished = /TODO|TBD|FIXME|lorem ipsum|\bXX+\b|○○|OOO|내용을 적어 주세요|소개를 적어 주세요|핵심 내용을 적어 주세요|書いてください|Write the text here|Add the key point|Describe this policy/i;
/** Whole phrases of a rehearsal. “시험” or “test” alone is an ordinary word. */
const rehearsal = /TEST ONLY|되돌리기 연습|시험 공개|시험 되돌림|예약 시험|합성 예시|\brehearsal\b/i;
const memo = /(관리자|운영자|내부|작업)\s?(전용\s?)?메모|\[(메모|내부)\]|\binternal (note|memo)\b|社内メモ/i;
const testHost = /\b(localhost|127\.0\.0\.1)\b|[a-z0-9-]+\.(vercel|netlify)\.app\b|\bexample\.(com|net|org)\b|[a-z0-9-]+\.(test|invalid)\b/i;
const broken = /\{\{|\}\}|\$\{|<%|%>/;
const short = (line: string) => line.slice(0, 60);

export type Words = { problems: string[]; warnings: string[] };
/** Unfinished words and leftovers of a test in one text. `known`: the inserts this kind of document has; an app's documents have their own. */
export function textWords(text: PolicyText, known: (token: string) => boolean = isPolicyToken): Words {
  const problems: string[] = [], warnings: string[] = [];
  for (const line of policyTexts(text)) {
    if (unsettled.test(line)) problems.push(`확정하지 않은 내용: ${short(line)}`);
    else if (unfinished.test(line)) problems.push(`임시 문구: ${short(line)}`);
    if (broken.test(line.replace(/\{\{([a-z_.]+)\}\}/g, (whole, name: string) => (known(name) ? '' : whole)))) problems.push(`채워지지 않은 자리: ${short(line)}`);
    const links = inline(line).flatMap((part) => (part.type === 'link' ? [part.href] : []));
    const bad = links.find((href) => testHost.test(href));
    if (bad) problems.push(`시험용 주소로 가는 링크: ${short(bad)}`);
    else if (testHost.test(line)) warnings.push(`시험용 주소처럼 보이는 글: ${short(line)}`);
    if (rehearsal.test(line)) warnings.push(`시험 때 쓰던 문구: ${short(line)}`);
    if (memo.test(line)) warnings.push(`내부 메모처럼 보이는 글: ${short(line)}`);
  }
  return { problems, warnings };
}
/** The line visitors read in the history. On the real site a rehearsal's words stop it; on a test site they are only told. */
export function noteWords(note: string | null, locale: PolicyLocale, live: boolean): Words {
  const problems: string[] = [], warnings: string[] = [];
  if (!note) return { problems, warnings };
  if (rehearsal.test(note)) (live ? problems : warnings).push(`‘바뀐 내용’에 시험 때 쓰던 문구가 있습니다: ${short(note)}`);
  if (memo.test(note) || unfinished.test(note)) warnings.push(`‘바뀐 내용’은 방문자가 읽습니다. 내부 메모인지 확인해 주세요: ${short(note)}`);
  if (locale !== 'ko' && /[가-힣]/.test(note)) warnings.push('‘바뀐 내용’에 한국어가 들어 있습니다. 이 언어의 변경 이력에 그대로 나옵니다.');
  return { problems, warnings };
}
/** Saved details printed by the policies that were made for a test. */
export const madeDetails = (values: SellerValues | null): string[] => (values ? ([...identityKeys, 'support_email', 'support_phone', 'privacy_email', 'privacy_phone'] as SellerKey[])
  .filter((key) => looksMade(key, values[key])).map((key) => sellerFields[key].label.replace(' (선택)', '')) : []);

/** One reason per language as the one line the database keeps for all twelve, so that no history is in Korean only. Null: one is missing or too long. */
export function restoreNote(parts: readonly string[]): string | null {
  const lines = parts.map((part) => part.trim().replace(/\s+/g, ' '));
  return lines.length === 3 && lines.every((line) => line && [...line].length <= 95) ? [...new Set(lines)].join(' / ') : null;
}
