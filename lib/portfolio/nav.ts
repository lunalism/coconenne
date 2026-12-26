// Which main-menu entry a page belongs to. Pure module: the header and node --test use it.

/** Pages that live under another entry's name: the store's catalogs share one entry, the typeface is a project. */
const families: Record<string, readonly string[]> = {
  '/books': ['/books', '/diaries', '/free-workbook'],
  '/projects': ['/projects', '/fonts/fumiune'],
};

/**
 * aria-current of a menu link on a page (locale-independent paths, no query): 'page' for the page itself, 'true' for a
 * page inside that section. `section` is the catalog a database product page names for itself (<NavSection>).
 */
export function navCurrent(href: string, pathname: string, section: string | null = null): 'page' | 'true' | undefined {
  if (pathname === href) return 'page';
  const inside = (path: string) => (families[href] ?? [href]).some((base) => path === base || path.startsWith(`${base}/`));
  return inside(pathname) || (section !== null && inside(section)) ? 'true' : undefined;
}
