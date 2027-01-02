import 'server-only';
import { publicFetch } from '@/lib/cache/read';
import { ages, contentTag, tags } from '@/lib/cache/tags';
import { bookKeys } from '@/lib/content/defaults';
import { supabaseConfig } from '@/lib/supabase/config';

type Row = { key: string; shown: boolean; content?: unknown };
const naming = async (kind: 'product' | 'item' | 'project', id: string) => {
  const answer = await publicFetch('content_public', { p_kind: kind }, { next: { revalidate: ages.list, tags: [tags.all, contentTag(kind)] } });
  if (!answer || answer.error) throw new Error(`video: ${kind} could not be read`);
  return (answer.data as Row[]).filter((row) => row.shown && JSON.stringify(row.content ?? '').includes(id)).map((row) => row.key);
};
/** Of these products, those without a page: not a workbook of the code, and no published row that a visitor may read. */
export async function closedProducts(keys: readonly string[]): Promise<ReadonlySet<string>> {
  const settings = supabaseConfig(), asked = [...new Set(keys)].filter((key) => !bookKeys.includes(key) && /^[a-z0-9-]{1,80}$/.test(key));
  if (!asked.length || !settings) return new Set();
  const response = await fetch(`${settings.url}/rest/v1/products?select=slug&status=eq.published&slug=in.(${asked.join(',')})`, { headers: { apikey: settings.publishableKey, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`video: products: HTTP ${response.status}`);
  const there = new Set((await response.json() as { slug: string }[]).map((row) => row.slug));
  return new Set(asked.filter((key) => !there.has(key)));
}
/**
 * Whether a visitor can come to a page with this video. The database answers for what is hidden in Studio (private.media_used), but does
 * not look at the status of a product row: a diary taken back there has no page, and its video is not sent either. False when it cannot be told.
 */
export async function videoOpen(id: string): Promise<boolean> {
  try {
    const products = await naming('product', id), closed = await closedProducts(products);
    if (products.some((key) => !closed.has(key)) || !products.length) return true;
    return (await Promise.all([naming('item', id), naming('project', id)])).some((keys) => keys.length > 0);
  } catch (error) { console.error(error instanceof Error ? error.message : 'video: unknown'); return false; }
}
