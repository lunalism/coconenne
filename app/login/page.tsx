import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signInWithGoogle } from '@/app/auth/actions';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { googleSans } from '@/lib/google-sans';
import { safeNextPath } from '@/lib/auth/policy';
import { getSession } from '@/lib/auth/session';
import { demoEnabled } from '@/lib/demo/mode';
import { siteOrigin, supabaseConfig } from '@/lib/supabase/config';
import s from '@/app/site.module.css';

const problems: Record<string, string> = {
  unconfigured: '로그인 서비스가 아직 설정되지 않았습니다.',
  oauth: 'Google 로그인이 완료되지 않았습니다. 다시 시도해 주세요.',
  exchange: '로그인 확인이 만료되었거나 이미 사용되었습니다. 다시 시도해 주세요.',
  google_only: 'coconenne은 Google 계정 로그인만 지원합니다.',
  signout_incomplete: '이 기기에서는 로그아웃했지만 서버의 세션 종료를 확인하지 못했습니다. 해당 세션은 만료될 때까지 남아 있을 수 있습니다.',
};

export const metadata = { title: '로그인' };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const query = await searchParams;
  const next = safeNextPath(query.next);
  if (await getSession()) redirect(next);
  const ready = !!supabaseConfig() && !!siteOrigin();
  const problem = query.error ? problems[query.error] ?? problems.oauth : undefined;
  return <div className={`${s.loginPage} ${googleSans.variable}`}>
    <section className={s.loginBlock} aria-labelledby="login-title">
      <p className={s.loginEyebrow}>MY LIBRARY</p>
      <h1 id="login-title">내 서재로 들어가기</h1>
      <p className={s.loginLede}>Google 계정으로 로그인하고 구매한 교재와 이용 내역을 확인하세요.</p>
      {problem && <p className={s.loginError} role="alert">{problem}</p>}
      {ready ? <form action={signInWithGoogle} className={s.loginForm}>
        <input type="hidden" name="next" value={next} />
        <GoogleSignInButton />
      </form> : !problem && <p className={s.loginError} role="status">로그인 서비스가 아직 설정되지 않았습니다. 운영 설정이 끝나면 이용할 수 있습니다.</p>}
      {ready && <p className={s.loginMeta}>처음 이용하시면 계정이 함께 만들어집니다.</p>}
      {/* PRIV-01: describes verified behaviour only (what the app uses, what it never receives). Not a consent form. */}
      {ready && <p className={s.loginNotice}><span>coconenne은 Google 계정의 이름과 이메일 주소를 로그인 확인과 내 서재 서비스에 사용합니다.</span> <span>Google 비밀번호는 coconenne에 전달되지 않습니다.</span></p>}
      <Link className={s.loginSecondary} href="/free-workbook">무료 워크북 먼저 둘러보기 <span aria-hidden>↗</span></Link>
      {demoEnabled() && <p className={s.loginMeta}>로컬 실행 중입니다. 합성 계정은 <Link href="/demo/login">데모 로그인</Link>에서 사용할 수 있습니다. 실제 계정과 연결되지 않습니다.</p>}
    </section>
  </div>;
}
