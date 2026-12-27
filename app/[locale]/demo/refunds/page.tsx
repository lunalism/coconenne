import { notFound } from 'next/navigation';
import { RefundForm } from '@/components/refund-form';
import { RefundStatus } from '@/components/refund-status';
import { Intro } from '@/components/storefront';
import { refundStates, type CustomerRefund, type RefundState } from '@/lib/commerce/refunds';
import { demoEnabled } from '@/lib/demo/mode';
import { isLocale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

// Local review only (the /demo flag and loopback check): the customer's refund cards in every state and language,
// from invented data. The English and Japanese order pages do not exist yet; this shows their refund wording.
const at = (day: number) => new Date(Date.UTC(2026, 11, day, 3, 20)).toISOString();
const sample = (state: RefundState, note: string, rejection: string): CustomerRefund => ({
  id: `demo-${state}`, reason: state === 'rejected' ? 'remedy' : 'change', customer_note: note, state, amount_krw: 1500, requested_at: at(10),
  review_started_at: state === 'requested' ? null : at(11), approved_at: state === 'approved' || state === 'completed' ? at(12) : null,
  rejected_at: state === 'rejected' ? at(12) : null, rejection_reason: state === 'rejected' ? rejection : null, completed_at: state === 'completed' ? at(13) : null,
});
const words = {
  ko: ['다른 호를 주문하려 했습니다.', '파일에서 문제를 찾지 못했습니다. 사용한 기기를 알려 주시면 다시 확인하겠습니다.'],
  en: ['I meant to order a different issue.', 'We found no problem in the file. Tell us your device and we will check again.'],
  ja: ['別の号を注文するつもりでした。', 'ファイルに問題は見つかりませんでした。ご使用の端末をお知らせください。'],
};

export default async function RefundReview({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  if (!demoEnabled()) notFound();
  const { lang } = await searchParams;
  const locale = isLocale(lang) ? lang : 'ko';
  const [note, rejection] = words[locale];
  async function nothing() { 'use server'; }
  return <div lang={locale}><Intro label="Demo" title="Refund screens" />
    <div className={s.stack}>
      <RefundForm action={nothing} received={false} amount={1500} locale={locale} />
      {refundStates.map((state) => <RefundStatus key={state} refund={sample(state, note, rejection)} earlier={[]} locale={locale} />)}
    </div></div>;
}
