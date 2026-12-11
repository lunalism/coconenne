import { Button } from '@mantine/core';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signInWithGoogle } from '@/app/auth/actions';
import { Intro } from '@/components/storefront';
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

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const query = await searchParams;
  const next = safeNextPath(query.next);
  if (await getSession()) redirect(next);
  const ready = !!supabaseConfig() && !!siteOrigin();
  const problem = query.error ? problems[query.error] ?? problems.oauth : undefined;
  return <><Intro label="회원" title="로그인">구매한 교재는 Google 계정으로 로그인한 뒤 내 서재에서 받을 수 있습니다. 별도 비밀번호는 만들지 않습니다.</Intro>
    <div className={s.stack}>
      {problem && <p className={s.note} role="alert">{problem}</p>}
      {ready ? <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit">Google로 계속하기</Button>
      </form> : <p>로그인 서비스가 아직 설정되지 않았습니다. 운영 설정이 끝나면 이용할 수 있습니다.</p>}
      {demoEnabled() && <p className={s.meta}>로컬 실행 중입니다. 합성 계정은 <Link href="/demo/login">데모 로그인</Link>에서 사용할 수 있습니다. 실제 계정과 연결되지 않습니다.</p>}
    </div>
  </>;
}
