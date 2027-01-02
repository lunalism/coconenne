// Studio → 설정 → 정책 및 약관 (migration 22). Pure module with relative imports for node --test.
import type { SellerKey } from '../commerce/seller.ts';
import { policyLocales, policySlugs, type DocumentSlug, type PolicyLocale, type PolicySlug, type PolicyText } from '../policies/types.ts';

export type StoredState = 'draft' | 'review' | 'scheduled' | 'published' | 'archived';
export type PolicyNotice = 'none' | 'advance' | 'reconsent';
export type PolicyRow = {
  id: string; slug: DocumentSlug; locale: 'ko' | 'en' | 'ja'; version: number | null; state: StoredState; title: string; clauses: number; change_note: string | null; notice: PolicyNotice;
  effective_on: string | null; publish_at: string | null; published_at: string | null; based_on: string | null; source_id: string | null; revision: number;
  identity: { seller_revision: number; values: Partial<Record<SellerKey, string | null>> } | null;
  created_at: string; updated_at: string; created_name: string | null; updated_name: string | null; in_force: boolean;
};
export type PolicyDocument = PolicyRow & { content: PolicyText };

export type PolicyStatus = 'missing' | 'draft' | 'review' | 'scheduled' | 'waiting' | 'live' | 'earlier' | 'archived';
export const policyStatusLabel: Record<PolicyStatus, string> = { missing: '미작성', draft: '초안', review: '검토 중', scheduled: '공개 예약', waiting: '공개됨 · 시행 전', live: '공개 중', earlier: '이전 버전', archived: '보관' };
export const policyStatusTone: Record<PolicyStatus, 'ok' | 'warn' | 'danger' | 'muted' | 'info'> = { missing: 'danger', draft: 'warn', review: 'warn', scheduled: 'info', waiting: 'info', live: 'ok', earlier: 'muted', archived: 'muted' };
export const noticeLabel: Record<PolicyNotice, string> = { none: '첫 버전 또는 단순 수정', advance: '미리 알리는 개정 (7일 이상 전)', reconsent: '다시 동의가 필요한 개정 (30일 이상 전)' };
export const noticeDays: Record<PolicyNotice, number> = { none: 0, advance: 7, reconsent: 30 };

/** Today in Seoul (YYYY-MM-DD). */
export const seoulToday = (now = new Date()) => new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export function policyStatus(row: Pick<PolicyRow, 'state' | 'publish_at' | 'in_force' | 'effective_on'>, now = new Date()): PolicyStatus {
  if (row.state === 'draft' || row.state === 'review' || row.state === 'archived') return row.state;
  if (row.state === 'scheduled' && row.publish_at && Date.parse(row.publish_at) > now.getTime()) return 'scheduled';
  return row.in_force ? 'live' : row.effective_on && row.effective_on > seoulToday(now) ? 'waiting' : 'earlier';
}

/**
 * How a translation stands to its Korean text, from the version the operator said it was compared with (source_id). Equal clauses never
 * count as compared. none: there is no Korean text. never: nobody said so. behind: compared with another Korean text. changed: the
 * Korean draft was saved again afterwards.
 */
export type Review = { state: 'korean' | 'none' | 'ok' | 'never' | 'behind' | 'changed'; source: PolicyRow | null; ko: PolicyRow | null };
export const reviewLabel: Record<Review['state'], string> = { korean: '원본', none: '한국어 글 없음', ok: '대조함', never: '대조 기록 없음', behind: '한국어가 바뀜', changed: '대조 뒤 한국어 초안이 바뀜' };
export const reviewNeeded = (review: Review | null | undefined) => !!review && ['never', 'behind', 'changed'].includes(review.state);
/** Whether two stored Korean versions have the same words (a version brought back is a new one). Unknown counts as different. */
export type SameText = (a: string, b: string) => boolean;
export function translationReview(row: PolicyRow, ko: PolicyRow | null, rows: readonly PolicyRow[], same: SameText = () => false): Review {
  const source = rows.find(({ id }) => id === row.source_id) ?? null;
  if (row.locale === 'ko') return { state: 'korean', source: null, ko };
  if (!ko) return { state: 'none', source, ko };
  if (!source) return { state: 'never', source, ko };
  if (source.id !== ko.id) return { state: same(source.id, ko.id) ? 'ok' : 'behind', source, ko };
  return { state: savedLater(ko, row) ? 'changed' : 'ok', source, ko };
}
/** The Korean text was saved (or published by itself) after this translation: nobody has compared these words. */
export const savedLater = (ko: Pick<PolicyRow, 'updated_at'>, row: Pick<PolicyRow, 'updated_at'>) => Date.parse(ko.updated_at) > Date.parse(row.updated_at);

export type PolicySlot = { slug: PolicySlug; locale: PolicyLocale; live: PolicyRow | null; open: PolicyRow | null; waiting: PolicyRow | null; rows: PolicyRow[]; status: PolicyStatus;
  /** What applies is held against the Korean text that applies, a draft against the Korean draft where there is one. */
  reviews: Record<'live' | 'waiting' | 'open', Review | null>;
  /** One of them still has to be compared. */
  outdated: boolean };
/** The twelve texts (four policies, three languages) with what applies now and what is being written. */
export function policySlots(rows: readonly PolicyRow[], now = new Date(), same?: SameText): PolicySlot[] {
  const slot = (slug: PolicySlug, locale: PolicyLocale) => {
    const mine = rows.filter((row) => row.slug === slug && row.locale === locale).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const of = (...wanted: PolicyStatus[]) => mine.find((row) => wanted.includes(policyStatus(row, now))) ?? null;
    return { mine, live: of('live'), waiting: of('waiting'), open: of('draft', 'review', 'scheduled') };
  };
  return policySlugs.flatMap((slug) => policyLocales.map((locale): PolicySlot => {
    const { mine, live, waiting, open } = slot(slug, locale), ko = slot(slug, 'ko');
    const review = (row: PolicyRow | null, against: PolicyRow | null) => row && translationReview(row, against, rows, same);
    const reviews = { live: review(live, ko.live ?? ko.waiting), waiting: review(waiting, ko.waiting ?? ko.live), open: review(open, ko.open ?? ko.waiting ?? ko.live) };
    return { slug, locale, live, open, waiting, rows: mine, status: live ? 'live' : waiting ? 'waiting' : open ? policyStatus(open, now) : 'missing', reviews, outdated: Object.values(reviews).some(reviewNeeded) };
  }));
}

/** The earliest day a version may take effect if it is published at `at` (the database decides the same). */
export const earliestEffective = (notice: PolicyNotice, first: boolean, at = new Date()) => addDays(seoulToday(at), first ? 0 : noticeDays[notice]);
/** `datetime-local` in Korea time → UTC instant, or null. */
export function koreaInstant(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const at = new Date(`${value}:00+09:00`);
  return Number.isNaN(at.getTime()) || new Date(at.getTime() + 9 * 3600_000).toISOString().slice(0, 16) !== value ? null : at.toISOString();
}

export type PolicyMeta = { change_note: string; notice: PolicyNotice; effective_on: string; source_id: string | null; /** When the chosen Korean draft was saved, as this window read it. */ source_seen?: string | null };
export type SaveResult = { ok: true; revision: number; updated_at: string } | { ok: false; code: string; message: string };
export type MoveResult = { ok: true; state: string } | { ok: false; code: string; message: string };
