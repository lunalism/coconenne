import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import type { PolicyRow } from '@/lib/admin/policies';
import { sellerNotices, type SellerNotice } from '@/lib/admin/seller-notices';
import { aiSupportFrom, type AiRow, type AiSupport } from '@/lib/commerce/ai-support';
import type { Filing, SellerValues } from '@/lib/commerce/seller';
import type { PolicyLocale, PolicyText } from '@/lib/policies/types';
import { identityChanges, policyNames } from '@/lib/policies/content';
import { policyState } from '@/lib/policies/server';
import { policyLanguage } from '@/lib/policies/types';
import { hostingProvider } from '@/lib/site/settings-server';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
export type SellerSurroundings = { filing: Filing | null | undefined; hosting: string | null; aiRows: AiRow[] | null; ai: AiSupport | null; notices: SellerNotice[]; /** The privacy policy in force; see NoticeFacts. */ privacy: Record<PolicyLocale, PolicyText | null | undefined> };

/** Everything beside the seller's own fields that visitors read with them, and what does not fit. Reads only. */
export async function sellerSurroundings(supabase: Client, values: SellerValues | null): Promise<SellerSurroundings> {
  const [filing, ai, policies, hosting, ...privacy] = await Promise.all([supabase.rpc('studio_seller_filing'), supabase.rpc('studio_ai_support'), supabase.rpc('studio_policies'), hostingProvider(), policyState('privacy', 'ko'), policyState('privacy', 'en'), policyState('privacy', 'ja')]);
  const aiRows = ai.error ? null : (ai.data as AiRow[] | null) ?? [], now = aiRows?.[0] ? aiSupportFrom(aiRows[0].data) : null, stated = filing.error ? undefined : filing.data as Filing | null;
  const live = (at: number) => { const page = privacy[at]; return page.state === 'unavailable' ? undefined : page.state === 'shown' && page.view.status === 'published' ? page.view.content : null; };
  const identity = values && !policies.error ? ((policies.data ?? []) as PolicyRow[]).filter((row) => row.in_force && row.identity).map((row) => ({ title: `${row.slug === 'legal' ? '일본 법정표시' : policyNames[row.slug]} (${policyLanguage[row.locale]})`, changed: identityChanges(values, row.identity!.values) })) : [];
  const texts = { ko: live(0), en: live(1), ja: live(2) };
  return { filing: stated, hosting, aiRows, ai: now, privacy: texts, notices: values ? sellerNotices({ values, filing: stated, hosting, ai: now, privacy: texts, identity }) : [] };
}
