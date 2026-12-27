'use client';

import { Button, Radio, TextInput } from '@mantine/core';
import { useState } from 'react';
import { KeepColours } from '@/components/ko-text';
import { NoticeBody, NoticeVersion, PurchaseNotice, type NoticeText } from '@/components/notice-text';
import { noticeBlocks, noticeKindInfo } from '@/lib/commerce/notices';
import { deadlineRule } from '@/lib/commerce/deadline';
import { PendingButton } from '@/components/pending-button';
import s from '@/app/site.module.css';

type Props = {
  action: (form: FormData) => void | Promise<void>;
  title: string;
  price: number;
  priceLabel: string;
  accounts: { id: string; bank_name: string }[];
  consent: NoticeText;
  /**
   * 'inline' (default): the workbook form on the product page, unchanged. 'page': the diary checkout page (DEC-075),
   * which shows the notice as its own outline plus the scrollable full text, and turns off form restoration so a
   * reload never brings back an agreement.
   */
  layout?: 'inline' | 'page';
  /** The key refund condition and the policy links, shown right above the agreement. */
  policies?: React.ReactNode;
};

/**
 * Bank-transfer order form (DEC-052): the workbook, the exact price, the bank to pay into and the
 * depositor name, shown before submitting. Only bank names are listed here; the account number and
 * payee appear on the customer's own order once it exists. The price the customer saw is sent along
 * and the database refuses the order if it changed (CN_PRICE_CHANGED). One pending submit.
 */
export function CheckoutForm({ action, title, price, priceLabel, accounts, consent, layout = 'inline', policies }: Props) {
  const page = layout === 'page';
  return <form action={action} className={s.checkout} aria-labelledby="checkout-title" autoComplete={page ? 'off' : undefined}
    data-consent-version={consent.id}>
    {/* On the checkout page the product summary and the transfer/deadline note sit above the form, once; the form
        itself starts with the bank and depositor. Inline (workbooks) keeps its own summary. */}
    <h3 id="checkout-title">{page ? '입금 정보' : '계좌이체로 주문'}</h3>
    {!page && <dl className={s.summary}>
      <div><dt>상품</dt><dd><KeepColours text={title} /></dd></div>
      <div><dt>결제 금액</dt><dd className={s.amount}>{priceLabel}</dd></div>
      <div><dt>결제 방법</dt><dd>계좌이체 (운영자가 입금을 확인한 뒤 다운로드가 열립니다)</dd></div>
      <div><dt>입금 기한</dt><dd data-deadline-rule>{deadlineRule}</dd></div>
    </dl>}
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
    {page ? <PurchaseNoticeOutline notice={consent} /> : <PurchaseNotice notice={consent} />}
    {policies}
    <label className={s.agree}><input type="checkbox" name="agree" required /> {noticeKindInfo.purchase.agree}</label>
    <div><PendingButton pendingLabel="주문 처리 중…">{priceLabel} 주문하기</PendingButton></div>
  </form>;
}

/**
 * The active purchase notice on the checkout page: its title, the list of its own section headings (taken from the
 * stored text, never rewritten), and the complete stored text in a keyboard-scrollable region that can be expanded in
 * place. Nothing is summarised in other words; the form submits the exact version id with the agreement.
 */
function PurchaseNoticeOutline({ notice }: { notice: NoticeText }) {
  const [expanded, setExpanded] = useState(false);
  const headings = noticeBlocks(notice.body).flatMap((block) => (block.type === 'heading' ? [block.text] : []));
  return <section className={s.noticeDoc} aria-labelledby="purchase-consent" data-customer-notice="purchase" data-notice-layout="outline">
    <h4 id="purchase-consent" className={s.noticeTitle}>{notice.title}</h4>
    <p className={s.meta}>주문하기 전에 아래 전문을 읽어 주세요. 이 안내가 주문에 적용되며, 동의한 안내 버전이 주문과 함께 기록됩니다.</p>
    {headings.length > 0 && <div className={s.noticeOutline}>
      <p id="purchase-notice-outline">안내에 담긴 항목</p>
      <ol aria-labelledby="purchase-notice-outline">{headings.map((heading, index) => <li key={index}>{heading}</li>)}</ol>
    </div>}
    <div className={s.noticeScroll} data-expanded={expanded || undefined} role="region" aria-label={`${notice.title} 전문`} tabIndex={0} data-notice-full>
      <NoticeBody body={notice.body} />
    </div>
    <div><Button type="button" size="xs" variant="default" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
      {expanded ? '전문 줄여 보기' : '전문 모두 펼치기'}
    </Button></div>
    <NoticeVersion notice={notice} />
  </section>;
}
