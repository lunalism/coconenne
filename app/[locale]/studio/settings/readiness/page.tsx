import { setReadiness } from '@/app/[locale]/studio/actions';
import { ReadinessView } from '@/components/studio-compliance';
import { StudioShell } from '@/components/studio-shell';
import { closureEnabled } from '@/lib/account/closure-server';
import type { RefundMetrics } from '@/lib/admin/metrics';
import { studioBase, studioReadinessPath } from '@/lib/admin/paths';
import type { PolicyRow } from '@/lib/admin/policies';
import type { LegalState } from '@/lib/admin/policy-release';
import type { CardSettings } from '@/lib/admin/payments';
import { policyFacts, storedPolicyFacts } from '@/lib/admin/policy-facts';
import { featureRows, readinessGroups, type FeatureFacts, type PublicationFacts, type ReadinessFacts } from '@/lib/admin/readiness';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { paymentsOffText } from '@/lib/payments/config';
import { payments } from '@/lib/payments/provider';
import { salesMode, switchedOn } from '@/lib/site/switches';
import type { SellerKey } from '@/lib/commerce/seller';
import { sellerInfo } from '@/lib/commerce/seller-server';

export const metadata = { title: '관리자 · 판매 준비' };

export default async function StudioReadiness({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioReadinessPath);
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const [facts, refunds, seller, stored, cards, languages, retention] = await Promise.all([supabase.rpc('studio_readiness'),
    supabase.rpc('studio_refund_metrics', { p_from: today, p_to: today, p_product: null }), sellerInfo(),
    supabase.rpc('studio_policies'), supabase.rpc('studio_card_settings'), supabase.rpc('studio_storefront_locales'), supabase.rpc('studio_retention')]);
  const [release, legal] = await Promise.all([supabase.rpc('studio_policy_release'), supabase.rpc('studio_legal')]);
  const twelve = release.error ? null : release.data as { candidates: { document: string | null }[]; missing: { required: SellerKey[]; acceptable: SellerKey[] } };
  const japan = legal.error ? null : legal.data as LegalState;
  const publication: PublicationFacts = { policies: twelve && { ready: twelve.candidates.filter((item) => item.document).length, ...twelve.missing },
    legal: japan && { started: !!(japan.open || japan.in_force), visible: japan.visible, ...japan.missing } };
  // Before migration 22 the texts in the code are the policies.
  const policies = stored.error ? policyFacts() : storedPolicyFacts(stored.data as PolicyRow[], studioBase);
  const card = cards.error ? null : cards.data as CardSettings, state = payments();
  const features: FeatureFacts = { card: card && { deployment: state.on ? null : paymentsOffText[state.reason], database: card.sandbox, mapped: card.products.filter((item) => item.sandbox).length },
    english: languages.error || !Array.isArray(languages.data) ? null : languages.data.some((row: { locale?: string; published?: boolean }) => row.locale === 'en' && row.published === true),
    destruction: retention.error ? null : (retention.data as { destruction_enabled?: boolean } | null)?.destruction_enabled === true };
  const values = seller.known ? seller.values : null;
  const query = await searchParams;
  return <StudioShell title="판매 준비" path={studioReadinessPath} access={access} problem={errorMessage(query.error)} description="판매를 시작하기 전에 갖춰야 할 항목을 모았습니다.">
    <ReadinessView saved={query.saved} features={facts.error ? [] : featureRows({ mode: salesMode(), shop: switchedOn('shop_studio'), seller: values, facts: facts.data as ReadinessFacts, policies, closureDeployment: closureEnabled(), features })} action={(key) => setReadiness.bind(null, key)} result={facts.error ? { ok: false, code: facts.error.code ?? 'unknown' } : { ok: true, data: readinessGroups({ mode: salesMode(), shop: switchedOn('shop_studio'),
      seller: values, facts: facts.data as ReadinessFacts, refunds: refunds.error ? null : refunds.data as RefundMetrics,
      policies, closureDeployment: closureEnabled(), base: studioBase, publication }) }} />
  </StudioShell>;
}
