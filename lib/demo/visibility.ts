import { demoEnabled } from './mode';

/**
 * Storefront pages show the synthetic catalog in every mode. Only the opt-in
 * demo can hide items through its SQLite archive table; the store module is
 * loaded lazily so production rendering never opens SQLite.
 */
export async function demoArchivedSlugs(): Promise<Set<string>> {
  if (!demoEnabled()) return new Set();
  const { store } = await import('./store');
  const { books } = await import('../catalog');
  return new Set(books.map(({ slug }) => slug).filter((slug) => store().isArchived(slug)));
}
