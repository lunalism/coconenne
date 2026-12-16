import { Button, PasswordInput } from '@mantine/core';
import { login, loginOperator } from '@/app/[locale]/demo/actions';
import { ErrorNote, Intro } from '@/components/storefront';
import { localHost } from '@/lib/demo/session';
import { operatorKey, profiles } from '@/lib/demo/store';
import s from '@/app/site.module.css';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const local = await localHost();
  if (local) operatorKey();
  return <><Intro label="로컬 체험 계정" title="데모 로그인">합성 계정으로 서재 또는 운영 화면을 체험하세요. 이메일 입력이나 발송은 없습니다.</Intro>
    {local ? <div className={s.stack}>
      <ErrorNote error={(await searchParams).error} />
      <form className={s.inline} action={login}>
        {profiles.filter(({ role }) => role === 'customer').map((profile) =>
          <Button type="submit" key={profile.id} name="profile" value={profile.id}
            variant={profile.id === 'reader' ? 'filled' : 'default'}>{profile.name}으로 입장</Button>)}
      </form>
      <section className={s.card}><h2>운영자 체험</h2>
        <p>로컬 실행 폴더의 .coconenne/operator-key 파일에서 키를 확인하세요.</p>
        <form className={s.stack} action={loginOperator}>
          <PasswordInput label="운영자 키" required name="operatorKey" autoComplete="off" maw={340} />
          <div><Button type="submit" variant="default">체험 운영자로 입장</Button></div>
        </form>
      </section>
    </div> : <p>데모 로그인은 로컬 주소에서 열 수 있습니다.</p>}
  </>;
}
