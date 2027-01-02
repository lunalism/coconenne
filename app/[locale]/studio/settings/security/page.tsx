import { beginReplacement, beginSpare, cancelReplacement, cancelSpare, removeRevokedFactor, renameFactor, retryReplacement } from '@/app/[locale]/studio/actions';
import Link from 'next/link';
import { StudioLeftovers } from '@/components/studio-session';
import { StudioShell } from '@/components/studio-shell';
import { SecurityView } from '@/components/studio-views';
import s from '@/app/site.module.css';
import { auditLabel, auditResult, auditResults } from '@/lib/admin/audit';
import { exactKst } from '@/lib/admin/list';
import { studioMfaPath, studioPath, studioSecurityPath } from '@/lib/admin/paths';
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
  const { supabase, viewer, access } = await requireAdmin(studioSecurityPath);
  const [query, { data: claims }, log] = await Promise.all([searchParams, supabase.auth.getClaims(), supabase.from('audit_events').select('id, occurred_at, kind, detail').eq('actor', viewer.id).in('kind', ['studio_mfa_verified', 'studio_mfa_locked', 'studio_unregistered_aal2']).order('id', { ascending: false }).limit(5)
    .overrideTypes<{ id: number; occurred_at: string; kind: string; detail: Record<string, unknown> }[], { merge: false }>()]);
  // When the second step of this sign-in was done, as its token says. The twelve hours are counted by the database (is_admin), from the same moment.
  const steps = claims?.claims.amr, step = Array.isArray(steps) ? steps.flatMap((one) => (typeof one === 'object' && one?.method === 'totp' && typeof one.timestamp === 'number' ? [one.timestamp * 1000] : [])).sort((a, b) => b - a)[0] : undefined, at = (ms: number) => exactKst(new Date(ms).toISOString());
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
      cancel={(id) => cancelReplacement.bind(null, id)} removeRevoked={(id) => removeRevokedFactor.bind(null, id)} session={<>
        <section className={s.studioSection} aria-labelledby="session-title" data-session><h2 id="session-title" className={s.sectionTitle}>이번 로그인</h2>
          <dl className={s.detailList}>
            <div><dt>관리자 권한</dt><dd>있음. 계정마다 따로 부여하며 Google 로그인만으로는 들어올 수 없습니다.</dd></div>
            <div><dt>2단계 인증</dt><dd data-session-step={step ? 'known' : 'unknown'}>완료{step ? ` · ${at(step)}` : ' · 시각 확인 불가'}</dd></div>
            <div><dt>이용 가능 시간</dt><dd>인증 뒤 12시간{step ? ` · 약 ${at(step + 12 * 3600_000)}까지` : ''}. 지나면 다시 인증해야 합니다. 그 전에 오래 쓰지 않았을 때 따로 끊는 기능은 이 사이트에 없습니다.</dd></div>
            <div><dt>로그아웃</dt><dd>지금 쓰는 브라우저만 끝납니다. 다른 기기의 로그인은 그대로입니다.</dd></div>
            <div><dt>다른 기기</dt><dd>확인 불가. 로그인한 기기 목록은 모으지 않습니다.</dd></div>
            <div><dt>권한을 거두면</dt><dd>관리자 권한이나 인증 앱 승인을 해제하면 열려 있던 화면도 다음 요청부터 바로 막힙니다.</dd></div>
            <div><dt>인증 시도 제한</dt><dd>15분 안에 코드를 5번 틀리면 잠깁니다. 15분이 지나면 다시 할 수 있습니다.</dd></div>
          </dl>
          <h3>최근 인증 기록</h3>
          {log.error ? <p className={s.meta}>기록을 읽지 못했습니다.</p> : log.data.length ? <ul className={s.plainList} data-session-log>{log.data.map((row) => <li key={row.id}>{auditLabel(row.kind)} · {auditResults[auditResult(row.kind, row.detail)]} <span className={s.meta}>{exactKst(row.occurred_at)}</span></li>)}</ul> : <p className={s.meta}>아직 기록이 없습니다.</p>}
          <p className={s.meta}>Google 로그인과 로그아웃은 기록하지 않습니다. <Link href={`${studioPath('audit')}?group=access`}>변경 기록에서 보기</Link></p></section>
        <section className={s.studioSection} aria-labelledby="left-title"><h2 id="left-title" className={s.sectionTitle}>이 브라우저에 남은 작성 내용</h2><StudioLeftovers /></section></>} />
  </StudioShell>;
}
