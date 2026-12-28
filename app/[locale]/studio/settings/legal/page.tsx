import { LegalView } from '@/components/studio-legal';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioLegalPath } from '@/lib/admin/paths';
import type { LegalState } from '@/lib/admin/policy-release';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { saveLegalDisplay, startLegal } from './actions';

export const metadata = { title: '관리자 · 일본 법정표시' };

export default async function StudioLegal({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioLegalPath);
  const [{ data, error }, query] = await Promise.all([supabase.rpc('studio_legal'), searchParams]);
  return <StudioShell title="일본 법정표시" path={studioLegalPath} access={access} problem={errorMessage(query.error)} description="일본어 화면의 특정상거래법 표시를 쓰고, 공개하고, 숨깁니다.">
    <LegalView base={studioBase} now={new Date()} saved={query.saved} state={error ? null : data as LegalState} code={error?.code} start={startLegal} display={saveLegalDisplay} />
  </StudioShell>;
}
