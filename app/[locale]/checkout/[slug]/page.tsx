import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { placeCheckoutOrder } from '@/app/[locale]/orders/actions';
import { placeCardOrder } from '@/app/[locale]/orders/card-actions';
import { CardOrderForm, PaymentChoice } from '@/components/payment-choice';
import { CheckoutForm } from '@/components/checkout-form';
import { PolicyLinks } from '@/components/policy-links';
import { ProductCover } from '@/components/product-cover';
import { SaleClosed, currentSellerCard } from '@/components/purchase';
import { KeepColours } from '@/components/ko-text';
import { ErrorNote, Intro } from '@/components/storefront';
import { won } from '@/lib/catalog';
import { colourLabel, diaryFormat, durationLabel } from '@/lib/commerce/diary';
import { diaryOptions, seriesMembers } from '@/lib/commerce/diary-series';
import { errorMessage } from '@/lib/commerce/errors';
import { deadlineRule } from '@/lib/commerce/deadline';
import { purchaseState } from '@/lib/commerce/purchase-state';
import { checkoutPath, coverUrl, isIssueSlug, productPath, validSlug, type SaleItem } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { cardOption } from '@/lib/payments/option';
import { supabaseConfig } from '@/lib/supabase/config';
import { switchedOn } from '@/lib/site/switches';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: '주문서', robots: { index: false, follow: false } };

/** “2027년 1월 – 2029년 12월” for a dated diary with a whole period; years only when months are unset. */
function recordPeriod(item: SaleItem) {
  const d = item.diary;
  if (d.dated !== true) return d.dated === false ? '만년형 · 날짜를 직접 적어 원하는 때에 시작' : null;
  if (d.yearFrom === null) return '날짜형';
  const to = d.yearTo ?? d.yearFrom;
  return d.monthFrom && d.monthTo ? `날짜형 · ${d.yearFrom}년 ${d.monthFrom}월 – ${to}년 ${d.monthTo}월` : `날짜형 · ${d.yearFrom}${to !== d.yearFrom ? `–${to}` : ''}년`;
}

/**
 * Diary checkout (DEC-075): /checkout/<slug> for exactly one published SKU. Loading it creates nothing. It shows the
 * SKU (name, duration, date format and record period, colour, cover, exact price), then the existing bank-transfer
 * form: destination bank, depositor name, the active purchase notice (outline + full text) and the agreement. The
 * order is created only by the final submission (placeCheckoutOrder → public.place_order, which re-checks price,
 * readiness, account, notice version and duplicates). Customer login is required; login returns here.
 * Missing or unpublished → 404; workbooks keep their inline form, so other products are sent to their own page.
 */
export default async function CheckoutPage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  if (!validSlug(slug)) notFound();
  if (isIssueSlug(slug)) redirect(productPath(slug));
  // Orders are closed here: an old bookmark opens the product, which says where it is sold now.
  if (!switchedOn('own_orders')) redirect(productPath(slug));
  const sale = await saleState();
  const product = sale.items.get(slug);
  if (!product) notFound();
  if (product.category !== 'diary') redirect(productPath(slug));
  const state = await purchaseState(slug);
  if (state.open && !state.session) redirect(`/login?next=${encodeURIComponent(checkoutPath(slug))}`);
  const { error } = await searchParams;
  const view = product.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product, won) : null;
  const name = view?.name ?? product.title;
  const colour = product.diary.colour ? colourLabel(product.diary.colour) : null;
  const period = recordPeriod(product);
  const back = productPath(slug);
  const [sellerCard, card, seller] = state.open ? await Promise.all([currentSellerCard(), cardOption(slug), sellerInfo()]) : [null, null, null];
  const notice = state.open ? { id: state.consent.id, title: state.consent.title, body: state.consent.body, activatedAt: state.consent.activated_at } : null;

  return <>
    <p className={s.backLink}><Link href={back}>← 상품으로 돌아가기</Link></p>
    <Intro label={card ? '주문서' : '주문서 · 계좌이체'} title={name} keepColours>{colour && <span data-checkout-colour>선택한 색상 <strong><KeepColours text={colour} /></strong></span>}</Intro>
    <div className={s.checkoutPage}>
      <section className={s.card} aria-labelledby="checkout-product" data-checkout-product={slug}>
        <h2 id="checkout-product">주문할 상품</h2>
        <div className={s.checkoutProduct}>
          <div className={s.checkoutCover}><ProductCover src={coverUrl(product.coverPath, supabaseConfig()?.url)} alt={`${name}${colour ? ` ${colour}` : ''} 표지`} eager /></div>
          <dl className={s.summary}>
            <div><dt>상품</dt><dd><KeepColours text={product.title} /></dd></div>
            {product.diary.durationMonths && <div><dt>기간</dt><dd>{durationLabel(product.diary.durationMonths)}</dd></div>}
            {period && <div><dt>날짜 형식</dt><dd>{period}</dd></div>}
            {colour && <div><dt>색상</dt><dd><KeepColours text={colour} /></dd></div>}
            <div><dt>형식</dt><dd>{diaryFormat} · 배송 없음</dd></div>
            {state.open && <div><dt>결제 금액</dt><dd className={s.amount} data-checkout-price={state.price}>{won(state.price)}</dd></div>}
          </dl>
        </div>
        <p className={s.meta}>다른 색상이나 기간으로 바꾸려면 <Link href={back}>상품으로 돌아가</Link> 고른 뒤 다시 구매하기를 눌러 주세요.</p>
      </section>
      <div className={s.stack}>
        <ErrorNote error={errorMessage(error)} />
        {state.open && notice ? <><PaymentChoice key={`${slug}|${state.consent.id}`} soon={!!seller?.known && seller.pending.includes('card_payment')}
          card={card && <CardOrderForm action={placeCardOrder.bind(null, slug)} title={product.title} price={state.price} priceLabel={won(state.price)} consent={notice} refundDays={card.refundDays} test={card.test}
            policies={<PolicyLinks locale="ko" show={['refund', 'license', 'terms', 'privacy']} />} />}
          bank={<div className={s.stack}><section className={s.note} aria-labelledby="transfer-flow" data-transfer-flow>
            <h3 id="transfer-flow">아직 결제가 끝난 것이 아닙니다</h3>
            <ol className={s.transferSteps}>
              <li>주문하면 입금할 계좌번호·예금주·정확한 입금 기한이 주문 화면에 표시됩니다.</li>
              <li data-deadline-rule>{deadlineRule}</li>
              <li>운영자가 입금을 확인하면 내 서재에서 PDF를 받을 수 있습니다.</li>
            </ol>
          </section>
          {/* Keyed by SKU and notice version: another SKU or a newly activated notice never inherits the agreement. */}
          <CheckoutForm key={`${slug}|${state.consent.id}`} layout="page" action={placeCheckoutOrder.bind(null, slug)} title={product.title}
            price={state.price} priceLabel={won(state.price)} accounts={state.accounts}
            consent={notice}
            policies={<PolicyLinks locale="ko" show={['refund', 'license', 'terms']}>디지털 상품은 정상 다운로드가 완료된 후 단순 변심에 따른 환불이 제한될 수 있습니다. 파일에 문제가 있거나 설명과 다르면 받은 뒤에도 환불받을 수 있습니다.</PolicyLinks>} /></div>} />
          {sellerCard}
        </> : <SaleClosed reason={state.open ? '' : state.reason} />}
        <p><Link href={back}>상품으로 돌아가기</Link></p>
      </div>
    </div>
  </>;
}
