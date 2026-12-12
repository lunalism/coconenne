'use client';

import { Radio, TextInput } from '@mantine/core';
import { PurchaseNotice } from '@/components/notice-text';
import { noticeKindInfo } from '@/lib/commerce/notices';
import { deadlineRule } from '@/lib/commerce/deadline';
import { PendingButton } from '@/components/pending-button';
import s from '@/app/site.module.css';

type Props = {
  action: (form: FormData) => void | Promise<void>;
  title: string;
  price: number;
  priceLabel: string;
  accounts: { id: string; bank_name: string }[];
  consent: { id: string; title: string; body: string };
};

/**
 * Bank-transfer order form (DEC-052): the workbook, the exact price, the bank to pay into and the
 * depositor name, shown before submitting. Only bank names are listed here; the account number and
 * payee appear on the customer's own order once it exists. The price the customer saw is sent along
 * and the database refuses the order if it changed (CN_PRICE_CHANGED). One pending submit.
 */
export function CheckoutForm({ action, title, price, priceLabel, accounts, consent }: Props) {
  return <form action={action} className={s.checkout} aria-labelledby="checkout-title">
    <h3 id="checkout-title">계좌이체로 주문</h3>
    <dl className={s.summary}>
      <div><dt>상품</dt><dd>{title}</dd></div>
      <div><dt>결제 금액</dt><dd className={s.amount}>{priceLabel}</dd></div>
      <div><dt>결제 방법</dt><dd>계좌이체 (운영자가 입금을 확인한 뒤 다운로드가 열립니다)</dd></div>
      <div><dt>입금 기한</dt><dd data-deadline-rule>{deadlineRule}</dd></div>
    </dl>
    <input type="hidden" name="expectedPrice" value={price} />
    <input type="hidden" name="consentDocument" value={consent.id} />
    <Radio.Group name="account" label="입금할 은행" required defaultValue={accounts.length === 1 ? accounts[0].id : undefined}
      description="주문 후 이 은행의 계좌번호와 예금주가 주문 화면에 표시됩니다.">
      <div className={s.choiceList}>
        {accounts.map((account) => <Radio key={account.id} value={account.id} label={account.bank_name} />)}
      </div>
    </Radio.Group>
    <TextInput name="depositor" label="입금자명" required maxLength={40} autoComplete="name"
      description="통장에 찍힐 이름입니다. 주문자 이름과 다르면 실제로 보낼 이름을 적어 주세요." />
    <PurchaseNotice notice={consent} />
    <label className={s.agree}><input type="checkbox" name="agree" required /> {noticeKindInfo.purchase.agree(consent.id)}</label>
    <div><PendingButton pendingLabel="주문 처리 중…">{priceLabel} 주문하기</PendingButton></div>
  </form>;
}
