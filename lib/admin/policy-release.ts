// Studio → 설정 → 정책 및 약관 → 한 번에 공개 (migration 29). What is checked before twelve texts are approved, in words for the
// operator. The database checks completeness, unchanged text, unfinished words and business details again and has the last word;
// links and clause pairs are checked only here. Pure module with relative imports for node --test.
import type { SellerKey } from '../commerce/seller.ts';
import { reviewLabel, reviewNeeded, type PolicyRow, type PolicySlot } from './policies.ts';
import { noteWords, textWords } from './policy-words.ts';
import { compareClauses, contentProblems, inline, parseContent, policyTexts, unwritten } from '../policies/content.ts';
import { policyLocales, policySlugs, type PolicyLocale, type PolicySlug, type PolicyText } from '../policies/types.ts';

export type Candidate = { slug: PolicySlug; locale: PolicyLocale; document: string | null; state: string | null; revision: number | null; /** Never published in this language yet. */ first?: boolean; change_note: string | null; sha256: string | null; content: unknown };
export type ReleaseDocument = { slug: PolicySlug; locale: PolicyLocale; document: string; sha256: string; title: string | null; state: string | null; version: number | null; changed: boolean };
export type Release = { id: string; stage: 'approved' | 'published' | 'withdrawn'; documents: ReleaseDocument[]; restored_from: string | null; effective_on: string | null; accepted_missing: SellerKey[]; approved_at: string; approved_name: string | null; closed_at: string | null };
export type ReleaseState = { approved: Release | null; candidates: Candidate[]; missing: { required: SellerKey[]; acceptable: SellerKey[] }; today: string; history: Release[] };

/** Public pages a policy may point to. The four policies themselves are checked against the twelve texts. */
export const linkable = ['/', '/about', '/books', '/diaries', '/free-workbook', '/apps', '/apps/mellow', '/projects'] as const;
/** What one of the twelve is at now. Having no new draft is not a mistake; it still keeps the twelve from going public together. */
export type SlotState = 'live' | 'waiting' | 'missing' | 'scheduled' | 'writing' | 'blocked' | 'review' | 'ready';
export const slotStates: Record<SlotState, { label: string; tone: 'ok' | 'warn' | 'danger' | 'muted' | 'info' }> = {
  live: { label: '공개 중 · 변경사항 없음', tone: 'muted' }, waiting: { label: '시행 예정 · 새 초안 없음', tone: 'info' }, missing: { label: '공개할 글 없음', tone: 'danger' }, scheduled: { label: '따로 공개 예약됨', tone: 'info' },
  writing: { label: '초안 작성 중', tone: 'warn' }, blocked: { label: '공개 차단 오류', tone: 'danger' }, review: { label: '검토 필요', tone: 'warn' }, ready: { label: '공개 준비 완료', tone: 'ok' } };
export type ReleaseCheck = { slug: PolicySlug; locale: PolicyLocale; text: PolicyText | null; state: SlotState; /** These stop publication. */ problems: string[]; /** These are for the operator to read. */ warnings: string[]; /** The draft says what already applies. */ same: boolean };
export type CheckFacts = { /** The real site. */ live?: boolean; slots?: readonly PolicySlot[]; history?: readonly Release[] };
export function releaseChecks(candidates: readonly Candidate[], { live = false, slots, history = [] }: CheckFacts = {}): ReleaseCheck[] {
  const found = new Map(candidates.map((row) => [`${row.slug}:${row.locale}`, { row, text: parseContent(row.content) }]));
  const hashes = new Map(history.flatMap(({ documents }) => documents.map((item) => [item.document, item.sha256] as const)));
  return policySlugs.flatMap((slug) => policyLocales.map((locale): ReleaseCheck => {
    const entry = found.get(`${slug}:${locale}`), text = entry?.text ?? null, slot = slots?.find((item) => item.slug === slug && item.locale === locale);
    if (!entry?.row.document || !text) {
      const published = entry?.row.first === false && !entry.row.document;
      return { slug, locale, text: null, state: !published ? 'missing' : slot?.waiting ? 'waiting' : 'live', problems: published ? [] : ['공개할 초안이 없습니다.'], warnings: [], same: false };
    }
    const unready: string[] = [], problems: string[] = [], scheduled = entry.row.state === 'scheduled', words = textWords(text), note = noteWords(entry.row.change_note, locale, live), warnings = [...words.warnings, ...note.warnings];
    if (scheduled) problems.push('따로 공개가 예약되어 있습니다. 예약을 취소해 주세요.');
    if (!entry.row.change_note && !entry.row.first) unready.push('‘바뀐 내용’이 비어 있습니다.');
    problems.push(...contentProblems(text).map((item) => item.text), ...note.problems);
    if (unwritten(text)) unready.push('빈 글의 안내 문장이 남아 있습니다.');
    for (const line of words.problems) (/^(확정하지 않은|임시)/.test(line) ? unready : problems).push(line);
    for (const line of policyTexts(text)) for (const part of inline(line)) if (part.type === 'link') {
      const own = part.href.replace(/^https:\/\/(www\.)?coconenne\.net(\/(en|ja)(?=[/#]|$))?/, ''), whole = own !== part.href, [path, anchor] = (whole && !own ? '/' : own).split('#');
      if (!whole && !part.href.startsWith('/') && !part.href.startsWith('#')) continue;
      const slugOf = path ? policySlugs.find((item) => `/${item}` === path) : slug;
      if (!slugOf && !(linkable as readonly string[]).includes(path)) (whole ? warnings : problems).push(whole ? `이 사이트에 있는 주소인지 확인해 주세요: ${part.href}` : `사이트에 없는 주소: ${part.href}`);
      const other = slugOf && found.get(`${slugOf}:${locale}`), target = other?.text;
      if (slugOf && !target && other?.row.first !== false) problems.push(`연결한 정책이 없습니다: ${part.href}`);
      if (anchor && target && !target.clauses.some(({ id }) => id === anchor)) problems.push(`연결한 조항이 없습니다: ${part.href}`);
    }
    const ko = found.get(`${slug}:ko`)?.text, review = slot?.reviews.open;
    if (locale !== 'ko' && ko) problems.push(...compareClauses(ko, text).filter(({ issue }) => issue).map(({ id }) => `한국어와 조항 구성이 다릅니다: ${id}`));
    if (review?.state === 'changed') problems.push('대조한 뒤 한국어 초안이 바뀌었습니다. 다시 읽고 대조해 주세요.');
    else if (reviewNeeded(review)) warnings.push(`번역 검토 필요: ${reviewLabel[review!.state]}`);
    const all = [...new Set([...unready, ...problems])], hash = slot?.live && hashes.get(slot.live.id);
    return { slug, locale, text, problems: all, warnings: [...new Set(warnings)], same: !!hash && hash === entry.row.sha256,
      state: scheduled ? 'scheduled' : problems.length ? 'blocked' : unready.length ? 'writing' : warnings.length ? 'review' : 'ready' };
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
  problems.push(...textWords(text).problems);
  for (const line of policyTexts(text)) {
    for (const part of inline(line)) if (part.type === 'link' && part.href.startsWith('/') && !policySlugs.some((slug) => part.href === `/${slug}`) && !(linkable as readonly string[]).includes(part.href)) problems.push(`사이트에 없는 주소: ${part.href}`);
  }
  return { document: state.open.document, sha256: state.open.sha256, text, problems };
}
export const releaseReady = (checks: readonly ReleaseCheck[]) => checks.length === policySlugs.length * policyLocales.length && checks.every(({ text, problems }) => text && !problems.length);
