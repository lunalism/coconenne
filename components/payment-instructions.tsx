import { CopyButton } from '@/components/copy-button';
import { won } from '@/lib/catalog';
import { deadlineKst, deadlineRule } from '@/lib/commerce/deadline';
import type { OrderPaymentRow } from '@/lib/commerce/types';
import s from '@/app/site.module.css';

/**
 * The payment destination stored with the order (public.order_payments): what the customer saw when
 * ordering, unchanged by later account edits. `due` is the order's stored payment deadline (migration 11),
 * shown in Asia/Seoul; without it (database before migration 11) no deadline is stated.
 */
export function PaymentInstructions({ orderNumber, payment, due }: { orderNumber: string; payment: OrderPaymentRow; due?: string | null }) {
  const rows: [string, string, string | null][] = [
    ['입금 금액', won(payment.amount_krw), String(payment.amount_krw)],
    ['은행', payment.bank_name, null],
    ['계좌번호', payment.account_number, payment.account_number],
    ['예금주', payment.account_holder, null],
    ['입금자명', payment.depositor_name, null],
    ['주문번호', orderNumber, orderNumber],
    ...(due ? [['입금 기한', deadlineKst(due), null] as [string, string, null]] : []),
  ];
  return <section className={s.card} aria-labelledby="payment-title">
    <h2 id="payment-title">입금 안내</h2>
    <dl className={s.payment}>
      {rows.map(([term, shown, copy]) => <div key={term}>
        <dt>{term}</dt>
        <dd><span className={term === '입금 금액' ? s.amount : term === '계좌번호' ? s.accountNumber : undefined}>{shown}</span>
          {copy && <CopyButton value={copy} label={term} />}</dd>
      </div>)}
    </dl>
    <ul className={s.plainList}>
      {due && <li>{deadlineRule}</li>}
      <li>정확히 {won(payment.amount_krw)}을 입금자명 <strong>{payment.depositor_name}</strong>(으)로 보내 주세요. 금액이나 이름이 다르면 확인이 늦어질 수 있습니다.</li>
      <li>운영자가 실제 입금 내역을 확인하면 주문 상태가 ‘입금 확인’으로 바뀌고, 이 화면과 내 서재에서 교재를 받을 수 있습니다.</li>
      <li>이 안내는 주문할 때 저장된 내용이며, 이후 계좌 설정이 바뀌어도 이 주문에는 그대로 유지됩니다.</li>
    </ul>
  </section>;
}
