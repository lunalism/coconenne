import 'server-only';
import { revalidatePath, updateTag } from 'next/cache';
import { supabaseConfig } from '@/lib/supabase/config';
import type { CatalogEntry } from '@/lib/seo/policy';

/**
 * Cache tag of the sitemap's catalog read. Studio product actions call updateTag(catalogTag) after any change to a
 * product's publication, so the sitemap follows without a redeploy.
 */
export const catalogTag = 'catalog-sale';

/**
 * Published products for the sitemap: public.catalog_sale() over GET with the publishable key (a stable SQL function
 * granted to anon; the same rows any visitor sees). Cached at most 5 minutes, tagged. Throws on any failure: a
 * sitemap without its products would tell crawlers those pages are gone, so the route answers 503 instead.
 */
export async function publishedCatalog(): Promise<CatalogEntry[]> {
  const settings = supabaseConfig();
  if (!settings) return [];
  const response = await fetch(`${settings.url}/rest/v1/rpc/catalog_sale`, {
    method: 'GET',
    headers: { apikey: settings.publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(3000),
    next: { revalidate: 300, tags: [catalogTag] },
  });
  if (!response.ok) throw new Error(`catalog_sale: HTTP ${response.status}`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error('catalog_sale: malformed answer');
  return rows.filter((row): row is { slug: string; category?: string | null } => typeof row?.slug === 'string' && /^[a-z0-9-]+$/.test(row.slug))
    .map((row) => ({ slug: row.slug, category: typeof row.category === 'string' ? row.category : null }));
}

/**
 * After a Studio product change (publish, unpublish, edit, batch): every storefront page, and the sitemap's catalog
 * read, see the new state on their next request. Server actions only (updateTag).
 */
export function revalidateCatalog() {
  revalidatePath('/', 'layout');
  updateTag(catalogTag);
}
