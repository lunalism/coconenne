'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { closureAcks, type ClosureState } from '@/lib/account/closure';
import { closureEnabled, finishClosure } from '@/lib/account/closure-server';
import { requireCustomer } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';

/**
 * Closes the signed-in customer's own account. Refused here on every Preview deployment, whatever is posted. The
 * database (public.close_account) checks its own switch, the recent sign-in, the confirmations and that the orders are
 * the ones the page showed, then ends access everywhere at once. Removing the sign-in details is a separate, repeatable
 * step: if it fails, access has still ended, and Studio or the next sign-in finishes it.
 */
export async function closeAccount(_previous: ClosureState, form: FormData): Promise<ClosureState> {
  if (!closureEnabled()) return { status: 'error', code: 'CN_CLOSURE_DISABLED' };
  const { supabase, viewer } = await requireCustomer('/account/close');
  const acknowledged = closureAcks.filter(({ key }) => form.get(key) === 'on').map(({ key }) => key);
  const { data, error } = await supabase.rpc('close_account', { p_acknowledged: acknowledged, p_fingerprint: String(form.get('fingerprint') ?? '') });
  // A repeated request (double click, second tab) finds the account closed: carry on with the second step.
  if (error && errorCode(error) !== 'CN_ACCOUNT_CLOSED') return { status: 'error', code: errorCode(error) };
  const done = await finishClosure(viewer.id);
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.startsWith('sb-')) jar.delete(name);
  const result = data as { awaiting_confirmation?: number; refunds_open?: number } | null;
  const query = new URLSearchParams({ state: done ? 'done' : 'pending' });
  if (result?.awaiting_confirmation) query.set('deposit', '1');
  if (result?.refunds_open) query.set('refund', '1');
  redirect(`/account/closed?${query}`);
}
