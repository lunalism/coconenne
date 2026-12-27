import 'server-only';
import { closureEnabledFrom } from '@/lib/account/closure';
import { createServiceClient } from '@/lib/supabase/service';

/** Whether this deployment may close accounts at all (never on a Preview). The database has its own switch. */
export const closureEnabled = () => closureEnabledFrom(process.env);

/**
 * Step 2 of a closure: removes the sign-in details of an account whose access already ended in the database.
 * The claim refuses every account that is not in that state, so an id passed here by mistake deletes nobody. The Auth
 * server's soft delete replaces the email, name and Google id with one-way codes and ends every session; the row id
 * stays, because order records refer to it. Safe to repeat: true once the details are gone.
 */
export async function finishClosure(user: string): Promise<boolean> {
  if (!closureEnabled()) return false;
  const service = createServiceClient();
  if (!service) return false;
  const { data: claimed, error } = await service.rpc('account_closure_claim', { p_user: user });
  if (error) return false;
  let problem: string | null = null;
  if (claimed) {
    const { error: removal } = await service.auth.admin.deleteUser(user, true).catch(() => ({ error: { code: 'unreachable' } }));
    if (removal) problem = /^[a-z0-9_]{1,60}$/.test(removal.code ?? '') ? removal.code! : 'auth_error';
  }
  // The database looks at auth.users itself, so an unclear answer from the Auth server cannot mark the closure done.
  const { data: state } = await service.rpc('account_closure_finish', { p_user: user, p_error: problem });
  if (state !== 'completed') console.error(`Account closure is unfinished: ${problem ?? 'not_removed'}`);
  return state === 'completed';
}
