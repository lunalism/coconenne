import { PoliciesView } from '@/components/studio-policies';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath } from '@/lib/admin/paths';
import type { PolicyRow } from '@/lib/admin/policies';
import { comparedSlots, privacyDesk } from '@/lib/admin/policy-desk-server';
import { releaseChecks, type ReleaseState } from '@/lib/admin/policy-release';
import { sellerSurroundings } from '@/lib/admin/seller-notices-server';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { publicSeller, type SellerKey } from '@/lib/commerce/seller';
import { identityChanges } from '@/lib/policies/content';
import { isService } from '@/lib/site/environment';
import { importPolicies, startPolicy } from './actions';

export const metadata = { title: '관리자 · 정책 및 약관' };

export default async function StudioPolicies({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPoliciesPath);
  const [{ data, error }, { data: seller }, drafts, query] = await Promise.all([supabase.rpc('studio_policies'), supabase.rpc('studio_seller_settings'), supabase.rpc('studio_policy_release'), searchParams]);
  const rows = (data ?? []) as PolicyRow[], now = new Date(), values = seller ? publicSeller((seller as { values?: unknown }).values) : null, release = drafts.error ? null : drafts.data as ReleaseState;
  const [{ slots, changes }, around] = await Promise.all([comparedSlots(supabase, rows, now), sellerSurroundings(supabase, values)]);
  const changed = values ? [...new Set(rows.filter((row) => row.in_force && row.identity).flatMap((row): SellerKey[] => identityChanges(values, row.identity!.values)))] : [];
  return <StudioShell title="정책 및 약관" path={studioPoliciesPath} access={access} problem={errorMessage(query.error)} description="이용약관, 개인정보 처리방침, 환불 정책, 이용 라이선스를 쓰고 공개합니다.">
    <PoliciesView base={studioBase} now={now} saved={query.saved} start={startPolicy} importAll={importPolicies} result={error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, slots, changed }}
      desk={{ checks: release && releaseChecks(release.candidates, { live: isService(), slots, history: release.history }), changes, privacy: privacyDesk(around, release, rows) }} />
  </StudioShell>;
}
