import 'server-only';
import { revalidatePath, updateTag } from 'next/cache';
import { studioBase } from '@/lib/admin/paths';
import { pageCacheOn } from '@/lib/cache/routes';
import { contentTag, mediaTag, tags } from '@/lib/cache/tags';

/**
 * What a change in Studio makes out of date. Each name is on the answers it came from and on every stored page made from them
 * (lib/cache/read.ts), so only those pages are made again, at their next visit. Server actions only (updateTag).
 */
const changed = {
  offers: [tags.offers],
  /** A product row: title, price, cover, publication. The sitemap lists published products. */
  products: [tags.catalog],
  policies: [tags.policies, tags.schedule],
  apps: [tags.apps, tags.schedule],
  seller: [tags.seller],
  hosting: [tags.hosting, tags.offers],
  languages: [tags.languages],
  search: [tags.search],
  home: [contentTag('home'), tags.schedule, mediaTag],
  /** Footer, notice and links: on every page. */
  site: [contentTag('site'), tags.schedule],
  /** Its own page, the list, the home page and the sitemap. */
  project: [contentTag('project'), tags.schedule, mediaTag],
  product: [contentTag('product'), tags.schedule, mediaTag],
  series: [contentTag('series'), tags.schedule],
  edition: [contentTag('edition'), tags.schedule],
  colour: [contentTag('colour'), tags.schedule],
  /** Goods registered in Studio: their shelves, pages, series, prices and the sitemap are all made from these four answers. */
  category: [contentTag('category'), tags.schedule], collection: [contentTag('collection'), tags.schedule, mediaTag], item: [contentTag('item'), tags.schedule, mediaTag], pdf: [contentTag('pdf'), tags.schedule, mediaTag],
  /** Everything a visitor sees: “캐시 새로고침” in Studio, and texts that every page shows. */
  everything: [tags.all],
} as const satisfies Record<string, readonly string[]>;
export type Change = keyof typeof changed;

export function refreshPublic(...changes: readonly Change[]): void {
  for (const tag of new Set(changes.flatMap((change) => changed[change] as readonly string[]))) updateTag(tag);
  // Without stored pages every visit reads the database anyway; this clears what the operator's own browser kept.
  if (!pageCacheOn()) revalidatePath('/', 'layout');
  revalidatePath(studioBase, 'layout');
}
