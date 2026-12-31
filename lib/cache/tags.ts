// Names of what a stored page was made from. A change in Studio expires exactly these (lib/cache/refresh.ts). Pure module.
export const tags = {
  /** Products as the database lists them: titles, prices, publication (public.catalog_sale). */
  catalog: 'catalog-sale',
  /** Addresses, prices and state on outside platforms (public.external_sale). */
  offers: 'offers',
  policies: 'policies',
  /** Facts and documents of the apps (public.app_page, app_index). */
  apps: 'apps',
  seller: 'seller',
  hosting: 'hosting',
  languages: 'storefront-locales',
  /** Search and AI crawler settings (public.search_settings). Every page says whether it may be listed. */
  search: 'search-settings',
  /** When the next planned publication is due. */
  schedule: 'schedule',
  /** Every stored page, for “refresh everything” in Studio. */
  all: 'public-pages',
} as const;
/** Texts and pictures managed in Studio, one name per kind (home, projects, products, ...). */
export const contentTag = (kind: string) => `content-${kind}`;
/** The host's copies of pictures and videos (app/api/media). */
export const mediaTag = 'content-media';
/**
 * Longest age of an answer, in seconds. Studio changes and planned ones do not wait for it. A day, because the host makes a visitor
 * wait while it renews a page that is too old: with a few minutes, most visits to a quiet site were such a visit (2 to 4 seconds).
 */
const day = 86400;
export const ages = { site: day, list: day, detail: day } as const;
