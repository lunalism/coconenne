import { beginReplacement, beginSpare, cancelReplacement, cancelSpare, removeRevokedFactor, renameFactor, retryReplacement } from '@/app/[locale]/studio/actions';
import { StudioShell } from '@/components/studio-shell';
import { SecurityView } from '@/components/studio-views';
import { studioMfaPath, studioSecurityPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';

export const metadata = { title: '관리자 · 보안 설정' };

/**
 * Studio Settings → Security: the operator's approved authenticators, renamable by factor id
 * (DEC-045, DEC-046), and replaceable one at a time (DEC-048, migration 6). Same gate as every studio
 * page (grant + registered aal2 session, decided in SQL); every action re-checks in SQL.
 */
export default async function StudioSecurity({ searchParams }: { searchParams: Promise<{ error?: string; renamed?: string; replace?: string; spare?: string }> }) {
  const { access } = await requireAdmin(studioSecurityPath);
  const query = await searchParams;
  const back = encodeURIComponent(studioSecurityPath);
  return <StudioShell title="보안 설정" path={studioSecurityPath} access={access} problem={errorMessage(query.error)}
    description="운영 화면에 들어올 때 쓰는 인증 앱의 이름을 바꾸고, 예비 인증 앱을 추가하거나 교체합니다.">
    <SecurityView factors={access.factors ?? []} enrollOpen={!!access.enroll_open} enrollUntil={access.enroll_until}
      renamed={query.renamed === '1'} rename={(id) => renameFactor.bind(null, id)}
      addHref={`${studioMfaPath}?add=1&next=${back}`} replaceHref={`${studioMfaPath}?add=1&next=${back}`}
      replacement={access.replacement} revoked={access.revoked_factors}
      spare={access.spare} spareDone={query.spare} beginSpare={beginSpare} cancelSpare={(id) => cancelSpare.bind(null, id)}
      replaceTarget={isUuid(query.replace ?? '') ? query.replace : undefined}
      replace={(id) => beginReplacement.bind(null, id)} retry={(id) => retryReplacement.bind(null, id)}
      cancel={(id) => cancelReplacement.bind(null, id)} removeRevoked={(id) => removeRevokedFactor.bind(null, id)} />
  </StudioShell>;
}
