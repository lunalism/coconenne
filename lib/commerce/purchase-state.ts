import 'server-only';
import { cache } from 'react';
import { getSession } from '@/lib/auth/session';
import { activeConsent } from '@/lib/commerce/consent';
import { saleReasonText, saleReasons } from '@/lib/commerce/readiness';
import { checkoutAccounts, saleState } from '@/lib/commerce/sale';
import type { CheckoutAccount, ConsentDocument } from '@/lib/commerce/types';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type PurchaseState =
  | { open: false; reason: string }
  | { open: true; price: number; consent: ConsentDocument; accounts: CheckoutAccount[]; session: Awaited<ReturnType<typeof getSession>> };

/**
 * Whether a product can be ordered right now, and with what: only when Supabase says it is orderable
 * (public.catalog_sale), an owner-activated purchase notice exists and at least one payment account is active.
 * Otherwise the customer-facing reason, with no deadline or promise. Shared by the inline order form (workbooks),
 * the diary purchase card and the diary checkout page; the server action and public.place_order re-check everything.
 */
export const purchaseState = cache(async (slug: string): Promise<PurchaseState> => {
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
  if (reason || price === undefined || !consent || !accounts) return { open: false, reason: reason ?? saleReasonText(item, sale.known) };
  return { open: true, price, consent, accounts, session };
});
