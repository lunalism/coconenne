import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CategoryRow } from '@/lib/admin/products';

/** Categories as Studio lists them (public.studio_categories: full Studio authorization in SQL). */
export async function studioCategories(supabase: SupabaseClient): Promise<{ ok: true; rows: CategoryRow[] } | { ok: false; code: string }> {
  const { data, error } = await supabase.rpc('studio_categories');
  if (error) return { ok: false, code: error.code ?? 'CN_UNKNOWN' };
  return { ok: true, rows: ((data ?? []) as CategoryRow[]).map((row) => ({ ...row, next_number: Number(row.next_number), product_count: Number(row.product_count) })) };
}
