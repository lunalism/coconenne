import { checkRetention, finishClosureNow, holdRetention, releaseRetention } from '@/app/[locale]/studio/actions';
import { PrivacyView } from '@/components/studio-compliance';
import { StudioShell } from '@/components/studio-shell';
import { studioPrivacyPath } from '@/lib/admin/paths';
import type { Closures, Retention } from '@/lib/admin/retention';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 개인정보·탈퇴' };

/** Counts and closure states only: no name or address of anybody is read here. */
export default async function StudioPrivacy({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPrivacyPath);
  const [retention, closures] = await Promise.all([supabase.rpc('studio_retention'), supabase.rpc('studio_closures')]);
  const query = await searchParams;
  return <StudioShell title="개인정보·탈퇴" path={studioPrivacyPath} access={access} problem={errorMessage(query.error)} description="탈퇴 처리와 개인정보 보존기간을 확인합니다.">
    <PrivacyView retention={retention.error ? { ok: false, code: retention.error.code ?? 'unknown' } : { ok: true, data: retention.data as Retention }}
      closures={closures.error ? { ok: false, code: closures.error.code ?? 'unknown' } : { ok: true, data: closures.data as Closures }} saved={query.saved}
      actions={{ check: checkRetention, hold: holdRetention, release: (id) => releaseRetention.bind(null, id), finish: (id) => finishClosureNow.bind(null, id) }} />
  </StudioShell>;
}
