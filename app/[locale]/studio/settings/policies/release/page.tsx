import { PolicyReleaseView } from '@/components/studio-policy-release';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath, studioPolicyReleasePath } from '@/lib/admin/paths';
import { legalCandidate, releaseChecks, type LegalState, type ReleaseState } from '@/lib/admin/policy-release';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { approveRelease, publishRelease, restoreRelease, withdrawRelease } from './actions';

export const metadata = { title: '관리자 · 정책 한 번에 공개' };

/** The twelve policies: check, approve exactly these words, publish together, or go back to an earlier release (migration 29). */
export default async function PolicyRelease({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPolicyReleasePath);
  const [{ data, error }, legal, query] = await Promise.all([supabase.rpc('studio_policy_release'), supabase.rpc('studio_legal'), searchParams]);
  const state = error ? null : data as ReleaseState;
  return <StudioShell title="정책 한 번에 공개" path={studioPoliciesPath} access={access} problem={errorMessage(query.error)} description="정책 4종의 한국어, 영어, 일본어를 같은 시행일로 함께 공개합니다. 하나라도 공개할 수 없으면 12개 모두 그대로 둡니다.">
    <PolicyReleaseView base={studioBase} state={state} code={error?.code} checks={state ? releaseChecks(state.candidates) : []} saved={query.saved} legal={legal.error ? null : legalCandidate(legal.data as LegalState)}
      approve={approveRelease} withdraw={withdrawRelease} publish={publishRelease} restore={restoreRelease} />
  </StudioShell>;
}
