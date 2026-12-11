import Link from 'next/link';
import { ActionLink, Intro } from '@/components/storefront';
import { SignOut } from '@/components/sign-out';
import { requireCustomer } from '@/lib/auth/session';
import { seoul, won } from '@/lib/catalog';
import type { AttemptRow, OrderRow } from '@/lib/commerce/types';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

type Row = Pick<OrderRow, 'id' | 'order_number' | 'title_snapshot' | 'status' | 'created_at' | 'price_krw'>
  & { download_attempts: Pick<AttemptRow, 'state' | 'received_at'>[] };

export default async function Library() {
  const { supabase, viewer } = await requireCustomer('/library');
  const { data, error } = await supabase.from('orders')
    .select('id, order_number, title_snapshot, status, created_at, price_krw, download_attempts(state, received_at)')
    .order('created_at', { ascending: false })
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Library query failed: ${error.message}`);
  return <><Intro label={viewer.name ?? viewer.email ?? '회원'} title="내 서재">입금 상태, 전체 파일 수신 횟수와 최근 수신 시각을 확인하세요.</Intro>
    <div className={s.stack}>
      {data.length === 0 && <div className={s.card}><p>서재에 표시할 주문이 없습니다.</p><ActionLink href="/books" light>교재 둘러보기</ActionLink></div>}
      {data.map((order) => {
        const verified = order.download_attempts.filter((entry) => entry.state === 'receipt_verified');
        const latest = verified.map(({ received_at }) => received_at ?? '').sort().at(-1);
        return <article key={order.id} className={s.card}>
          <div className={s.row}><h2>{order.title_snapshot}</h2><p>{orderStatus[order.status]}</p></div>
          {order.status === 'awaiting_payment'
            ? <p>{order.order_number} · 입금할 금액 <span className={s.amount}>{won(order.price_krw)}</span> · 입금이 확인되면 교재를 받을 수 있습니다.</p>
            : <p>{order.order_number} · 전체 파일 수신 확인 {verified.length}회{latest ? ` · 최근 ${seoul(latest)}` : ''}</p>}
          <div className={s.inline}>
            <Link href={`/orders/${order.id}`}>{order.status === 'awaiting_payment' ? '입금 안내 보기' : `주문 상세${order.status === 'paid' ? ' · 교재 받기' : ''}`}</Link>
            <Link href={`/library/${order.id}/history`}>다운로드 내역</Link>
          </div>
        </article>;
      })}
      <SignOut />
    </div>
  </>;
}
