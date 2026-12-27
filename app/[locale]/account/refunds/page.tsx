import { notFound } from 'next/navigation';
import Link from 'next/link';
import { AccountTabs } from '@/components/account-tabs';
import { KeepColours } from '@/components/ko-text';
import { PolicyLinks } from '@/components/policy-links';
import { Intro } from '@/components/storefront';
import { requireCustomer } from '@/lib/auth/session';
import { seoul, won } from '@/lib/catalog';
import { refundReasonLabel, refundStateLabel, type RefundReason, type RefundState } from '@/lib/commerce/refunds';
import s from '@/app/site.module.css';
import { switchedOn } from '@/lib/site/switches';

export const metadata = { title: '환불 내역' };

type Row = { id: string; order_id: string; state: RefundState; reason: RefundReason; amount_krw: number; requested_at: string; completed_at: string | null };

export default async function Refunds() {
  if (!switchedOn('member_login')) notFound();
  const { supabase } = await requireCustomer('/account/refunds');
  const [refunds, orders] = await Promise.all([
    // RLS: the customer's own requests and orders only.
    supabase.from('refund_requests').select('id, order_id, state, reason, amount_krw, requested_at, completed_at').order('requested_at', { ascending: false })
      .overrideTypes<Row[], { merge: false }>(),
    supabase.from('orders').select('id, order_number, title_snapshot').overrideTypes<{ id: string; order_number: string; title_snapshot: string }[], { merge: false }>(),
  ]);
  if (refunds.error && !['PGRST205', '42P01'].includes(refunds.error.code)) throw new Error(`Refund list query failed: ${refunds.error.message}`);
  const titles = new Map((orders.data ?? []).map((order) => [order.id, order]));
  const rows = refunds.data ?? [];
  return <><Intro label="내 계정" title="환불 내역">요청한 환불의 진행 상태를 확인하세요.</Intro>
    <AccountTabs now="refunds" />
    <div className={s.stack}>
      {rows.length === 0 && <div className={s.card}><p>요청한 환불이 없습니다. 환불은 내 서재의 주문 상세에서 요청할 수 있습니다.</p><Link href="/library">내 서재로 가기</Link></div>}
      {rows.map((row) => <article key={row.id} className={s.card} data-refund={row.state}>
        <div className={s.row}><h2><KeepColours text={titles.get(row.order_id)?.title_snapshot ?? '주문'} /></h2><p>{refundStateLabel[row.state]}</p></div>
        <dl className={s.libraryFacts}>
          <div><dt>주문번호</dt><dd>{titles.get(row.order_id)?.order_number ?? '확인할 수 없음'}</dd></div>
          <div><dt>금액</dt><dd>{won(row.amount_krw)}</dd></div>
          <div><dt>사유</dt><dd>{refundReasonLabel[row.reason]}</dd></div>
          <div><dt>요청</dt><dd>{seoul(row.requested_at)} KST</dd></div>
          {row.completed_at && <div><dt>송금</dt><dd>{seoul(row.completed_at)} KST</dd></div>}
        </dl>
        <Link href={`/orders/${row.order_id}`}>주문 상세</Link>
      </article>)}
      <PolicyLinks locale="ko" show={['refund']} />
    </div>
  </>;
}
