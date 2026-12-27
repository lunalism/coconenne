import { notFound } from 'next/navigation';
import Link from 'next/link';
import { SupportContact } from '@/components/seller-info';
import { Intro } from '@/components/storefront';
import { sellerInfo } from '@/lib/commerce/seller-server';
import s from '@/app/site.module.css';
import { switchedOn } from '@/lib/site/switches';

export const metadata = { title: '회원 탈퇴 결과', robots: { index: false } };

const text = {
  done: { title: '탈퇴했습니다', body: '모든 기기에서 로그아웃되었고 로그인 정보를 지웠습니다. 그동안 이용해 주셔서 고맙습니다.' },
  pending: { title: '이용을 끝냈습니다', body: '계정은 더 이상 쓸 수 없습니다. 로그인 정보를 지우는 일이 아직 끝나지 않아 운영자가 이어서 처리합니다. 다시 신청하지 않으셔도 됩니다.' },
  again: { title: '탈퇴 처리를 마쳤습니다', body: '이전 계정의 남은 처리를 끝냈습니다. 다시 로그인하면 새 계정으로 시작하며, 이전 구매는 표시되지 않습니다.' },
} as const;

/** Shown after closing. It says nothing about any account: the address alone never shows whether one was closed. */
export default async function Closed({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!switchedOn('member_login')) notFound();
  const query = await searchParams;
  const { title, body } = text[query.state === 'pending' || query.state === 'again' ? query.state : 'done'];
  const seller = await sellerInfo();
  return <><Intro label="회원 탈퇴" title={title}>{body}</Intro>
    <div className={s.stack} data-account-closed>
      {query.deposit === '1' && <p className={s.note}>입금 확인 중이던 주문은 입금이 확인되면 전액 환불합니다. 환불받을 계좌는 이메일로 확인합니다.</p>}
      {query.refund === '1' && <p className={s.note}>처리 중이던 환불은 끝까지 진행합니다. 결과는 이메일로 안내합니다.</p>}
      <section className={s.card}><h2>문의</h2><p>환불이나 받은 파일의 문제는 탈퇴한 뒤에도 문의할 수 있습니다. 주문번호를 알려 주시면 확인이 빨라집니다.</p>
        {seller.known && <SupportContact values={seller.values} />}</section>
      <p><Link href="/">홈으로 가기</Link></p>
    </div>
  </>;
}
