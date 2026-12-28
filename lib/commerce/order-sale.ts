import 'server-only';
import { beforeMigration } from '@/lib/cache/read';
import { saleItems, type SaleItem, type SaleRow } from '@/lib/commerce/readiness';
import { salesMode } from '@/lib/site/switches';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * What can be ordered right now, for server actions. lib/commerce/sale.ts is for pages: it asks which page it is on (stored or
 * not, which language), and Next.js ends an action that asks that, even when the error is caught. Read fresh, never kept; the
 * database checks price and publication again when it makes the order.
 */
export async function orderSale(): Promise<{ known: boolean; items: ReadonlyMap<string, SaleItem>; prices: ReadonlyMap<string, number> }> {
  const none = { items: new Map<string, SaleItem>(), prices: new Map<string, number>() };
  const supabase = salesMode() === 'external' ? null : await createSupabaseServerClient();
  if (!supabase) return { known: true, ...none };
  const [sale, texts] = await Promise.all([supabase.rpc('catalog_sale'), supabase.rpc('content_public', { p_kind: 'product' })]);
  if (sale.error || (texts.error && !beforeMigration(texts.error))) { console.error(`Order check failed: ${sale.error?.code ?? texts.error?.code ?? 'unknown'}`); return { known: false, ...none }; }
  const hidden = new Set(((texts.data ?? []) as { key: string; shown: boolean }[]).filter((row) => !row.shown).map((row) => row.key));
  const items = new Map([...saleItems((sale.data ?? []) as SaleRow[])].filter(([slug]) => !hidden.has(slug)));
  return { known: true, items, prices: new Map([...items].filter(([, item]) => item.orderable).map(([slug, item]) => [slug, item.price as number])) };
}
