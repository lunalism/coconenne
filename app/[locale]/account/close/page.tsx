import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { closeAccount } from '@/app/[locale]/account/actions';
import { signInWithGoogle } from '@/app/auth/actions';
import { CloseAccountForm } from '@/components/close-account-form';
import { PendingButton } from '@/components/pending-button';
import { PolicyLinks } from '@/components/policy-links';
import { SupportContact } from '@/components/seller-info';
import { Intro } from '@/components/storefront';
import { closureFacts, type ClosureOrder, type ClosureOverview } from '@/lib/account/closure';
import { closureEnabled } from '@/lib/account/closure-server';
import { requireCustomer } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { sellerInfo } from '@/lib/commerce/seller-server';
import s from '@/app/site.module.css';
import { switchedOn } from '@/lib/site/switches';

export const metadata = { title: '회원 탈퇴' };

const Orders = ({ orders }: { orders: ClosureOrder[] }) => <ul>{orders.map((order) =>
  <li key={order.id}><Link href={`/orders/${order.id}`}>{order.title}</Link> <span className={s.meta}>{order.order_number}</span></li>)}</ul>;

/** What closing means, what is still open, then (after a recent sign-in) the confirmation. Nothing changes by opening it. */
export default async function CloseAccount() {
  if (!switchedOn('member_login')) notFound();
  const { supabase, viewer } = await requireCustomer('/account/close');
  const { data, error } = await supabase.rpc('account_closure_overview');
  if (error && errorCode(error) === 'CN_ACCOUNT_CLOSED') redirect('/account/closed?state=pending');
  const overview = error ? null : data as ClosureOverview;
  const facts = closureFacts(overview?.orders ?? []);
  const available = !!overview?.enabled && closureEnabled();
  const seller = await sellerInfo();
  const open = facts.unpaid.length + facts.reported.length + facts.refunding.length + facts.transferring.length > 0;
  return <><Intro label="계정 설정" title="회원 탈퇴"><span data-close-email>{viewer.email ?? '로그인한 계정'}</span> 계정을 탈퇴합니다. 아래 내용을 확인해 주세요.</Intro>
    <div className={s.stack} data-close-account>
      <section className={s.card} aria-labelledby="effects"><h2 id="effects">탈퇴하면 이렇게 됩니다</h2>
        <ul>
          <li>모든 기기에서 로그아웃되고 내 서재를 이용할 수 없습니다.</li>
          <li>구매한 상품을 더 이상 내려받을 수 없습니다.</li>
          <li>이미 내려받은 파일은 이용 라이선스 안에서 계속 쓸 수 있습니다.</li>
          <li>같은 Google 계정으로 다시 가입할 수 있지만, 이전 구매는 자동으로 돌아오지 않습니다.</li>
        </ul>
        <h3>따로 보관하는 기록</h3>
        <p>주문·결제·환불 기록은 전자상거래법에 따라 5년, 문의와 분쟁 기록은 3년 동안 다른 정보와 분리해 보관한 뒤 지웁니다. 거래가 없으면 이름과 이메일을 남기지 않습니다.</p>
        <p>탈퇴해도 파일 문제나 환불에 대한 법에서 정한 권리는 그대로입니다. 문의처로 연락해 주세요.</p>
        <PolicyLinks locale="ko" show={['license', 'refund', 'privacy']} />
      </section>
      {facts.notReceived.length > 0 && <section className={s.note} aria-labelledby="not-received" data-not-received={facts.notReceived.length}>
        <h2 id="not-received">아직 내려받지 않은 상품이 {facts.notReceived.length}개 있습니다</h2>
        <Orders orders={facts.notReceived} />
        <p>탈퇴하면 받을 수 없으니 먼저 내려받아 주세요. 필요하지 않다면 주문 상세에서 환불을 요청할 수 있습니다.</p>
      </section>}
      {facts.received.length > 0 && <section className={s.card} aria-labelledby="received"><h2 id="received">내려받은 상품 {facts.received.length}개</h2>
        <Orders orders={facts.received} /><p className={s.meta}>파일을 보관하고 있는지 확인해 주세요. 탈퇴한 뒤에는 다시 받을 수 없습니다.</p></section>}
      {open && <section className={`${s.card} ${s.closeOrders}`} aria-labelledby="open-orders"><h2 id="open-orders">진행 중인 주문</h2>
        <p>진행 중인 주문이 있어도 탈퇴할 수 있습니다.</p>
        {facts.unpaid.length > 0 && <><h3>입금 전 주문: 자동으로 취소됩니다</h3><Orders orders={facts.unpaid} /></>}
        {facts.reported.length > 0 && <><h3>입금 확인 중인 주문: 입금이 확인되면 전액 환불합니다</h3><Orders orders={facts.reported} /></>}
        {facts.refunding.length > 0 && <><h3>환불 처리 중인 주문: 탈퇴한 뒤에도 끝까지 처리합니다</h3><Orders orders={facts.refunding} /></>}
        {facts.transferring.length > 0 && <><h3>내려받는 중인 파일: 다 받은 뒤에 탈퇴해 주세요</h3><Orders orders={facts.transferring} /></>}
        {(facts.reported.length > 0 || facts.refunding.length > 0) && <p>환불받을 계좌는 탈퇴할 때 쓴 이메일로 확인합니다.</p>}
      </section>}
      {!available ? <section className={s.note} data-close-unavailable><h2>지금은 이 화면에서 탈퇴를 마칠 수 없습니다</h2>
        <p>아래 문의처로 탈퇴를 요청해 주세요. 로그인한 이메일로 보내 주시면 본인 확인이 빨라집니다.</p>
        {seller.known && <SupportContact values={seller.values} />}</section>
        : overview.operator ? <section className={s.note} data-close-operator><h2>운영자 계정은 탈퇴할 수 없습니다</h2>
          <p>스토어를 관리할 사람이 없어지지 않도록 막아 두었습니다. 다른 운영자를 지정하고 이 계정의 운영 권한을 해제한 뒤 탈퇴할 수 있습니다.</p></section>
        : !overview.signin_recent ? <section className={s.card} aria-labelledby="again" data-close-signin><h2 id="again">본인 확인</h2>
          <p>다른 사람이 탈퇴하지 못하도록 Google로 한 번 더 로그인해 주세요. 로그인하면 이 화면으로 돌아옵니다.</p>
          <form action={signInWithGoogle}><input type="hidden" name="next" value="/account/close" /><input type="hidden" name="again" value="1" />
            <PendingButton pendingLabel="Google로 이동 중…">Google로 다시 로그인</PendingButton></form></section>
        : <CloseAccountForm action={closeAccount} fingerprint={overview.fingerprint} />}
      <p><Link href="/account">탈퇴하지 않고 돌아가기</Link></p>
    </div>
  </>;
}
