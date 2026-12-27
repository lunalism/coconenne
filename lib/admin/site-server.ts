import 'server-only';
import { cache } from 'react';
import { getSession } from '@/lib/auth/session';
import type { SiteFacts } from '@/lib/admin/offers';

/** public.studio_site (migration 24), once per page: switches, counts and recent changes. */
export const siteFacts = cache(async (): Promise<{ ok: true; data: SiteFacts } | { ok: false; code: string }> => {
  const session = await getSession().catch(() => null);
  if (!session) return { ok: false, code: 'signed_out' };
  const { data, error } = await session.supabase.rpc('studio_site');
  return error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, data: data as SiteFacts };
});
/** Whether the menu needs the earlier orders. When it cannot be told, it does. */
export const hasOrders = async () => { const facts = await siteFacts(); return !facts.ok || facts.data.earlier.orders > 0; };
