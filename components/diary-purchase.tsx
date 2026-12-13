import { BuyButton } from '@/components/buy-button';
import { SaleClosed, currentSellerCard } from '@/components/purchase';
import { won } from '@/lib/catalog';
import { purchaseState } from '@/lib/commerce/purchase-state';
import { checkoutPath } from '@/lib/commerce/readiness';
import s from '@/app/site.module.css';

/**
 * Price and “구매하기” for a diary (DEC-075). Readiness is decided exactly as for the inline order form (purchaseState);
 * the bank choice, depositor name, purchase notice and order submission live on the checkout page of this SKU.
 * Seller and support details stay next to it.
 */
export async function DiaryPurchase({ slug }: { slug: string }) {
  const state = await purchaseState(slug);
  if (!state.open) return <SaleClosed reason={state.reason} />;
  const sellerCard = await currentSellerCard();
  return <><section className={s.card} aria-labelledby="buy-title" data-diary-buy>
    <h3 id="buy-title">구매</h3>
    <dl className={s.summary}>
      <div><dt>결제 금액</dt><dd className={s.amount}>{won(state.price)}</dd></div>
      <div><dt>결제 방법</dt><dd>계좌이체 · 운영자가 입금을 확인하면 내 서재에서 PDF를 받습니다</dd></div>
    </dl>
    <div className={s.buyRow}><BuyButton href={checkoutPath(slug)} label="구매하기" /></div>
    <p className={s.meta}>{state.session
      ? '주문서에서 입금 은행과 입금자명, 구매 안내를 확인한 뒤 주문합니다. 이 버튼만으로는 주문되지 않습니다.'
      : 'Google 계정으로 로그인한 뒤 이 색상의 주문서로 이어집니다. 이 버튼만으로는 주문되지 않습니다.'}</p>
  </section>{sellerCard}</>;
}
