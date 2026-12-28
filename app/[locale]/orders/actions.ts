'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { requireCustomer } from '@/lib/auth/session';
import { orderSale } from '@/lib/commerce/order-sale';
import { errorCode } from '@/lib/commerce/errors';
import { CUSTOMER_NOTE_MAX, refundText } from '@/lib/commerce/refunds';
import { isUuid } from '@/lib/commerce/labels';
import { checkoutPath, depositorName, isIssueSlug, productPath, validSlug, wonAmount } from '@/lib/commerce/readiness';
import { cancelTransaction, payments, reconcile } from '@/lib/payments/provider';
import { switchedOn } from '@/lib/site/switches';
import { deliverTransferNotice } from '@/lib/notify/operator';

/**
 * Price, readiness, the payment account, duplicate orders and the purchase-consent version are decided
 * in public.place_order, which stores the order and its payment-destination snapshot in one transaction.
 * The app refuses first: only products Supabase reports orderable can be ordered (the free workbook
 * is not a product, and unknown or draft slugs never are). The price the customer saw goes along; if it changed, the database
 * refuses (CN_PRICE_CHANGED) instead of charging a different amount.
 */
export async function placeOrder(slug: string, form: FormData) {
  // Built-in issues and products registered in Studio; the free workbook is never a product.
  if (!validSlug(slug)) redirect('/books');
  await submitOrder(slug, productPath(slug), form); // canonical page: /books/<issue> or /products/<slug>
}

/**
 * The diary checkout page (/checkout/<slug>, DEC-075): the same order, the same checks and the same database call as
 * placeOrder; only the page that shows an error differs (the checkout page itself, so the customer keeps the exact
 * SKU in view). Only published diaries have a checkout page; anything else is sent to its own product page.
 */
export async function placeCheckoutOrder(slug: string, form: FormData) {
  if (!validSlug(slug) || isIssueSlug(slug)) redirect('/diaries');
  const item = (await orderSale()).items.get(slug);
  if (item && item.category !== 'diary') redirect(productPath(slug));
  await submitOrder(slug, checkoutPath(slug), form);
}

async function submitOrder(slug: string, target: string, form: FormData) {
  if (!switchedOn('bank_transfer')) redirect(`${productPath(slug)}?error=CN_ORDERS_CLOSED`);
  const sale = await orderSale();
  if (!sale.known || !sale.prices.has(slug)) redirect(`${target}?error=CN_PRODUCT_UNAVAILABLE`);
  const { supabase } = await requireCustomer(target);
  const consent = form.get('consentDocument');
  if (form.get('agree') !== 'on' || typeof consent !== 'string') redirect(`${target}?error=CN_CONSENT_REQUIRED`);
  const account = String(form.get('account') ?? '');
  if (!isUuid(account)) redirect(`${target}?error=CN_ACCOUNT_REQUIRED`);
  const depositor = depositorName(form.get('depositor'));
  if (!depositor) redirect(`${target}?error=CN_DEPOSITOR_REQUIRED`);
  const expected = wonAmount(form.get('expectedPrice'));
  if (expected === null) redirect(`${target}?error=CN_PRICE_CHANGED`);
  const { data, error } = await supabase.rpc('place_order', {
    p_slug: slug, p_consent_document: consent, p_account: account, p_depositor: depositor, p_expected_price: expected,
  });
  if (error || typeof data !== 'string') redirect(`${target}?error=${errorCode(error)}`);
  revalidatePath('/library');
  redirect(`/orders/${data}`);
}

/**
 * “입금했습니다”: a notice for the operator. It never confirms payment or unlocks downloads.
 * report_transfer records the notice and, the first time only, queues one operator notification in the
 * same transaction (migration 8). The Telegram send is awaited afterwards with a bounded timeout; its
 * outcome is stored for Studio and never shown to, or able to fail, the customer's recorded notice.
 */
export async function reportTransfer(id: string) {
  if (!switchedOn('library')) notFound();
  if (!isUuid(id)) redirect('/library');
  const target = `/orders/${id}`;
  const { supabase } = await requireCustomer(target);
  const { data, error } = await supabase.rpc('report_transfer', { p_order: id });
  if (error) redirect(`${target}?error=${errorCode(error)}`);
  // null: the deadline had passed, so the database cancelled the order instead of recording the notice (migration 11).
  if (data === null) {
    revalidatePath(target);
    redirect(`${target}?error=CN_PAYMENT_EXPIRED`);
  }
  await deliverTransferNotice(id.toLowerCase());
  revalidatePath(target);
  redirect(`${target}?reported=1`);
}

/**
 * “주문 취소” (unpaid) and “환불 요청하기” (paid). public.request_refund decides everything (ownership, eligibility after a
 * verified receipt, one active request); a paid order's request also needs the customer's explicit confirmation here,
 * since it suspends downloads. The optional note is checked with the database's limits before the call.
 */
export async function requestRefund(id: string, form: FormData) {
  if (!switchedOn('library')) notFound();
  if (!isUuid(id)) redirect('/library');
  const target = `/orders/${id}`;
  const { supabase } = await requireCustomer(target);
  if (!switchedOn('refunds')) redirect(`${target}?error=CN_REFUNDS_CLOSED`);
  const paidForm = form.has('note') || form.has('confirm');
  if (paidForm && form.get('confirm') !== 'on') redirect(`${target}?error=CN_REFUND_CONFIRM_REQUIRED`);
  const note = refundText(form.get('note'), CUSTOMER_NOTE_MAX);
  if (note === 'invalid') redirect(`${target}?error=CN_REFUND_NOTE_INVALID`);
  // Without a note the argument is left out, so cancelling an unpaid order also works on a database before migration 16.
  const { error } = await supabase.rpc('request_refund', { p_order: id, p_reason: String(form.get('reason') ?? ''), ...(note === null ? {} : { p_note: note }) });
  if (error) redirect(`${target}?error=${errorCode(error)}`);
  // An unpaid card order was cancelled: close its payment at the provider too. If that fails and it is paid after all,
  // the database reopens the order or marks the money as owed back (private.card_settle).
  const state = paidForm ? null : payments();
  if (state?.on) {
    const { data: transaction } = await supabase.rpc('card_check_claim', { p_order: id });
    if (typeof transaction === 'string' && await cancelTransaction(state.config, transaction)) await reconcile(state.config, transaction);
  }
  revalidatePath(target);
  redirect(target);
}
