'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireCustomer } from '@/lib/auth/session';
import { isIssueSlug } from '@/lib/catalog';
import { saleState } from '@/lib/commerce/sale';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';

/**
 * Price, product status, duplicate orders and the purchase-consent version are
 * decided in public.place_order, which records the accepted version and hash.
 * The app refuses first: only catalog issues with a published Supabase price
 * can be ordered (the free workbook and unknown slugs never), so a forged
 * action call cannot order while prices are undecided.
 */
export async function placeOrder(slug: string, form: FormData) {
  if (!isIssueSlug(slug)) redirect('/books');
  const target = `/books/${encodeURIComponent(slug)}`;
  const sale = await saleState();
  if (!sale.known || !sale.prices.has(slug)) redirect(`${target}?error=CN_PRODUCT_UNAVAILABLE`);
  const { supabase } = await requireCustomer(target);
  const consent = form.get('consentDocument');
  if (form.get('agree') !== 'on' || typeof consent !== 'string') redirect(`${target}?error=CN_CONSENT_REQUIRED`);
  const { data, error } = await supabase.rpc('place_order', { p_slug: slug, p_consent_document: consent });
  if (error || typeof data !== 'string') redirect(`${target}?error=${errorCode(error)}`);
  revalidatePath('/library');
  redirect(`/orders/${data}`);
}

export async function requestRefund(id: string, form: FormData) {
  if (!isUuid(id)) redirect('/library');
  const target = `/orders/${id}`;
  const { supabase } = await requireCustomer(target);
  const { error } = await supabase.rpc('request_refund', { p_order: id, p_reason: String(form.get('reason') ?? '') });
  if (error) redirect(`${target}?error=${errorCode(error)}`);
  revalidatePath(target);
  redirect(target);
}
