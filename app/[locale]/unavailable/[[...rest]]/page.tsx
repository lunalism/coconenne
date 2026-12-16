import { notFound } from 'next/navigation';

/**
 * Any path that no page matches, in every storefront language: the proxy rewrites unknown paths to
 * /<locale>/unavailable/… (lib/i18n/routing.ts). Renders app/[locale]/not-found.tsx inside the site layout, in the
 * visitor's language. A static segment, so 404 pages do not list the site's other sections (see koreanSections).
 */
export default function Unknown() {
  notFound();
}
