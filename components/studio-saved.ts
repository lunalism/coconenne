// Filters the operator gave a name to. Kept in this browser; the list and the dashboard read the same ones.
import { noFilter, readFilter, type CatalogFilter } from '@/lib/admin/catalog';

export type SavedFilter = { name: string; filter: Omit<CatalogFilter, 'view'> };
const key = 'cn-studio-filters';
export function savedFilters(): SavedFilter[] {
  try { const kept: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(kept) ? kept.flatMap((one) => (one && typeof one.name === 'string' && one.name && one.filter && typeof one.filter === 'object' ? [{ name: one.name.slice(0, 24), filter: readFilter({ ...noFilter, ...one.filter }) }] : [])).slice(0, 12) : []; } catch { return []; }
}
export const storeFilters = (list: readonly SavedFilter[]) => { try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* not kept then */ } };
