import { notFound } from 'next/navigation';
import Link from 'next/link';
import { AccountTabs } from '@/components/account-tabs';
import { PolicyLinks } from '@/components/policy-links';
import { SignOut } from '@/components/sign-out';
import { Intro } from '@/components/storefront';
import { requireCustomer } from '@/lib/auth/session';
import { seoul } from '@/lib/catalog';
import s from '@/app/site.module.css';
import { switchedOn } from '@/lib/site/switches';

export const metadata = { title: '계정 설정' };

export default async function Account() {
  if (!switchedOn('member_login')) notFound();
  const { supabase, viewer } = await requireCustomer('/account');
  const { data } = await supabase.auth.getUser();
  const joined = data.user?.created_at;
  return <><Intro label="내 계정" title="계정 설정">로그인 정보와 개인정보 안내를 확인하세요.</Intro>
    <AccountTabs now="account" />
    <div className={s.stack}>
      <section className={s.card} aria-labelledby="login-info"><h2 id="login-info">로그인 정보</h2>
        <dl className={s.summary}>
          <div><dt>이메일</dt><dd>{viewer.email ?? '확인할 수 없음'}</dd></div>
          {viewer.name && <div><dt>이름</dt><dd>{viewer.name}</dd></div>}
          <div><dt>로그인 방법</dt><dd>Google 계정</dd></div>
          {joined && <div><dt>가입일</dt><dd>{seoul(joined)} KST</dd></div>}
        </dl>
        <p className={s.meta}>이름과 이메일은 Google 계정에서 가져옵니다. coconenne은 Google 비밀번호를 받거나 저장하지 않습니다.</p>
        <SignOut />
      </section>
      <section className={s.card} aria-labelledby="privacy-info"><h2 id="privacy-info">개인정보와 약관</h2>
        <p>로그인에는 이름과 이메일을, 주문에는 입금자 이름과 주문·다운로드 기록을 사용합니다. 자세한 항목과 보관 기간은 개인정보처리방침에 있습니다.</p>
        <PolicyLinks locale="ko" show={['terms', 'privacy']} />
      </section>
      <section className={s.card} aria-labelledby="close-info"><h2 id="close-info">회원 탈퇴</h2>
        <p>탈퇴하면 내 서재와 추가 다운로드를 이용할 수 없습니다. 이미 받은 파일은 이용 라이선스 안에서 계속 쓸 수 있습니다.</p>
        <p><Link href="/account/close">회원 탈퇴 안내 보기</Link></p>
      </section>
    </div>
  </>;
}
