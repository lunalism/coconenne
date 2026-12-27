import { placeOrder } from '@/app/[locale]/orders/actions';
import { CheckoutForm } from '@/components/checkout-form';
import { CardOrderForm, PaymentChoice } from '@/components/payment-choice';
import { placeCardOrder } from '@/app/[locale]/orders/card-actions';
import { ActionLink } from '@/components/action-link';
import { PolicyLinks } from '@/components/policy-links';
import { SellerDetails, SupportContact } from '@/components/seller-info';
import { won } from '@/lib/catalog';
import { purchaseState } from '@/lib/commerce/purchase-state';
import { productPath } from '@/lib/commerce/readiness';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { cardOption } from '@/lib/payments/option';
import { hasAnySeller, type SellerValues } from '@/lib/commerce/seller';
import s from '@/app/site.module.css';

/** Same-shape placeholder while the sale state streams in. */
export const purchaseFallback = <section className={s.note} aria-hidden="true" data-loading="sale"><h3>판매 정보 확인 중</h3><p>잠시만 기다려 주세요.</p></section>;

/**
 * Order form only when Supabase says the product is orderable now (public.catalog_sale), an owner-activated
 * purchase notice exists and at least one payment account is active. Otherwise the reason, with no
 * deadline or promise. The server action and public.place_order re-check everything. Shared by the
 * monthly issue pages (/books/<slug>) and the database product pages (/products/<slug>).
 */
export async function Purchase({ slug, title }: { slug: string; title: string }) {
  const state = await purchaseState(slug);
  if (!state.open) return <SaleClosed reason={state.reason} />;
  const { price, consent, accounts, session } = state;
  const [sellerCard, card, seller] = await Promise.all([currentSellerCard(), cardOption(slug), sellerInfo()]);
  if (!session) {
    return <><section className={s.card} aria-labelledby="checkout-title"><h3 id="checkout-title">{card ? '주문' : '계좌이체로 주문'}</h3>
      <dl className={s.summary}>
        <div><dt>결제 금액</dt><dd className={s.amount}>{won(price)}</dd></div>
        {card && <div><dt>결제 방법</dt><dd>카드·간편결제 또는 계좌이체</dd></div>}
        <div><dt>입금 은행</dt><dd>{accounts.map((account) => account.bank_name).join(' · ')}</dd></div>
      </dl>
      <p>Google 계정으로 로그인하면 {card ? '결제 방법을' : '입금 은행과 입금자명을'} 고르고 주문할 수 있습니다.</p>
      <ActionLink href={`/login?next=${encodeURIComponent(productPath(slug))}`}>로그인하고 주문하기</ActionLink>
    </section>{sellerCard}</>;
  }
  // Keyed by product: a different product never inherits the previous form's answers or agreement.
  const notice = { id: consent.id, title: consent.title, body: consent.body, activatedAt: consent.activated_at };
  return <><PaymentChoice key={slug} soon={seller.known && seller.pending.includes('card_payment')}
    card={card && <CardOrderForm action={placeCardOrder.bind(null, slug)} title={title} price={price} priceLabel={won(price)} consent={notice} refundDays={card.refundDays} test={card.test}
      policies={<PolicyLinks locale="ko" show={['refund', 'license', 'terms', 'privacy']} />} />}
    bank={<CheckoutForm action={placeOrder.bind(null, slug)} title={title} price={price} priceLabel={won(price)} accounts={accounts}
    consent={notice}
    policies={<PolicyLinks locale="ko" show={['refund', 'license', 'terms']}>디지털 상품은 정상 다운로드가 완료된 후 단순 변심에 따른 환불이 제한될 수 있습니다. 파일에 문제가 있거나 설명과 다르면 받은 뒤에도 환불받을 수 있습니다.</PolicyLinks>} />} />{sellerCard}</>;
}

export function SaleClosed({ reason }: { reason: string }) {
  return <section className={s.note} aria-labelledby="sale-status"><h3 id="sale-status">판매 준비 중</h3><p>{reason}</p></section>;
}

/** The seller card when any seller detail is saved, else nothing. */
export async function currentSellerCard() {
  const seller = await sellerInfo();
  return seller.known && hasAnySeller(seller.values) ? <SellerCard values={seller.values} /> : null;
}

/**
 * Current seller and support details next to the order form (saved in Studio; only fields that are set).
 * Not part of the purchase notice the customer accepts: that versioned text is recorded per order unchanged.
 */
function SellerCard({ values }: { values: SellerValues }) {
  return <section className={s.card} aria-labelledby="seller-title" data-seller-card>
    <h3 id="seller-title">판매자 정보 · 문의</h3>
    <SellerDetails values={values} />
    <SupportContact values={values} confirmation />
  </section>;
}
