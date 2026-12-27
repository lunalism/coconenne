import { priceIn } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/config';
import { refundCopyIn } from '@/lib/i18n/messages/refund';
import { paymentCopy } from '@/lib/i18n/messages/payment';
import type { CustomerRefund } from '@/lib/commerce/refunds';
import s from '@/app/site.module.css';

/** The latest refund request of the order, with earlier ones below. Shows only what the database stored. */
export function RefundStatus({ refund, earlier, locale = 'ko', card = false }: { refund: CustomerRefund; earlier: CustomerRefund[]; locale?: Locale; card?: boolean }) {
  const t = refundCopyIn[locale];
  const at = (value: string) => `${new Intl.DateTimeFormat(t.intl, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(value))} KST`;
  return <section className={s.card} aria-labelledby="refund-status-title" data-refund-status={refund.state}>
    <p className={s.meta}>{t.progress}</p>
    <h2 id="refund-status-title">{t.state[refund.state]}</h2>
    <p>{card && (refund.state === 'approved' || refund.state === 'completed') ? paymentCopy[locale][refund.state] : t.stateText[refund.state]}</p>
    <dl className={s.refundFacts}>
      <div><dt>{t.requestedAt}</dt><dd>{at(refund.requested_at)} · {t.reason[refund.reason]}</dd></div>
      {refund.customer_note && <div><dt>{t.note}</dt><dd className={s.refundText}>{refund.customer_note}</dd></div>}
      {refund.approved_at && <div><dt>{t.approvedAt}</dt><dd>{at(refund.approved_at)}</dd></div>}
      {refund.state === 'rejected' && <div><dt>{t.rejection}</dt><dd className={s.refundText} data-rejection-reason>{refund.rejection_reason}</dd></div>}
      {refund.state === 'completed' && refund.completed_at && <>
        <div><dt>{t.amount}</dt><dd data-refund-amount>{priceIn(locale, refund.amount_krw)}</dd></div>
        <div><dt>{card ? paymentCopy[locale].refundedAt : t.transferredAt}</dt><dd data-refund-completed>{at(refund.completed_at)}</dd></div></>}
      {refund.state !== 'completed' && refund.state !== 'rejected' && <div><dt>{t.amountDue}</dt><dd>{priceIn(locale, refund.amount_krw)}</dd></div>}
    </dl>
    {earlier.length > 0 && <details data-refund-history><summary className={s.meta}>{t.earlier(earlier.length)}</summary>
      <ul className={s.refundHistory}>{earlier.map((row) => <li key={row.id}>
        {at(row.requested_at)} · {t.reason[row.reason]} · {t.state[row.state]}
        {row.rejection_reason && <> — <span className={s.refundText}>{row.rejection_reason}</span></>}</li>)}</ul></details>}
  </section>;
}
