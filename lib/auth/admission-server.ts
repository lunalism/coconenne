import 'server-only';
import { justCreated, type Refusal } from '@/lib/auth/admission';
import type { createSupabaseServerClient } from '@/lib/supabase/server';
import { switchesFrom } from '@/lib/site/switches';

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

/** For the server log: which step refused, and the technical code. Never an account, address, id, token or message text. */
export const refusalNote = (step: string, code?: string) => console.warn(`[sign-in refused] step=${step} code=${/^[A-Za-z0-9_]{1,40}$/.test(code ?? '') ? code : 'none'}`);

/**
 * After Google confirmed who this is: may they stay signed in? An operator always may while operators can sign in. A customer
 * may while the member login is on and, when new members are closed, only if they were a member before
 * (public.member_admitted, migration 24). Before that migration an account made by this very sign-in is turned away unless
 * it has an order. Every failed check means no; nothing is deleted. Answers null to let them in, else why not.
 */
export async function admitted(supabase: Client): Promise<Refusal | null> {
  const on = switchesFrom();
  if (on.member_login && on.new_members) return null;
  if (on.admin_login) {
    const { data, error } = await supabase.rpc('studio_access');
    if ((data as { granted?: boolean } | null)?.granted === true) return null;
    if (error) { refusalNote('studio_access', error.code); if (!on.member_login) return 'check_failed'; }
  }
  if (!on.member_login) return 'no_access';
  const { data, error } = await supabase.rpc('member_admitted');
  if (!error) return data === true ? null : 'members_closed';
  if (!['PGRST202', '42883'].includes(error.code)) { refusalNote('member_admitted', error.code); return 'check_failed'; }
  const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true });
  if ((count ?? 0) > 0) return null;
  const { data: user } = await supabase.auth.getUser();
  return user.user && !justCreated(user.user.created_at) ? null : 'members_closed';
}
