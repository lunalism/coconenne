'use client';

import { useId, useState, type ReactNode } from 'react';
import { PurchaseNotice, type NoticeText } from '@/components/notice-text';
import { PendingButton } from '@/components/pending-button';
import { noticeKindInfo } from '@/lib/commerce/notices';
import type { Locale } from '@/lib/i18n/config';
import { paymentCopy } from '@/lib/i18n/messages/payment';
import s from '@/app/site.module.css';

/** How to pay: card or wallet, or bank transfer. One choice, then only that way's form. Without script both forms show. */
export function PaymentChoice({ card, bank, soon = false, locale = 'ko' }: { card: ReactNode | null; bank: ReactNode; soon?: boolean; locale?: Locale }) {
  const t = paymentCopy[locale], [chosen, setChosen] = useState<'card' | 'bank'>('card'), name = useId();
  if (!card) return <>{soon && <p className={s.meta} data-pending="card_payment">{t.card} {t.soon}</p>}{bank}</>;
  const option = (key: 'card' | 'bank', title: string, hint: string) => <label className={s.payOption} data-chosen={chosen === key || undefined}>
    <input type="radio" name={name} checked={chosen === key} onChange={() => setChosen(key)} /><span><strong>{title}</strong><span className={s.meta}>{hint}</span></span></label>;
  return <div className={s.stack} data-payment-choice={chosen}>
    <fieldset className={s.payOptions}><legend>{t.method}</legend>{option('card', t.card, t.cardHint)}{option('bank', t.bank, t.bankHint)}</fieldset>
    <div hidden={chosen !== 'card'}>{card}</div><div hidden={chosen !== 'bank'}>{bank}</div>
  </div>;
}

/** The order form for a card payment: everything a customer must know before paying, the notice and the agreement. */
export function CardOrderForm({ action, title, price, priceLabel, consent, refundDays, test, policies, locale = 'ko' }: { action: (form: FormData) => Promise<void>; title: string; price: number; priceLabel: string;
  consent: NoticeText; refundDays: number; test: boolean; policies?: ReactNode; locale?: Locale }) {
  const t = paymentCopy[locale];
  return <form action={action} className={s.checkout} aria-labelledby="card-checkout-title" autoComplete="off" data-card-form>
    <h3 id="card-checkout-title">{t.title}</h3>
    {test && <p className={s.note} data-test-payment>{t.test}</p>}
    <dl className={s.summary}>
      <div><dt>{t.product}</dt><dd>{title}</dd></div>
      <div><dt>{t.amount}</dt><dd className={s.amount}>{priceLabel} <span className={s.meta}>({t.included})</span></dd></div>
      <div><dt>{t.delivery}</dt><dd>{t.deliveryText}</dd></div>
      <div><dt>{t.refund}</dt><dd>{t.refundText(refundDays)}</dd></div>
      <div><dt>{t.seller}</dt><dd>{t.sellerName}</dd></div>
    </dl>
    <input type="hidden" name="expectedPrice" value={price} /><input type="hidden" name="consentDocument" value={consent.id} /><input type="hidden" name="locale" value={locale} />
    <PurchaseNotice notice={consent} />
    {policies}
    <label className={s.agree}><input type="checkbox" name="agree" required /> {noticeKindInfo.purchase.agree}</label>
    <div><PendingButton pendingLabel={t.opening}>{t.pay(priceLabel)}</PendingButton></div>
  </form>;
}
