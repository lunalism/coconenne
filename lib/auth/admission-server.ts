import 'server-only';
import { justCreated } from '@/lib/auth/admission';
import type { createSupabaseServerClient } from '@/lib/supabase/server';
import { switchesFrom } from '@/lib/site/switches';

type Client = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

/**
 * After Google confirmed who this is: may they stay signed in? An operator always may while operators can sign in. A customer
 * may while the member login is on and, when new members are closed, only if they were a member before
 * (public.member_admitted, migration 24). Before that migration an account made by this very sign-in is turned away unless
 * it has an order. Every failed check means no; nothing is deleted.
 */
export async function admitted(supabase: Client): Promise<boolean> {
  const on = switchesFrom();
  if (on.member_login && on.new_members) return true;
  if (on.admin_login) {
    const { data } = await supabase.rpc('studio_access');
    if ((data as { granted?: boolean } | null)?.granted === true) return true;
  }
  if (!on.member_login) return false;
  const { data, error } = await supabase.rpc('member_admitted');
  if (!error) return data === true;
  if (!['PGRST202', '42883'].includes(error.code)) return false;
  const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true });
  if ((count ?? 0) > 0) return true;
  const { data: user } = await supabase.auth.getUser();
  return !!user.user && !justCreated(user.user.created_at);
}
