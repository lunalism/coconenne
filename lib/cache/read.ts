import 'server-only';
import { isStoredRender } from '@/lib/cache/render';
import { ages, tags } from '@/lib/cache/tags';
import { supabaseConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ReadError = { code?: string; message: string };
export type ReadAnswer = { data: unknown; error: ReadError | null };
type Args = Record<string, string | number | null>;

/** The function does not exist yet: a database before the migration that adds it. Anything else is a real failure. */
export const beforeMigration = (error: ReadError | null) => error?.code === 'PGRST202' || error?.code === '42883';

/**
 * One public read (a stable SQL function granted to anon). Null without a database.
 *
 * Per-request pages ask with the visitor's own client, as always. A stored page asks once with the publishable key and keeps
 * the answer under `tag`; a failure there throws, so that a page without its products or prices is never kept: the last good
 * page stays, and a first visit is answered by the per-request tree (app/global-error.tsx).
 */
export async function publicRead(name: string, options: { args?: Args; tag: string | readonly string[]; age?: number }): Promise<ReadAnswer | null> {
  if (!(await isStoredRender())) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const { data, error } = await supabase.rpc(name, options.args);
    return { data, error };
  }
  return publicFetch(name, options.args ?? {}, { next: { revalidate: options.age ?? ages.list, tags: [tags.all, ...[options.tag].flat()] } });
}

/** The same question as a visitor without a session, over GET with the publishable key. Null without a database. */
export async function publicFetch(name: string, args: Args, how: Pick<RequestInit, 'cache' | 'next'>): Promise<ReadAnswer | null> {
  const settings = supabaseConfig();
  if (!settings) return null;
  const query = new URLSearchParams(Object.entries(args).flatMap(([key, value]) => (value === null ? [] : [[key, String(value)]])));
  const response = await fetch(`${settings.url}/rest/v1/rpc/${name}${query.size ? `?${query}` : ''}`, {
    headers: { apikey: settings.publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
    ...how,
  });
  // An answer that is no JSON is a failure, never “null”: that is what the database says when nothing was saved.
  const body: unknown = await response.json().catch(() => { if (response.ok) throw new Error(`${name}: not JSON`); return null; });
  if (response.ok) return { data: body, error: null };
  const error = { code: (body as { code?: string } | null)?.code, message: `${name}: HTTP ${response.status}` };
  if (beforeMigration(error)) return { data: null, error };
  throw new Error(error.message);
}
