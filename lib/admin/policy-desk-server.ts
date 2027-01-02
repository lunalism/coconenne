import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import { policySlots, type PolicyDocument, type PolicyRow, type PolicySlot } from '@/lib/admin/policies';
import type { ReleaseState } from '@/lib/admin/policy-release';
import { privacyPart } from '@/lib/admin/seller-notices';
import type { SellerSurroundings } from '@/lib/admin/seller-notices-server';
import type { PrivacyDesk } from '@/components/studio-policy-privacy';
import { contentChanges, parseContent } from '@/lib/policies/content';
import { policyLocales, type PolicyText } from '@/lib/policies/types';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
export const policyText = async (supabase: Client, id: string): Promise<PolicyText | null> => parseContent(((await supabase.rpc('studio_policy', { p_id: id })).data as PolicyDocument | null)?.content);

/** The twelve texts, with translations held against the words of the Korean versions: a version brought back says what an earlier one said. */
export async function comparedSlots(supabase: Client, rows: readonly PolicyRow[], now = new Date()): Promise<{ slots: PolicySlot[]; changes: Record<string, number> }> {
  const behind = (slots: readonly PolicySlot[]) => slots.flatMap(({ reviews, live, waiting, open }) => ([[reviews.live, live], [reviews.waiting, waiting], [reviews.open, open]] as const)
    .flatMap(([review, row]) => (row && review?.state === 'behind' && review.source && review.ko ? [{ row, source: review.source.id, ko: review.ko.id }] : [])));
  const pairs = behind(policySlots(rows, now));
  if (!pairs.length) return { slots: policySlots(rows, now), changes: {} };
  const ids = [...new Set(pairs.flatMap(({ source, ko }) => [source, ko]))], texts = new Map(await Promise.all(ids.map(async (id) => [id, await policyText(supabase, id)] as const)));
  const same = (a: string, b: string) => { const one = texts.get(a), two = texts.get(b); return !!one && !!two && JSON.stringify(one) === JSON.stringify(two); };
  const slots = policySlots(rows, now, same);
  return { slots, changes: Object.fromEntries(behind(slots).flatMap(({ row, source, ko }) => { const one = texts.get(source), two = texts.get(ko); if (!one || !two) return []; const { added, removed, changed } = contentChanges(one, two); return [[row.id, added.length + removed.length + changed.length]]; })) };
}

/** What the privacy policy in force and its draft say about the host and the telephone assistant. */
export function privacyDesk(around: SellerSurroundings, release: ReleaseState | null, rows: readonly PolicyRow[]): PrivacyDesk {
  return { ai: around.aiRows === null || (around.aiRows.length > 0 && !around.ai) ? null : around.ai?.visible ?? false, hosting: around.hosting, notices: around.notices,
    languages: Object.fromEntries(policyLocales.map((locale) => {
      const draft = release?.candidates.find((row) => row.slug === 'privacy' && row.locale === locale), document = draft?.document ?? null;
      return [locale, { live: privacyPart(around.privacy[locale]), draft: !release ? undefined : document ? privacyPart(parseContent(draft!.content)) : null, document, saved: rows.find(({ id }) => id === document)?.updated_at ?? null }];
    })) as PrivacyDesk['languages'] };
}
