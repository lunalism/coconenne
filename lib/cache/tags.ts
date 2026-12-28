// Names of what a stored page was made from. A change in Studio expires exactly these (lib/cache/refresh.ts). Pure module.
export const tags = {
  /** Products as the database lists them: titles, prices, publication (public.catalog_sale). */
  catalog: 'catalog-sale',
  /** Addresses, prices and state on outside platforms (public.external_sale). */
  offers: 'offers',
  policies: 'policies',
  seller: 'seller',
  hosting: 'hosting',
  languages: 'storefront-locales',
  /** When the next planned publication is due. */
  schedule: 'schedule',
  /** Every stored page, for “refresh everything” in Studio. */
  all: 'public-pages',
} as const;
/** Texts and pictures managed in Studio, one name per kind (home, projects, products, ...). */
export const contentTag = (kind: string) => `content-${kind}`;
/** The host's copies of pictures and videos (app/api/media). */
export const mediaTag = 'content-media';
/** Longest age of an answer, in seconds. Studio changes do not wait for it. */
export const ages = { site: 600, list: 300, detail: 60 } as const;
