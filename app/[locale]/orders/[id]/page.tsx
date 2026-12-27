import { NoticeBody, NoticeVersion } from '@/components/notice-text';
import { noticeEffectiveLabel } from '@/lib/commerce/notices';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { reportTransfer, requestRefund } from '@/app/[locale]/orders/actions';
import { Download } from '@/components/download';
import { PaymentInstructions } from '@/components/payment-instructions';
import { PendingButton } from '@/components/pending-button';
import { SupportContact } from '@/components/seller-info';
import { Intro } from '@/components/storefront';
import { requireCustomer } from '@/lib/auth/session';
import { refundCopy, seoul, won } from '@/lib/catalog';
import { activeConsent } from '@/lib/commerce/consent';
import { cancelReasonText, deadlineKst, deadlineRule, paymentPhase, reportedRule, timeLeft } from '@/lib/commerce/deadline';
import { errorMessage } from '@/lib/commerce/errors';
import { currentRefund, customerRefundColumns, CUSTOMER_NOTE_MAX, refundReasonLabel, refundStateLabel, refundStateText, type CustomerRefund } from '@/lib/commerce/refunds';
import { isUuid } from '@/lib/commerce/labels';
import { emptySeller } from '@/lib/commerce/seller';
import { sellerInfo } from '@/lib/commerce/seller-server';
import type { AttemptRow, ConsentRecordRow, OrderPaymentRow, OrderRow } from '@/lib/commerce/types';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

type Row = OrderRow & { download_attempts: Pick<AttemptRow, 'state'>[]; consent_records: ConsentRecordRow[] };

export default async function Order({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; reported?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireCustomer(`/orders/${id}`);
  // RLS returns only the signed-in customer's own order (or nothing).
  const { data: order, error } = await supabase.from('orders')
    .select('*, download_attempts(state), consent_records(kind, document_id, recorded_at)').eq('id', id).maybeSingle<Row>();
  if (error) throw new Error(`Order query failed: ${error.message}`);
  if (!order) notFound();
  // The payment-destination snapshot of this order (RLS: own orders only). Orders placed before
  // bank-transfer checkout have none.
  const { data: payment, error: paymentError } = await supabase.from('order_payments')
    .select('order_id, account_id, bank_name, account_number, account_holder, amount_krw, depositor_name, created_at')
    .eq('order_id', id).maybeSingle<OrderPaymentRow>();
  if (paymentError) throw new Error(`Order payment query failed: ${paymentError.message}`);
  // Refund requests of this order (migration 16; RLS: own orders only, customer columns only), oldest first. Before the
  // migration the table does not exist: the page then shows the order status alone, as it did.
  const { data: refundData, error: refundError } = await supabase.from('refund_requests').select(customerRefundColumns)
    .eq('order_id', id).order('requested_at', { ascending: true }).overrideTypes<CustomerRefund[], { merge: false }>();
  if (refundError && !['PGRST205', '42P01'].includes(refundError.code)) throw new Error(`Refund query failed: ${refundError.message}`);
  const refunds = refundData ?? [];
  const refund = currentRefund(refunds);
  // The latest request explains the order while one is open, after completion, and after a rejection (until a new one).
  const showRefund = refund && (order.status === 'refund_requested' || order.status === 'refunded' || refund.state === 'rejected');
  const query = await searchParams;
  const verified = order.download_attempts.some((item) => item.state === 'receipt_verified');
  const problem = errorMessage(query.error);
  const downloadConsent = order.status === 'paid' ? await activeConsent(supabase, 'download') : null;
  const purchaseConsent = order.consent_records.find((record) => record.kind === 'purchase');
  // The exact purchase notice this order accepted (immutable once active; readable by the customer while active or
  // retired), so the terms agreed at ordering stay available on the order page even after a newer version.
  const { data: acceptedNotice } = purchaseConsent
    ? await supabase.from('consent_documents').select('id, title, body, activated_at').eq('id', purchaseConsent.document_id)
      .maybeSingle<{ id: string; title: string; body: string; activated_at: string | null }>()
    : { data: null };
  const acceptedLabel = noticeEffectiveLabel(acceptedNotice?.activated_at);
  const downloadConsents = order.consent_records.filter((record) => record.kind === 'download')
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
  // Current support contacts (Studio → 판매자·고객지원). The order's own snapshots above are never rewritten.
  const seller = await sellerInfo();
  const support = seller.known ? seller.values : emptySeller();
  const hasContact = !!(support.support_email || support.support_phone || support.support_hours);
  const contact = hasContact ? <SupportContact values={support} /> : null;
  // Migration 11: the stored deadline decides; `phase` only describes it (Asia/Seoul).
  const now = new Date();
  const phase = paymentPhase(order, now);
  const expiring = phase?.kind === 'expiring';
  const cancelledForPayment = order.status === 'cancelled' && (order.cancel_reason === 'payment_expired' || order.cancel_reason === 'no_deposit');
  return <><Intro label="주문 상세" title={order.title_snapshot} keepColours />
    <div className={s.stack}>
      {problem && <p className={s.note} role="alert">{problem}</p>}
      <div className={s.card}>
        <h2>{order.status === 'refund_requested' && refund && refund.state !== 'rejected' ? refundStateLabel[refund.state] : orderStatus[order.status]}</h2>
        <p style={{ overflowWrap: 'anywhere' }}>{order.order_number} · {seoul(order.created_at)} KST · {won(order.price_krw)}</p>
        {order.status === 'awaiting_payment' && !payment && <><p>이 주문에는 입금 안내가 없습니다. 송금하기 전에 운영자에게 문의해 주세요.</p>{contact}</>}
        {phase?.kind === 'open' && <p data-deadline="open"><strong>입금 기한 {deadlineKst(phase.due)}</strong> ({timeLeft(phase.due, now)}). {deadlineRule}</p>}
        {phase?.kind === 'reported' && <p data-deadline="reported">입금 기한 {deadlineKst(phase.due)}. {reportedRule}</p>}
        {phase?.kind === 'expiring' && <><p role="alert" data-deadline="expiring">입금 기한({deadlineKst(phase.due)})이 지나 이 주문은 곧 자동으로 취소됩니다. 이 주문으로는 입금하지 마세요. 이미 입금하셨다면 주문번호와 함께 문의해 주세요.</p>{contact}</>}
        {order.status === 'cancelled' && <p data-cancelled={order.cancel_reason ?? 'unknown'}>{(order.cancel_reason && cancelReasonText[order.cancel_reason]) || '취소된 주문입니다.'}
          {order.cancelled_at ? ` (${seoul(order.cancelled_at)} KST)` : ''} 이 주문으로는 입금하지 마세요.</p>}
        {cancelledForPayment && <><p>이미 입금하셨다면 주문번호와 함께 문의해 주세요. 운영자가 입금 내역을 확인한 뒤 주문을 다시 열거나 입금하신 금액을 돌려드립니다. 확인 전에는 다운로드가 열리지 않습니다.</p>{contact}</>}
        {order.status === 'refund_requested' && !refund && <p>새 다운로드는 중지됩니다. 환불 검토 결과는 운영자가 확인 후 안내합니다.</p>}
        {order.status === 'refunded' && <p data-refunded>환불이 완료된 주문입니다. 이 주문의 파일은 더 이상 받을 수 없으며, 주문·동의·수신 기록은 그대로 남습니다.</p>}
        {/* Customer wording: when the customer agreed and when that notice took effect. The stored version ids stay in the
            consent records and in data-consent-document; they are not customer text. */}
        {purchaseConsent && <p className={s.meta} data-consent-document={purchaseConsent.document_id}>구매 안내 동의 · {seoul(purchaseConsent.recorded_at)} KST</p>}
        {acceptedNotice && <details data-accepted-notice><summary className={s.meta}>주문할 때 확인한 구매 안내 보기{acceptedLabel && <> <span className={s.keep}>({acceptedLabel})</span></>}</summary>
          <div className={s.noticeDoc}><h3 className={s.noticeTitle}>{acceptedNotice.title}</h3><NoticeBody body={acceptedNotice.body} />
            <NoticeVersion notice={{ id: acceptedNotice.id, title: acceptedNotice.title, body: acceptedNotice.body, activatedAt: acceptedNotice.activated_at }} /></div></details>}
        {downloadConsents.length > 0 && <p className={s.meta} data-consent-document={downloadConsents.at(-1)!.document_id}>
          다운로드 안내 동의 {downloadConsents.length}회 · 최근 {seoul(downloadConsents.at(-1)!.recorded_at)} KST</p>}
      </div>
      {order.status === 'awaiting_payment' && payment && !expiring && <>
        <PaymentInstructions orderNumber={order.order_number} payment={payment} due={order.payment_due_at} />
        <section className={s.card} aria-labelledby="reported-title"><h2 id="reported-title">입금하셨나요?</h2>
          {order.transfer_reported_at
            ? <p role={query.reported === '1' ? 'status' : undefined}>{seoul(order.transfer_reported_at)} KST에 입금 알림을 받았습니다. 운영자가 실제 입금 내역을 확인하면 교재를 받을 수 있습니다. 알림만으로 입금이 확인되지는 않습니다.</p>
            : <><p>입금 후 알려 주시면 운영자가 확인할 때 참고합니다. 기한 안에 알려 주시면 확인이 끝날 때까지 자동 취소가 멈춥니다. 알림만으로 입금이 확인되거나 다운로드가 열리지는 않습니다.</p>
              <form action={reportTransfer.bind(null, order.id)}><PendingButton variant="default" pendingLabel="알리는 중…">입금했습니다</PendingButton></form></>}
          {support.confirmation_timing && <p className={s.meta}>입금 확인 안내: {support.confirmation_timing}</p>}
        </section>
      </>}
      {showRefund && <RefundStatus refund={refund} earlier={refunds.filter((row) => row.id !== refund.id)} />}
      {order.status === 'paid' && <section className={s.card}><h2>파일 받기</h2>
        <p className={s.meta} data-refund-state={verified ? 'restricted' : 'open'}>{verified
          ? '전체 파일 수신이 확인되어 단순 변심에 따른 환불은 제한됩니다. 파일이 열리지 않거나 안내와 다르면 아래에서 구제를 요청할 수 있습니다.'
          : '아직 전체 파일 수신이 확인되지 않았습니다. 그 전까지는 단순 변심으로도 환불을 요청할 수 있습니다. 받기에 실패하거나 중단된 시도는 수신 확인으로 세지 않습니다.'}</p>
        {downloadConsent
          ? <Download order={order.id} endpoint="/api/downloads" fileName={`coconenne-${order.order_number}.pdf`}
            consent={{ id: downloadConsent.id, title: downloadConsent.title, body: downloadConsent.body, activatedAt: downloadConsent.activated_at }} reportSaves />
          : <><p>다운로드 안내가 확정되지 않아 지금은 파일을 받을 수 없습니다. 운영자에게 문의해 주세요.</p>{contact}</>}
        <p className={s.meta}>{refundCopy}</p></section>}
      {order.status === 'awaiting_payment' && !expiring && <section className={s.card}>
        <h2>주문 취소</h2>
        <form action={requestRefund.bind(null, order.id)} className={s.inline}>
          <label htmlFor="reason">사유</label>
          <select id="reason" name="reason">
            <option value="change">단순 변심</option>
            <option value="remedy">안내와 다르거나 정상 제공되지 않음</option>
          </select>
          <PendingButton variant="default" pendingLabel="접수 중…">요청 접수</PendingButton>
        </form>
      </section>}
      {order.status === 'paid' && <section className={s.card} aria-labelledby="refund-request-title" data-refund-form>
        <h2 id="refund-request-title">환불 및 구제 요청</h2>
        <form action={requestRefund.bind(null, order.id)} className={s.refundForm}>
          <div className={s.refundField}>
            <label htmlFor="reason">사유</label>
            <select id="reason" name="reason" required defaultValue={verified ? 'remedy' : undefined}>
              {!verified && <option value="change">{refundReasonLabel.change}</option>}
              <option value="remedy">{refundReasonLabel.remedy}</option>
            </select>
            {verified && <p className={s.meta}>전체 파일 수신이 확인된 주문이라 단순 변심 사유는 선택할 수 없습니다.</p>}
          </div>
          <div className={s.refundField}>
            <label htmlFor="refund-note">설명 <span className={s.meta}>(선택, {CUSTOMER_NOTE_MAX}자 이내)</span></label>
            <textarea id="refund-note" name="note" rows={4} maxLength={CUSTOMER_NOTE_MAX}
              placeholder="파일이 열리지 않는 기기, 안내와 다른 부분 등 확인에 도움이 되는 내용을 적어 주세요." />
          </div>
          <div className={s.refundConfirm}>
            <p>요청하면 결과가 나올 때까지 <strong>이 주문의 새 다운로드가 중지</strong>됩니다. 이미 시작된 전송은 끝까지 진행되지만 수신 확인으로 기록되지 않습니다.
              운영자가 확인한 뒤 결과를 이 화면에 표시하며, 승인되면 결제 금액 전액({won(order.price_krw)} 기준, 결제 확인 금액)을 송금합니다. 요청이 거절되면 다시 받을 수 있습니다.</p>
            <label className={s.agree}><input type="checkbox" name="confirm" required /> 위 내용을 확인했고 환불을 요청합니다.</label>
          </div>
          <PendingButton variant="default" pendingLabel="요청하는 중…">환불 요청하기</PendingButton>
        </form>
      </section>}
      {hasContact && <section className={s.card} aria-labelledby="support-title" data-support-card><h2 id="support-title">문의</h2>
        <p className={s.meta}>주문번호 {order.order_number}를 함께 알려 주세요. 파일이 열리지 않거나 안내와 다르면 이곳으로 문의해 주세요.</p>{contact}</section>}
      <div className={s.inline}><Link href="/library">내 서재</Link><Link href={`/library/${order.id}/history`}>다운로드 내역</Link></div>
    </div>
  </>;
}

/** The latest refund request of the order, with earlier ones below. Shows only what the database stored. */
function RefundStatus({ refund, earlier }: { refund: CustomerRefund; earlier: CustomerRefund[] }) {
  return <section className={s.card} aria-labelledby="refund-status-title" data-refund-status={refund.state}>
    <h2 id="refund-status-title">{refundStateLabel[refund.state]}</h2>
    <p>{refundStateText[refund.state]}</p>
    <dl className={s.refundFacts}>
      <div><dt>요청</dt><dd>{seoul(refund.requested_at)} KST · {refundReasonLabel[refund.reason]}</dd></div>
      {refund.customer_note && <div><dt>남긴 설명</dt><dd className={s.refundText}>{refund.customer_note}</dd></div>}
      {refund.approved_at && <div><dt>승인</dt><dd>{seoul(refund.approved_at)} KST</dd></div>}
      {refund.state === 'rejected' && <div><dt>거절 사유</dt><dd className={s.refundText} data-rejection-reason>{refund.rejection_reason}</dd></div>}
      {refund.state === 'completed' && refund.completed_at && <>
        <div><dt>환불 금액</dt><dd data-refund-amount>{won(refund.amount_krw)}</dd></div>
        <div><dt>송금 시각</dt><dd data-refund-completed>{seoul(refund.completed_at)} KST</dd></div></>}
      {refund.state !== 'completed' && refund.state !== 'rejected' && <div><dt>환불 예정 금액</dt><dd>{won(refund.amount_krw)}</dd></div>}
    </dl>
    {earlier.length > 0 && <details data-refund-history><summary className={s.meta}>이전 요청 {earlier.length}건</summary>
      <ul className={s.refundHistory}>{earlier.map((row) => <li key={row.id}>
        {seoul(row.requested_at)} KST · {refundReasonLabel[row.reason]} · {refundStateLabel[row.state]}
        {row.rejection_reason && <> — <span className={s.refundText}>{row.rejection_reason}</span></>}</li>)}</ul></details>}
  </section>;
}
