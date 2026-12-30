// Studio → 설정 → 정책 및 약관 → 한 번에 공개 (migration 29). What is checked before twelve texts are approved, in words for the
// operator. The database checks completeness, unchanged text, unfinished words and business details again and has the last word;
// links and clause pairs are checked only here. Pure module with relative imports for node --test.
import type { SellerKey } from '../commerce/seller.ts';
import type { PolicyRow } from './policies.ts';
import { compareClauses, contentProblems, inline, parseContent, policyTexts, unsettled, unwritten } from '../policies/content.ts';
import { policyLocales, policySlugs, type PolicyLocale, type PolicySlug, type PolicyText } from '../policies/types.ts';

export type Candidate = { slug: PolicySlug; locale: PolicyLocale; document: string | null; state: string | null; revision: number | null; /** Never published in this language yet. */ first?: boolean; change_note: string | null; sha256: string | null; content: unknown };
export type ReleaseDocument = { slug: PolicySlug; locale: PolicyLocale; document: string; sha256: string; title: string | null; state: string | null; version: number | null; changed: boolean };
export type Release = { id: string; stage: 'approved' | 'published' | 'withdrawn'; documents: ReleaseDocument[]; restored_from: string | null; effective_on: string | null; accepted_missing: SellerKey[]; approved_at: string; approved_name: string | null; closed_at: string | null };
export type ReleaseState = { approved: Release | null; candidates: Candidate[]; missing: { required: SellerKey[]; acceptable: SellerKey[] }; today: string; history: Release[] };

/** Public pages a policy may point to. The four policies themselves are checked against the twelve texts. */
export const linkable = ['/', '/about', '/books', '/diaries', '/free-workbook', '/apps', '/apps/mellow', '/projects'] as const;
/** Words that belong to a draft. `unsettled` also stops publication in the database. */
const unfinished = /TODO|TBD|FIXME|lorem ipsum|\bXX+\b|○○|OOO|내용을 적어 주세요|소개를 적어 주세요|핵심 내용을 적어 주세요|書いてください|Write the text here|Add the key point|Describe this policy/i;

export type ReleaseCheck = { slug: PolicySlug; locale: PolicyLocale; text: PolicyText | null; problems: string[] };
export function releaseChecks(candidates: readonly Candidate[]): ReleaseCheck[] {
  const found = new Map(candidates.map((row) => [`${row.slug}:${row.locale}`, { row, text: parseContent(row.content) }]));
  return policySlugs.flatMap((slug) => policyLocales.map((locale): ReleaseCheck => {
    const entry = found.get(`${slug}:${locale}`), text = entry?.text ?? null, problems: string[] = [];
    if (!entry?.row.document || !text) return { slug, locale, text: null, problems: ['공개할 초안이 없습니다.'] };
    if (entry.row.state === 'scheduled') problems.push('따로 공개가 예약되어 있습니다. 예약을 취소해 주세요.');
    if (!entry.row.change_note && !entry.row.first) problems.push('‘바뀐 내용’이 비어 있습니다.');
    problems.push(...contentProblems(text).map((item) => item.text));
    if (unwritten(text)) problems.push('빈 글의 안내 문장이 남아 있습니다.');
    const lines = policyTexts(text);
    for (const line of lines) {
      if (unsettled.test(line)) problems.push(`확정하지 않은 내용: ${line.slice(0, 60)}`);
      else if (unfinished.test(line)) problems.push(`임시 문구: ${line.slice(0, 60)}`);
      for (const part of inline(line)) if (part.type === 'link') {
        const [path, anchor] = part.href.split('#');
        if (!part.href.startsWith('/') && !part.href.startsWith('#')) continue;
        const slugOf = path ? policySlugs.find((item) => `/${item}` === path) : slug;
        if (!slugOf && !(linkable as readonly string[]).includes(path)) problems.push(`사이트에 없는 주소: ${part.href}`);
        const target = slugOf && found.get(`${slugOf}:${locale}`)?.text;
        if (slugOf && !target) problems.push(`연결한 정책이 없습니다: ${part.href}`);
        if (anchor && target && !target.clauses.some(({ id }) => id === anchor)) problems.push(`연결한 조항이 없습니다: ${part.href}`);
      }
    }
    const ko = found.get(`${slug}:ko`)?.text;
    if (locale !== 'ko' && ko) problems.push(...compareClauses(ko, text).filter(({ issue }) => issue).map(({ id }) => `한국어와 조항 구성이 다릅니다: ${id}`));
    return { slug, locale, text, problems: [...new Set(problems)] };
  }));
}
/** public.studio_legal(): 特定商取引法に基づく表記 in Studio. */
export type LegalState = { visible: boolean; footer: boolean; in_force: string | null; missing: { required: SellerKey[]; acceptable: SellerKey[] };
  open: { document: string; state: string; revision: number; sha256: string; content: unknown } | null; rows: PolicyRow[] };
/** The Japanese disclosure page as it would be published along with the twelve; null when no draft waits. Links are checked against the site's own pages. */
export type LegalCandidate = { document: string; sha256: string; text: PolicyText; problems: string[] };
export function legalCandidate(state: { open: Omit<NonNullable<LegalState['open']>, 'revision'> | null }): LegalCandidate | null {
  const text = state.open && state.open.state !== 'scheduled' ? parseContent(state.open.content) : null;
  if (!state.open || !text) return null;
  const problems = contentProblems(text).map((item) => item.text);
  if (unwritten(text)) problems.push('빈 글의 안내 문장이 남아 있습니다.');
  for (const line of policyTexts(text)) {
    if (unsettled.test(line)) problems.push(`확정하지 않은 내용: ${line.slice(0, 60)}`);
    else if (unfinished.test(line)) problems.push(`임시 문구: ${line.slice(0, 60)}`);
    for (const part of inline(line)) if (part.type === 'link' && part.href.startsWith('/') && !policySlugs.some((slug) => part.href === `/${slug}`) && !(linkable as readonly string[]).includes(part.href)) problems.push(`사이트에 없는 주소: ${part.href}`);
  }
  return { document: state.open.document, sha256: state.open.sha256, text, problems };
}
export const releaseReady = (checks: readonly ReleaseCheck[]) => checks.length === policySlugs.length * policyLocales.length && checks.every(({ problems }) => !problems.length);
