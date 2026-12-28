'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSession, requireCustomer } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { checkoutPath, isIssueSlug, productPath, validSlug, wonAmount } from '@/lib/commerce/readiness';
import { orderSale } from '@/lib/commerce/order-sale';
import { cancelTransaction, createTransaction, payments, reconcile } from '@/lib/payments/provider';
import type { CardState } from '@/lib/payments/state';
import { switchedOn } from '@/lib/site/switches';
import { createServiceClient } from '@/lib/supabase/service';

// Card and wallet orders (migration 23). The browser sends the product, the notice version and the price it showed;
// the database checks them and the site's server asks the provider for a transaction of that exact amount. Nothing the
// browser reports afterwards marks an order as paid: only the provider's own answer does (lib/payments/provider.ts).

export async function placeCardOrder(slug: string, form: FormData) {
  if (!validSlug(slug)) redirect('/books');
  if (!switchedOn('card_checkout')) redirect(`${productPath(slug)}?error=CN_ORDERS_CLOSED`);
  const item = (await orderSale()).items.get(slug);
  const target = item?.category === 'diary' && !isIssueSlug(slug) ? checkoutPath(slug) : productPath(slug);
  const { supabase } = await requireCustomer(target);
  const state = payments();
  if (!state.on) redirect(`${target}?error=CN_CARD_UNAVAILABLE`);
  const consent = form.get('consentDocument'), expected = wonAmount(form.get('expectedPrice'));
  if (form.get('agree') !== 'on' || typeof consent !== 'string') redirect(`${target}?error=CN_CONSENT_REQUIRED`);
  if (expected === null) redirect(`${target}?error=CN_PRICE_CHANGED`);
  const { data, error } = await supabase.rpc('place_card_order', { p_slug: slug, p_consent_document: consent, p_expected_price: expected, p_environment: state.config.environment, p_locale: form.get('locale') === 'en' ? 'en' : 'ko' });
  if (error || typeof data !== 'string') redirect(`${target}?error=${errorCode(error)}`);
  revalidatePath('/library');
  redirect(`/orders/${data}?pay=1`);
}

export type StartResult = { ok: true; transaction: string } | { ok: true; transaction: null } | { ok: false; code: string };
/** The provider transaction of the caller's own unpaid order; the same one however often it is asked for. */
export async function startCardPayment(order: string): Promise<StartResult> {
  if (!switchedOn('library')) return { ok: false, code: 'CN_CARD_UNAVAILABLE' };
  const session = await getSession().catch(() => null), state = payments();
  if (!session) return { ok: false, code: 'CN_AUTH_REQUIRED' };
  if (!state.on || !isUuid(order)) return { ok: false, code: 'CN_CARD_UNAVAILABLE' };
  const { data, error } = await session.supabase.rpc('card_order_open', { p_order: order });
  if (error) return { ok: false, code: errorCode(error) };
  const open = data as { status: string; order_number: string; title: string; amount_krw: number; environment: string; provider_product_id: string | null; transaction: { id: string; status: string } | null };
  if (open.status !== 'awaiting_payment') return { ok: true, transaction: null };
  if (open.environment !== state.config.environment) return { ok: false, code: 'CN_CARD_UNAVAILABLE' };
  if (open.transaction) return { ok: true, transaction: ['paid', 'completed'].includes(open.transaction.status) ? null : open.transaction.id };
  const service = createServiceClient();
  if (!service || !open.provider_product_id) return { ok: false, code: 'CN_CARD_UNAVAILABLE' };
  const made = await createTransaction(state.config, { order: order.toLowerCase(), number: open.order_number, title: open.title, amount: open.amount_krw, product: open.provider_product_id });
  if (!made) return { ok: false, code: 'CN_CARD_PROVIDER' };
  const { data: usable, error: refused } = await service.rpc('card_transaction_attach', { p_order: order, p_environment: state.config.environment, p_transaction: made, p_product: open.provider_product_id, p_amount: open.amount_krw });
  // Not linked (the order was cancelled meanwhile, or another window was first): this one must not stay payable.
  if (refused || usable !== made) await cancelTransaction(state.config, made);
  return refused ? { ok: false, code: errorCode(refused) } : { ok: true, transaction: String(usable) };
}

/** After the payment window: ask the provider (at most every ten seconds per order) and return what the database now says. */
export async function checkCardPayment(order: string): Promise<CardState | null> {
  if (!switchedOn('library')) return null;
  const session = await getSession().catch(() => null), state = payments();
  if (!session || !isUuid(order)) return null;
  if (state.on) {
    const { data: transaction } = await session.supabase.rpc('card_check_claim', { p_order: order });
    if (typeof transaction === 'string') await reconcile(state.config, transaction);
  }
  const { data } = await session.supabase.rpc('card_order_state', { p_order: order });
  return (data as CardState | null) ?? null;
}
