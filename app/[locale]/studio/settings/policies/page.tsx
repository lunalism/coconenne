import { PoliciesView } from '@/components/studio-policies';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath } from '@/lib/admin/paths';
import { policySlots, type PolicyRow } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { publicSeller, type SellerKey } from '@/lib/commerce/seller';
import { identityChanges } from '@/lib/policies/content';
import { importPolicies, startPolicy } from './actions';

export const metadata = { title: '관리자 · 정책 및 약관' };

export default async function StudioPolicies({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPoliciesPath);
  const [{ data, error }, { data: seller }, query] = await Promise.all([supabase.rpc('studio_policies'), supabase.rpc('studio_seller_settings'), searchParams]);
  const rows = (data ?? []) as PolicyRow[], now = new Date();
  const values = seller ? publicSeller((seller as { values?: unknown }).values) : null;
  const changed = values ? [...new Set(rows.filter((row) => row.in_force && row.identity).flatMap((row): SellerKey[] => identityChanges(values, row.identity!.values)))] : [];
  return <StudioShell title="정책 및 약관" path={studioPoliciesPath} access={access} problem={errorMessage(query.error)} description="이용약관, 개인정보 처리방침, 환불 정책, 이용 라이선스를 쓰고 공개합니다.">
    <PoliciesView base={studioBase} now={now} saved={query.saved} start={startPolicy} importAll={importPolicies} result={error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, slots: policySlots(rows, now), changed }} />
  </StudioShell>;
}
