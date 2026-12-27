'use client';

import { useId, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { priceIn } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/config';
import { paymentCopy } from '@/lib/i18n/messages/payment';
import { refundCopyIn } from '@/lib/i18n/messages/refund';
import { CUSTOMER_NOTE_MAX, type RefundReason } from '@/lib/commerce/refunds';
import s from '@/app/site.module.css';

/**
 * “환불 요청하기” for a paid order. The server action and public.request_refund decide everything; the form only offers
 * the reasons the order still allows (`received`: a complete file was verified, so a change of mind is no longer one)
 * and adapts the hint to the chosen reason. Works without JavaScript, apart from that hint.
 */
export function RefundForm({ action, received, amount, locale = 'ko', card = false }: {
  action: (form: FormData) => void | Promise<void>; received: boolean; amount: number; locale?: Locale;
  /** Paid by card or wallet: the money goes back the same way, not by transfer. */
  card?: boolean;
}) {
  const t = refundCopyIn[locale];
  const [reason, setReason] = useState<RefundReason>(received ? 'remedy' : 'change');
  const hint = useId();
  return <section className={s.card} aria-labelledby="refund-request-title" data-refund-form>
    <h2 id="refund-request-title">{t.formTitle}</h2>
    <form action={action} className={s.refundForm}>
      <div className={s.refundField}>
        <label htmlFor="reason">{t.reasonField}</label>
        <select id="reason" name="reason" required value={reason} onChange={(event) => setReason(event.currentTarget.value === 'change' ? 'change' : 'remedy')}
          aria-describedby={received ? hint : undefined}>
          {!received && <option value="change">{t.reason.change}</option>}
          <option value="remedy">{t.reason.remedy}</option>
        </select>
        {received && <p id={hint} className={s.meta}>{card ? paymentCopy[locale].restricted : t.restricted}</p>}
      </div>
      <div className={s.refundField}>
        <label htmlFor="refund-note">{t.noteField} <span className={s.meta}>{t.optional(CUSTOMER_NOTE_MAX)}</span></label>
        <textarea id="refund-note" name="note" rows={4} maxLength={CUSTOMER_NOTE_MAX} placeholder={t.placeholder[reason]} />
      </div>
      <div className={s.refundConfirm}>
        <p><strong>{t.pause}</strong>{t.pauseAfter} {card ? paymentCopy[locale].approvedIf(priceIn(locale, amount)) : t.outcome(priceIn(locale, amount))}</p>
        <details className={s.refundMore}><summary>{t.detailTitle}</summary><ul>{(card ? t.detail.slice(0, 2) : t.detail).map((line) => <li key={line}>{line}</li>)}</ul></details>
        <label className={s.agree}><input type="checkbox" name="confirm" required /> {t.confirm}</label>
      </div>
      <PendingButton variant="default" pendingLabel={t.pending}>{t.submit}</PendingButton>
    </form>
  </section>;
}
