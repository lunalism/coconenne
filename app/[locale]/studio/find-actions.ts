'use server';

import { studioCatalog } from '@/lib/admin/catalog-server';
import { adminForAction } from '@/lib/auth/session';

/** Names and addresses of all products, for the search of Studio (⌘K). Read once, when the search is first opened. */
export async function findProducts(): Promise<{ ok: true; rows: { name: string; also: string; note: string; href: string }[]; failed: string[] } | { ok: false }> {
  const gate = await adminForAction();
  if (!gate.ok) return { ok: false };
  const { rows, failed } = await studioCatalog(gate.supabase, false);
  return { ok: true, failed, rows: rows.map((row) => ({ name: row.name, also: `${row.also} ${row.key} ${row.series}`, note: `${row.status}${row.language ? ` · ${row.language.toUpperCase()}` : ''}`, href: row.edit })) };
}
