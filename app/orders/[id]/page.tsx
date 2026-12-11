import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requestRefund } from '@/app/orders/actions';
import { Download } from '@/components/download';
import { PendingButton } from '@/components/pending-button';
import { Intro } from '@/components/storefront';
import { requireCustomer } from '@/lib/auth/session';
import { refundCopy, seoul, won } from '@/lib/catalog';
import { activeConsent } from '@/lib/commerce/consent';
import { errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import type { AttemptRow, ConsentRecordRow, OrderRow } from '@/lib/commerce/types';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

type Row = OrderRow & { download_attempts: Pick<AttemptRow, 'state'>[]; consent_records: ConsentRecordRow[] };

export default async function Order({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireCustomer(`/orders/${id}`);
  // RLS returns only the signed-in customer's own order (or nothing).
  const { data: order, error } = await supabase.from('orders')
    .select('*, download_attempts(state), consent_records(kind, document_id, recorded_at)').eq('id', id).maybeSingle<Row>();
  if (error) throw new Error(`Order query failed: ${error.message}`);
  if (!order) notFound();
  const verified = order.download_attempts.some((item) => item.state === 'receipt_verified');
  const problem = errorMessage((await searchParams).error);
  const downloadConsent = order.status === 'paid' ? await activeConsent(supabase, 'download') : null;
  const purchaseConsent = order.consent_records.find((record) => record.kind === 'purchase');
  const downloadConsents = order.consent_records.filter((record) => record.kind === 'download')
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
  return <><Intro label="주문 상세" title={order.title_snapshot} />
    <div className={s.stack}>
      {problem && <p className={s.note} role="alert">{problem}</p>}
      <div className={s.card}>
        <h2>{orderStatus[order.status]}</h2>
        <p style={{ overflowWrap: 'anywhere' }}>{order.order_number} · {seoul(order.created_at)} KST · {won(order.price_krw)}</p>
        {order.status === 'awaiting_payment' && <p>입금 안내는 운영자가 판매 정보를 확정한 뒤 이 화면에 표시됩니다. 안내가 표시되기 전에는 송금하지 마세요.</p>}
        {order.status === 'refund_requested' && <p>새 다운로드는 중지됩니다. 환불 검토 결과는 운영자가 확인 후 안내합니다.</p>}
        {purchaseConsent && <p className={s.meta}>구매 안내 동의: 버전 {purchaseConsent.document_id} · {seoul(purchaseConsent.recorded_at)} KST</p>}
        {downloadConsents.length > 0 && <p className={s.meta}>다운로드 안내 동의 {downloadConsents.length}회 · 최근 버전 {downloadConsents.at(-1)!.document_id}</p>}
      </div>
      {order.status === 'paid' && <section className={s.card}><h2>교재 받기</h2>
        {downloadConsent
          ? <Download order={order.id} endpoint="/api/downloads" fileName={`coconenne-${order.order_number}.pdf`}
            consent={{ id: downloadConsent.id, title: downloadConsent.title, body: downloadConsent.body }} />
          : <p>다운로드 안내가 확정되지 않아 지금은 파일을 받을 수 없습니다. 운영자에게 문의해 주세요.</p>}
        <p className={s.meta}>{refundCopy}</p></section>}
      {(order.status === 'awaiting_payment' || order.status === 'paid') && <section className={s.card}>
        <h2>{order.status === 'awaiting_payment' ? '주문 취소' : '환불 및 구제 요청'}</h2>
        <form action={requestRefund.bind(null, order.id)} className={s.inline}>
          <label htmlFor="reason">사유</label>
          <select id="reason" name="reason">
            {!verified && <option value="change">단순 변심</option>}
            <option value="remedy">안내와 다르거나 정상 제공되지 않음</option>
          </select>
          <PendingButton variant="default" pendingLabel="접수 중…">요청 접수</PendingButton>
        </form>
      </section>}
      <div className={s.inline}><Link href="/library">내 서재</Link><Link href={`/library/${order.id}/history`}>다운로드 내역</Link></div>
    </div>
  </>;
}
