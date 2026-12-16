import { Button } from '@mantine/core';
import Link from 'next/link';
import { logout } from '@/app/[locale]/demo/actions';
import { ActionLink, Intro } from '@/components/storefront';
import { requireProfile } from '@/lib/demo/session';
import { store } from '@/lib/demo/store';
import { seoul } from '@/lib/catalog';
import { findDemoBook as findBook } from '@/lib/demo/catalog';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

export default async function Library() {
  const profile = await requireProfile();
  const orders = store().customerOrders(profile);
  return <><Intro label={profile.name} title="내 서재">입금 상태, 전체 파일 수신 횟수와 최근 수신 시각을 확인하세요.</Intro>
    <div className={s.stack}>
      {orders.length === 0 && <div className={s.card}><p>서재에 표시할 주문이 없습니다.</p><ActionLink href="/demo/books" light>데모 교재 둘러보기</ActionLink></div>}
      {orders.map((order) => {
        const history = store().history(order.id, profile).filter((entry) => entry.state === 'receipt_verified');
        const latest = history.map(({ received }) => received ?? '').sort().at(-1);
        return <article key={order.id} className={s.card}>
          <div className={s.row}><h2>{findBook(order.slug)?.title}</h2><p>{orderStatus[order.status]}</p></div>
          <p>전체 파일 수신 확인 {history.length}회{latest ? ` · 최근 ${seoul(latest)}` : ''}</p>
          <div className={s.inline}>
            <Link href={`/demo/orders/${order.id}`}>주문 상세{order.status === 'paid' && ' · 교재 받기'}</Link>
            <Link href={`/demo/library/${order.id}/history`}>다운로드 내역</Link>
          </div>
        </article>;
      })}
      <form action={logout}><Button type="submit" variant="default">로그아웃</Button></form>
    </div>
  </>;
}
