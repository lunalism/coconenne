import { forbidden, redirect } from 'next/navigation';
import { StudioMfa } from '@/components/studio-mfa';
import { SignOut } from '@/components/sign-out';
import { safeStudioPath, studioMfaPath, studioSecurityPath } from '@/lib/admin/paths';
import { requireCustomer, studioAccess } from '@/lib/auth/session';
import { seoul } from '@/lib/catalog';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 2단계 인증' };

/**
 * Second-factor step for /studio. Only users with an operator grant get here
 * (others: 403). Shows enrolment while the owner-set window is open and fewer
 * than two factors are approved, otherwise a code prompt for approved factors.
 * Same centred frame as /login (DEC-045).
 */
export default async function StudioMfaPage({ searchParams }: { searchParams: Promise<{ next?: string; add?: string }> }) {
  const query = await searchParams;
  const next = safeStudioPath(query.next);
  const { supabase } = await requireCustomer(studioMfaPath);
  const access = await studioAccess(supabase);
  if (!access.granted) forbidden();
  const approvedIds = access.approved_factors ?? [];
  // Enrolment: the owner-set window, or this session's single-use replacement authorization (migration 6).
  const replacing = !!access.replacement?.can_enroll;
  // …or its window for one spare, opened in Studio → 설정 → 보안 (migration 28).
  const spare = !!access.spare?.can_enroll;
  const canEnroll = (!!access.enroll_open || replacing || spare) && approvedIds.length < 2;
  const adding = query.add === '1' && access.admin === true && canEnroll;
  if (access.admin && !adding) redirect(next);

  // Labels and ids come from the database's own record of approved factors (DEC-045).
  const approved = (access.factors ?? []).filter((factor) => approvedIds.includes(factor.id))
    .map((factor) => ({ id: factor.id, name: factor.label, approvedAt: seoul(factor.approved_at) }));
  const mode = access.locked_until ? 'locked' : adding || approved.length === 0 ? (canEnroll ? 'enroll' : 'closed') : 'challenge';

  return <div className={s.loginPage}>
    <section className={`${s.loginBlock} ${s.mfaBlock}`} aria-labelledby="mfa-title">
      <h1 id="mfa-title">관리자 2단계 인증</h1>
      <p className={s.loginLede}>운영 화면은 Google 로그인과 인증 앱 코드를 모두 확인한 세션에서만 열립니다.</p>
      {mode === 'locked' && <p className={s.loginError} role="alert">확인 시도 횟수를 넘었습니다. {seoul(access.locked_until!)} KST 이후 다시 시도해 주세요.</p>}
      {mode === 'closed' && <p className={s.mfaNotice} role="status">
        등록된 인증 앱이 없고 등록 기간도 열려 있지 않습니다. 운영 설정(docs/ADMIN.md의 “Studio MFA”)에 따라 등록 기간을 연 뒤 다시 오세요.
      </p>}
      {(mode === 'enroll' || mode === 'challenge') && <StudioMfa mode={mode} factors={approved} next={next} adding={adding}
        enrollUntil={replacing && access.replacement ? seoul(access.replacement.expires_at) : spare && access.spare ? seoul(access.spare.expires_at) : access.enroll_until ? seoul(access.enroll_until) : null}
        replacing={replacing} back={adding && spare ? studioSecurityPath : undefined} />}
      {!!access.unapproved_factors && <p className={s.loginError} role="alert">
        승인하지 않은 인증 요소가 {access.unapproved_factors}개 있습니다. 직접 등록하지 않았다면 운영 설정에서 제거하세요. 해당 요소로는 운영 화면에 들어올 수 없습니다.
      </p>}
      <div className={s.mfaSignOut}><SignOut size="xs" /></div>
    </section>
  </div>;
}
