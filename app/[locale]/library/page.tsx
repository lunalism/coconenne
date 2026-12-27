import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AccountTabs } from '@/components/account-tabs';
import { KeepColours } from '@/components/ko-text';
import { ActionLink, Intro } from '@/components/storefront';
import { PolicyLinks } from '@/components/policy-links';
import { SignOut } from '@/components/sign-out';
import { requireCustomer } from '@/lib/auth/session';
import { seoul, won } from '@/lib/catalog';
import { cancelReasonLabel, deadlineKst, paymentPhase } from '@/lib/commerce/deadline';
import { currentRefund, refundStateLabel, type RefundState } from '@/lib/commerce/refunds';
import type { AttemptRow, OrderRow } from '@/lib/commerce/types';
import { orderStatusOf } from '@/lib/labels';
import { switchedOn } from '@/lib/site/switches';
import s from '@/app/site.module.css';

type Row = Pick<OrderRow, 'id' | 'order_number' | 'title_snapshot' | 'status' | 'created_at' | 'price_krw' | 'payment_due_at' | 'transfer_reported_at' | 'cancel_reason'>
  & Pick<OrderRow, 'payment_method'>
  & { download_attempts: Pick<AttemptRow, 'state' | 'received_at'>[] };

export default async function Library() {
  if (!switchedOn('library')) notFound();
  const { supabase, viewer } = await requireCustomer('/library');
  const { data, error } = await supabase.from('orders')
    // '*': payment_method exists only after migration 23.
    .select('*, download_attempts(state, received_at)')
    .order('created_at', { ascending: false })
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Library query failed: ${error.message}`);
  // A closed account sees nothing here (RLS). Say why instead of showing an empty library.
  if (data.length === 0 && (await supabase.rpc('account_closure_state')).data === 'access_ended') redirect('/account/closed?state=pending');
  // Refund requests (migration 16; RLS: own orders). Missing before the migration: the order status alone is shown.
  const { data: refundData, error: refundError } = await supabase.from('refund_requests').select('order_id, state, requested_at, completed_at, amount_krw')
    .overrideTypes<{ order_id: string; state: RefundState; requested_at: string; completed_at: string | null; amount_krw: number }[], { merge: false }>();
  if (refundError && !['PGRST205', '42P01'].includes(refundError.code)) throw new Error(`Refund query failed: ${refundError.message}`);
  return <><Intro label={viewer.name ?? viewer.email ?? '회원'} title="내 서재">결제 상태, 전체 파일 수신 횟수와 최근 수신 시각을 확인하세요.</Intro>
    <AccountTabs now="library" />
    <div className={s.stack}>
      {data.length === 0 && <div className={s.card}><p>서재에 표시할 주문이 없습니다.</p><ActionLink href="/books" light>교재 둘러보기</ActionLink></div>}
      {data.map((order) => {
        const verified = order.download_attempts.filter((entry) => entry.state === 'receipt_verified');
        const latest = verified.map(({ received_at }) => received_at ?? '').sort().at(-1);
        const phase = paymentPhase(order);
        const refund = currentRefund((refundData ?? []).filter((row) => row.order_id === order.id));
        const active = order.status === 'refund_requested' && refund && refund.state !== 'rejected' ? refund : null;
        const status = active ? refundStateLabel[active.state]
          : order.status === 'paid' && refund?.state === 'rejected' ? `${orderStatusOf(order)} · ${refundStateLabel.rejected}` : orderStatusOf(order);
        return <article key={order.id} className={s.card} data-library-order={order.status}>
          <div className={s.row}><h2><KeepColours text={order.title_snapshot} /></h2><p>{status}</p></div>
          {/* Grouped facts (session 54): one label per row; a time keeps its KST suffix on the same line. */}
          <dl className={s.libraryFacts}>
            <Fact label="주문번호">{order.order_number}</Fact>
            {order.status === 'awaiting_payment' && order.payment_method === 'card' && <>
              <Fact label="결제할 금액"><span className={s.amount}>{won(order.price_krw)}</span></Fact>
              <Fact label="결제 상태">결제가 확인되면 바로 파일을 받을 수 있습니다.</Fact></>}
            {order.status === 'awaiting_payment' && order.payment_method !== 'card' && <>
              <Fact label="입금할 금액"><span className={s.amount}>{won(order.price_krw)}</span></Fact>
              {phase?.kind === 'open' ? <Fact label="입금 기한" deadline="open"><Kst text={deadlineKst(phase.due)} />까지 입금해 주세요. 기한이 지나면 자동으로 취소됩니다.</Fact>
                : phase?.kind === 'reported' ? <Fact label="입금 상태" deadline="reported">입금 알림을 받아 운영자 확인을 기다리는 중입니다.</Fact>
                : phase ? <Fact label="입금 상태" deadline={phase.kind}>입금 기한이 지나 곧 자동으로 취소됩니다. 입금하지 마세요.</Fact>
                : <Fact label="입금 상태" deadline="none">입금이 확인되면 파일을 받을 수 있습니다.</Fact>}
            </>}
            {order.status === 'cancelled' && <Fact label="취소">{order.cancel_reason ? cancelReasonLabel[order.cancel_reason] : '취소'}</Fact>}
            {(order.status === 'paid' || order.status === 'refund_requested' || order.status === 'refunded') && <Fact label="파일 수신">
              {verified.length}회{latest && <> · <Kst text={`${seoul(latest)} KST`} /></>}</Fact>}
            {order.status === 'refund_requested' && <Fact label="환불 요청">
              {active && <Kst text={`${seoul(active.requested_at)} KST`} />}<span className={s.factNote}>처리하는 동안 새 다운로드는 중지됩니다.</span></Fact>}
            {order.status === 'refunded' && refund?.completed_at && <Fact label="환불 완료">
              <span className={s.amount}>{won(refund.amount_krw)}</span> · <Kst text={`${seoul(refund.completed_at)} KST`} /></Fact>}
          </dl>
          <div className={s.inline}>
            <Link href={`/orders/${order.id}`}>{order.status === 'awaiting_payment' ? (order.payment_method === 'card' ? '결제 이어서 하기' : '입금 안내 보기') : `주문 상세${order.status === 'paid' ? ' · 파일 받기' : ''}`}</Link>
            <Link href={`/library/${order.id}/history`}>다운로드 내역</Link>
          </div>
        </article>;
      })}
      <PolicyLinks locale="ko" show={['refund', 'license', 'privacy']} />
      <SignOut />
    </div>
  </>;
}

/** One labelled row of an order card. */
function Fact({ label, deadline, children }: { label: string; deadline?: string; children: ReactNode }) {
  return <div data-library-deadline={deadline}><dt>{label}</dt><dd>{children}</dd></div>;
}

/**
 * A date and time with its KST suffix: one unit that moves to the next line whole when it fits there, and on the
 * narrowest screens breaks only between the date and the time ("오전 9:15 KST" always stays together).
 */
function Kst({ text }: { text: string }) {
  return <span className={s.keepLine}>{text.replace(/ KST$/, '\u00a0KST').replace(/(오전|오후) /, '$1\u00a0')}</span>;
}
