import { placeOrder } from '@/app/orders/actions';
import { CheckoutForm } from '@/components/checkout-form';
import { ActionLink } from '@/components/action-link';
import { SellerDetails, SupportContact } from '@/components/seller-info';
import { won } from '@/lib/catalog';
import { getSession } from '@/lib/auth/session';
import { activeConsent } from '@/lib/commerce/consent';
import { productPath, saleReasonText, saleReasons } from '@/lib/commerce/readiness';
import { checkoutAccounts, saleState } from '@/lib/commerce/sale';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { hasAnySeller, type SellerValues } from '@/lib/commerce/seller';
import { createSupabaseServerClient } from '@/lib/supabase/server';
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
  const sale = await saleState();
  const item = sale.items.get(slug);
  const price = sale.prices.get(slug);
  const supabase = price === undefined ? null : await createSupabaseServerClient();
  const [consent, accounts, session] = supabase
    ? await Promise.all([activeConsent(supabase, 'purchase'), checkoutAccounts(), getSession()]) : [null, null, null];
  const reason = !sale.known || price === undefined ? saleReasonText(item, sale.known)
    : !consent ? saleReasons.no_purchase_notice
    : accounts === null ? saleReasonText(undefined, false)
    : accounts.length === 0 ? saleReasons.no_payment_account : null;
  if (reason || price === undefined || !consent || !accounts) {
    return <section className={s.note} aria-labelledby="sale-status"><h3 id="sale-status">판매 준비 중</h3><p>{reason}</p></section>;
  }
  const seller = await sellerInfo();
  const sellerCard = seller.known && hasAnySeller(seller.values) ? <SellerCard values={seller.values} /> : null;
  if (!session) {
    return <><section className={s.card} aria-labelledby="checkout-title"><h3 id="checkout-title">계좌이체로 주문</h3>
      <dl className={s.summary}>
        <div><dt>결제 금액</dt><dd className={s.amount}>{won(price)}</dd></div>
        <div><dt>입금 은행</dt><dd>{accounts.map((account) => account.bank_name).join(' · ')}</dd></div>
      </dl>
      <p>Google 계정으로 로그인하면 입금 은행과 입금자명을 고르고 주문할 수 있습니다.</p>
      <ActionLink href={`/login?next=${encodeURIComponent(productPath(slug))}`}>로그인하고 주문하기</ActionLink>
    </section>{sellerCard}</>;
  }
  // Keyed by product: a different product never inherits the previous form's answers or agreement.
  return <><CheckoutForm key={slug} action={placeOrder.bind(null, slug)} title={title} price={price} priceLabel={won(price)} accounts={accounts}
    consent={{ id: consent.id, title: consent.title, body: consent.body }} />{sellerCard}</>;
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
