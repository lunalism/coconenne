import { PolicyReleaseView } from '@/components/studio-policy-release';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath, studioPolicyReleasePath } from '@/lib/admin/paths';
import { legalCandidate, releaseChecks, type LegalState, type ReleaseState } from '@/lib/admin/policy-release';
import type { PolicyRow } from '@/lib/admin/policies';
import { comparedSlots } from '@/lib/admin/policy-desk-server';
import { madeDetails } from '@/lib/admin/policy-words';
import { publicSeller } from '@/lib/commerce/seller';
import { isService } from '@/lib/site/environment';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { approveRelease, publishRelease, restoreRelease, withdrawRelease } from './actions';

export const metadata = { title: '관리자 · 정책 한 번에 공개' };

/** The twelve policies: check, approve exactly these words, publish together, or go back to an earlier release (migration 29). */
export default async function PolicyRelease({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPolicyReleasePath);
  const [{ data, error }, legal, seller, list, query] = await Promise.all([supabase.rpc('studio_policy_release'), supabase.rpc('studio_legal'), supabase.rpc('studio_seller_settings'), supabase.rpc('studio_policies'), searchParams]);
  const state = error ? null : data as ReleaseState, live = isService(), made = madeDetails(seller.data ? publicSeller((seller.data as { values?: unknown }).values) : null);
  const slots = list.error ? undefined : (await comparedSlots(supabase, list.data as PolicyRow[])).slots;
  return <StudioShell title="정책 한 번에 공개" path={studioPoliciesPath} access={access} problem={errorMessage(query.error)} description="정책 4종의 한국어, 영어, 일본어를 같은 시행일로 함께 공개합니다. 하나라도 공개할 수 없으면 12개 모두 그대로 둡니다.">
    <PolicyReleaseView base={studioBase} state={state} code={error?.code} checks={state ? releaseChecks(state.candidates, { live, slots, history: state.history }) : []} slots={slots} made={{ names: made, stops: live }} saved={query.saved} legal={legal.error ? null : legalCandidate(legal.data as LegalState)}
      approve={approveRelease} withdraw={withdrawRelease} publish={publishRelease} restore={restoreRelease} />
  </StudioShell>;
}
