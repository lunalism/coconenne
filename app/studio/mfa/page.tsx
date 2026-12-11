import { forbidden, redirect } from 'next/navigation';
import { StudioMfa } from '@/components/studio-mfa';
import { Intro } from '@/components/storefront';
import { SignOut } from '@/components/sign-out';
import { safeStudioPath, studioMfaPath } from '@/lib/admin/paths';
import { requireCustomer, studioAccess } from '@/lib/auth/session';
import { seoul } from '@/lib/catalog';
import s from '@/app/site.module.css';

export const metadata = { title: '운영 2단계 인증' };

/**
 * Second-factor step for /studio. Only users with an operator grant get here
 * (others: 403). Shows enrolment while the owner-set window is open and fewer
 * than two factors are approved, otherwise a code prompt for approved factors.
 */
export default async function StudioMfaPage({ searchParams }: { searchParams: Promise<{ next?: string; add?: string }> }) {
  const query = await searchParams;
  const next = safeStudioPath(query.next);
  const { supabase } = await requireCustomer(studioMfaPath);
  const access = await studioAccess(supabase);
  if (!access.granted) forbidden();
  const approvedIds = access.approved_factors ?? [];
  const canEnroll = !!access.enroll_open && approvedIds.length < 2;
  const adding = query.add === '1' && access.admin === true && canEnroll;
  if (access.admin && !adding) redirect(next);

  const listed = await supabase.auth.mfa.listFactors();
  const approved = (listed.data?.totp ?? []).filter((factor) => approvedIds.includes(factor.id))
    .map((factor) => ({ id: factor.id, name: factor.friendly_name ?? '인증 앱' }));
  const mode = access.locked_until ? 'locked' : adding || approved.length === 0 ? (canEnroll ? 'enroll' : 'closed') : 'challenge';

  return <>
    <Intro label="운영" title="2단계 인증">운영 화면은 Google 로그인과 인증 앱 코드를 모두 확인한 세션에서만 열립니다.</Intro>
    <div className={s.stack} style={{ maxWidth: 520 }}>
      {mode === 'locked' && <p className={s.note} role="alert">확인 시도 횟수를 넘었습니다. {seoul(access.locked_until!)} KST 이후 다시 시도해 주세요.</p>}
      {mode === 'closed' && <p className={s.note} role="status">
        등록된 인증 앱이 없고 등록 기간도 열려 있지 않습니다. 운영 설정(docs/ADMIN.md의 “Studio MFA”)에 따라 등록 기간을 연 뒤 다시 오세요.
      </p>}
      {(mode === 'enroll' || mode === 'challenge') && <StudioMfa mode={mode} factors={approved} next={next}
        enrollUntil={access.enroll_until ? seoul(access.enroll_until) : null} />}
      {!!access.unapproved_factors && <p className={s.note} role="alert">
        승인하지 않은 인증 요소가 {access.unapproved_factors}개 있습니다. 직접 등록하지 않았다면 운영 설정에서 제거하세요. 해당 요소로는 운영 화면에 들어올 수 없습니다.
      </p>}
      <div><SignOut size="xs" /></div>
    </div>
  </>;
}
