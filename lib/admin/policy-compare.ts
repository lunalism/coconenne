// Which two versions of a policy stand beside each other. Pure module with relative imports for node --test.
import type { PolicyLocale } from '../policies/types.ts';
import type { PolicyRow, PolicySlot } from './policies.ts';

export const comparePairs = [
  { key: 'en', left: 'ko', right: 'en', same: false, label: '한국어·영어' }, { key: 'ja', left: 'ko', right: 'ja', same: false, label: '한국어·일본어' },
  { key: 'ko', left: 'ko', right: 'ko', same: true, label: '한국어 버전끼리' }, { key: 'en-en', left: 'en', right: 'en', same: true, label: '영어 버전끼리' }, { key: 'ja-ja', left: 'ja', right: 'ja', same: true, label: '일본어 버전끼리' },
] as const satisfies readonly { key: string; left: PolicyLocale; right: PolicyLocale; same: boolean; label: string }[];
export type ComparePair = (typeof comparePairs)[number];
type Ids = { a: string; b: string };
const slotOf = (slots: readonly PolicySlot[], locale: PolicyLocale, rows?: readonly PolicyRow[]) => slots.find((slot) => slot.locale === locale && (!rows || slot.rows.some(({ id }) => rows.some((row) => row.id === id))));

/** The two rows to show. An address that names no version of this policy and language is as if it named none. */
export function compareSides(rows: readonly PolicyRow[], slots: readonly PolicySlot[], pair: ComparePair, asked: { a?: unknown; b?: unknown }) {
  const list = (locale: PolicyLocale) => rows.filter((row) => row.locale === locale && row.state !== 'archived').sort((x, y) => y.created_at.localeCompare(x.created_at));
  const lefts = list(pair.left), rights = list(pair.right), pick = (from: readonly PolicyRow[], id: unknown) => from.find((row) => row.id === id) ?? null;
  const one = slotOf(slots, pair.left, rows), two = slotOf(slots, pair.right, rows), b = pick(rights, asked.b), a = pick(lefts, asked.a);
  const open = (slot?: PolicySlot) => slot?.open ?? slot?.waiting ?? null;
  if (pair.same) { const right = b ?? open(two) ?? two?.live ?? rights[0] ?? null; return { lefts, rights, right, left: a ?? (right?.id !== one?.live?.id ? one?.live : null) ?? lefts[lefts.findIndex(({ id }) => id === right?.id) + 1] ?? right }; }
  // A draft is read against the Korean draft where there is one; an earlier version against the Korean text it was compared with.
  const right = b ?? (one?.live && two?.live ? two.live : open(two) ?? two?.live ?? null);
  const match = right && (right.id === two?.open?.id ? open(one) ?? one?.live : right.id === two?.waiting?.id ? one?.waiting ?? one?.live : right.id === two?.live?.id ? one?.live ?? open(one) : pick(lefts, right.source_id) ?? one?.live);
  return { lefts, rights, right, left: a ?? match ?? one?.live ?? open(one) ?? null };
}
/** The three comparisons asked for most. Null: one of the two does not exist. */
export function comparePresets(slots: readonly PolicySlot[], pair: ComparePair): { key: 'live' | 'drafts' | 'mixed'; label: string; ids: Ids | null }[] {
  const one = slots.find((slot) => slot.locale === pair.left && slot.rows.length), two = slots.find((slot) => slot.locale === pair.right && slot.rows.length);
  const ids = (a?: PolicyRow | null, b?: PolicyRow | null): Ids | null => (a && b && a.id !== b.id ? { a: a.id, b: b.id } : null);
  return [...(pair.same ? [] : [{ key: 'live' as const, label: '현재 공개본끼리', ids: ids(one?.live, two?.live) }, { key: 'drafts' as const, label: '초안끼리', ids: ids(one?.open, two?.open) }]), { key: 'mixed' as const, label: '공개본과 초안', ids: ids(one?.live, two?.open) }];
}
