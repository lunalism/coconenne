'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireCustomer } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';

/**
 * Price, product status, duplicate orders and the purchase-consent version are
 * decided in public.place_order, which records the accepted version and hash.
 */
export async function placeOrder(slug: string, form: FormData) {
  const target = `/books/${encodeURIComponent(slug)}`;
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
