import { Button } from '@mantine/core';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requestRefund } from '@/app/[locale]/demo/actions';
import { Download } from '@/components/download';
import { ErrorNote, Intro } from '@/components/storefront';
import { refundCopy, seoul, won } from '@/lib/catalog';
import { findDemoBook as findBook } from '@/lib/demo/catalog';
import { orderStatus } from '@/lib/labels';
import { requireProfile } from '@/lib/demo/session';
import { DemoError, store } from '@/lib/demo/store';
import s from '@/app/site.module.css';

export default async function Order({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const profile = await requireProfile();
  const { id } = await params;
  const order = (() => {
    try { return store().customerOrder(id, profile); }
    catch (error) { if (error instanceof DemoError) notFound(); throw error; }
  })();
  const verified = store().history(id, profile).some((item) => item.state === 'receipt_verified');
  return <><Intro label="합성 주문" title={findBook(order.slug)?.title ?? '주문 상세'} />
    <div className={s.stack}>
      <ErrorNote error={(await searchParams).error} />
      <div className={s.card}>
        <h2>{orderStatus[order.status]}</h2>
        <p style={{ overflowWrap: 'anywhere' }}>{id} · {seoul(order.created)} KST · {won(order.price)}</p>
        {order.status === 'awaiting_payment' && <p>운영자 화면의 가상 입금 확인을 기다리고 있습니다. 송금하지 마세요.</p>}
        {order.status === 'refund_requested' && <p>새 다운로드는 중지됩니다. 데모에서 실제 환불 송금은 이루어지지 않습니다.</p>}
      </div>
      {order.status === 'paid' && <section className={s.card}><h2>교재 받기</h2><p>{refundCopy}</p><Download order={id} endpoint="/api/demo/receipt" fileName="coconenne-demo-workbook.pdf" /></section>}
      {(order.status === 'awaiting_payment' || order.status === 'paid') && <section className={s.card}>
        <h2>{order.status === 'awaiting_payment' ? '주문 취소' : '환불 및 구제 요청'}</h2>
        <form action={requestRefund.bind(null, id)} className={s.inline}>
          <label htmlFor="reason">사유</label>
          <select id="reason" name="reason">
            {!verified && <option value="change">단순 변심</option>}
            <option value="remedy">안내와 다르거나 정상 제공되지 않음</option>
          </select>
          <Button type="submit" variant="default">데모 요청 접수</Button>
        </form>
      </section>}
      <div className={s.inline}><Link href="/demo/library">내 서재</Link><Link href={`/demo/library/${id}/history`}>다운로드 내역</Link></div>
    </div>
  </>;
}
