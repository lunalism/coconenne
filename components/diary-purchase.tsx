import { BuyButton } from '@/components/buy-button';
import { Ko } from '@/components/ko-text';
import { PolicyLinks } from '@/components/policy-links';
import { SaleClosed } from '@/components/purchase';
import { won } from '@/lib/catalog';
import { purchaseState } from '@/lib/commerce/purchase-state';
import { checkoutPath } from '@/lib/commerce/readiness';
import s from '@/app/site.module.css';

/**
 * Price and “구매하기” for a diary (DEC-075; compact, DEC-076). Readiness is decided exactly as for the inline order
 * form (purchaseState); the bank choice, depositor name, purchase notice and order submission live on the checkout
 * page of this SKU. Seller and support details are in the site footer (owner decision, DEC-076).
 */
export async function DiaryPurchase({ slug }: { slug: string }) {
  const state = await purchaseState(slug);
  if (!state.open) return <SaleClosed reason={state.reason} />;
  return <section className={`${s.card} ${s.buyCard}`} aria-labelledby="buy-title" data-diary-buy>
    <h2 id="buy-title">구매</h2>
    <div className={s.buyLine}>
      <p className={s.buyPrice}><span className={s.meta}><span className={s.keep}>결제 금액</span> · <span className={s.keep}>계좌이체</span></span><strong className={s.amount}>{won(state.price)}</strong></p>
      <BuyButton href={checkoutPath(slug)} label="구매하기" />
    </div>
    <p className={s.meta}><Ko text={state.session
      ? '다음 화면에서 입금 은행과 구매 안내를 확인한 뒤 주문합니다.'
      : '로그인한 뒤 이 색상의 주문서로 이어집니다.'} /></p>
    <PolicyLinks locale="ko" show={['refund', 'license']}><Ko text="상품을 구매하기 전에 미리보기와 이용 라이선스를 확인해 주세요. 디지털 상품은 정상 다운로드가 완료된 후 단순 변심에 따른 환불이 제한될 수 있습니다." /></PolicyLinks>
  </section>;
}
