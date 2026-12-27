'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { studioBase, studioOrderPath, studioPath, studioPaymentsSettingsPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { refundAmount } from '@/lib/commerce/refunds';
import { payments, reconcile, refundTransaction } from '@/lib/payments/provider';
import { createServiceClient } from '@/lib/supabase/service';

// Operator actions on card payments. requireAdmin() and the studio_card_* function both decide; the provider is asked
// only after the database has recorded the claim, so a double click or two windows cannot refund twice.

const orderBack = (order: string) => (isUuid(order) && order === order.toLowerCase() ? studioOrderPath(order) : studioPath('payments'));
const done = (back: string, error: { message?: string } | null, saved: string, hash = ''): never => {
  if (error) redirect(`${back}?error=${errorCode(error)}${hash}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?saved=${saved}${hash}`);
};

/** Sends the money of an approved refund request back through the provider. */
export async function sendCardRefund(order: string, refund: string, form: FormData) {
  const back = orderBack(order);
  const { supabase } = await requireAdmin(back);
  const state = payments();
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  if (form.get('confirmed') !== 'on') redirect(`${back}?error=CN_REFUND_CONFIRM_REQUIRED#refund`);
  if (!state.on) redirect(`${back}?error=CN_CARD_UNAVAILABLE#refund`);
  const { data, error } = await supabase.rpc('studio_card_refund_claim', { p_refund: refund });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  const claim = data as { transaction: string; environment: string; refunded: number };
  if (claim.environment !== state.config.environment) redirect(`${back}?error=CN_CARD_UNAVAILABLE#refund`);
  const sent = await refundTransaction(state.config, claim.transaction, 'Refund approved by the seller', null, claim.refunded);
  done(back, sent ? null : { message: 'CN_CARD_PROVIDER' }, 'card_refund_sent', '#refund');
}

export async function sendPartialRefund(order: string, form: FormData) {
  const back = orderBack(order);
  const { supabase } = await requireAdmin(back);
  const state = payments(), amount = refundAmount(form.get('amount'));
  if (form.get('confirmed') !== 'on') redirect(`${back}?error=CN_REFUND_CONFIRM_REQUIRED#card`);
  if (!isUuid(order) || amount === null) redirect(`${back}?error=CN_CARD_PARTIAL_INVALID#card`);
  if (!state.on) redirect(`${back}?error=CN_CARD_UNAVAILABLE#card`);
  const { data, error } = await supabase.rpc('studio_card_partial_claim', { p_order: order, p_amount_krw: amount });
  if (error) redirect(`${back}?error=${errorCode(error)}#card`);
  const claim = data as { transaction: string; environment: string };
  if (claim.environment !== state.config.environment) redirect(`${back}?error=CN_CARD_UNAVAILABLE#card`);
  const sent = await refundTransaction(state.config, claim.transaction, 'Partial refund by the seller', amount, 0);
  done(back, sent ? null : { message: 'CN_CARD_PROVIDER' }, 'card_partial_sent', '#card');
}

/** Asks the provider for the present state of one payment and applies it. */
export async function checkPayment(order: string, transaction: string, _form: FormData) {
  const back = orderBack(order);
  await requireAdmin(back);
  const state = payments();
  if (!state.on || !/^txn_[a-z0-9]{26}$/.test(transaction)) redirect(`${back}?error=CN_CARD_UNAVAILABLE#card`);
  const result = await reconcile(state.config, transaction);
  done(back, result === null ? { message: 'CN_CARD_PROVIDER' } : null, 'card_checked', '#card');
}

/** Runs received messages again that could not be applied. */
export async function processEvents(_form: FormData) {
  const back = studioPath('payments');
  await requireAdmin(back);
  const service = createServiceClient();
  if (!service) redirect(`${back}?error=CN_CARD_UNAVAILABLE`);
  const { error } = await service.rpc('card_events_process', { p_event: null, p_limit: 50 });
  done(back, error, 'card_events');
}

export async function saveCardProduct(category: string, form: FormData) {
  const { supabase } = await requireAdmin(studioPaymentsSettingsPath);
  const { error } = await supabase.rpc('studio_card_product_save', { p_environment: 'sandbox', p_category: category, p_product: String(form.get('product') ?? '').trim() || null });
  done(studioPaymentsSettingsPath, error, 'product');
}
export async function saveRefundDays(form: FormData) {
  const { supabase } = await requireAdmin(studioPaymentsSettingsPath);
  const days = Number(form.get('days'));
  const { error } = await supabase.rpc('studio_card_refund_days', { p_days: Number.isInteger(days) ? days : null });
  done(studioPaymentsSettingsPath, error, 'days');
}
