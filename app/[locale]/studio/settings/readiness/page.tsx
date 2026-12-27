import { setReadiness } from '@/app/[locale]/studio/actions';
import { ReadinessView } from '@/components/studio-compliance';
import { StudioShell } from '@/components/studio-shell';
import { closureEnabled } from '@/lib/account/closure-server';
import type { RefundMetrics } from '@/lib/admin/metrics';
import { studioBase, studioReadinessPath } from '@/lib/admin/paths';
import { policyFacts } from '@/lib/admin/policy-facts';
import { readinessGroups, type ReadinessFacts } from '@/lib/admin/readiness';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { sellerInfo } from '@/lib/commerce/seller-server';

export const metadata = { title: '관리자 · 판매 준비' };

export default async function StudioReadiness({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioReadinessPath);
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const [facts, refunds, seller] = await Promise.all([supabase.rpc('studio_readiness'),
    supabase.rpc('studio_refund_metrics', { p_from: today, p_to: today, p_product: null }), sellerInfo()]);
  const query = await searchParams;
  return <StudioShell title="판매 준비" path={studioReadinessPath} access={access} problem={errorMessage(query.error)} description="판매를 시작하기 전에 갖춰야 할 항목을 모았습니다.">
    <ReadinessView saved={query.saved} action={(key) => setReadiness.bind(null, key)} result={facts.error ? { ok: false, code: facts.error.code ?? 'unknown' } : { ok: true, data: readinessGroups({
      seller: seller.known ? seller.values : null, facts: facts.data as ReadinessFacts, refunds: refunds.error ? null : refunds.data as RefundMetrics,
      policies: policyFacts(), closureDeployment: closureEnabled(), base: studioBase }) }} />
  </StudioShell>;
}
