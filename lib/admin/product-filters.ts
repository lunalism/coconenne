// Studio → 상품 list: filters, canonical URLs and the edit route (DEC-072). Pure module, unit-tested (tests/product-filters.test.ts).
//
// URL pattern:   /studio/products[?<filters>][&page=N]            the list
//                /studio/products/<slug>[?<filters>][&tab=<tab>]  the same list with one product's edit drawer open
// Filters use structured fields only (category code, status, price set or not, product readiness, diary details,
// workbook languages and issue month); nothing matches free text. Keys appear in one fixed order, empty and default
// values are omitted, and a value that cannot be valid is dropped, so one list state has exactly one URL.
// The slug in the path is the product's fixed public address, not a secret; Studio pages and every server action
// re-check operator authorization regardless of what the URL says.

export type CategoryKind = 'workbook' | 'diary' | 'font';
export type ProductStatus = 'draft' | 'published' | 'archived';
export const productStatuses: readonly ProductStatus[] = ['draft', 'published', 'archived'];

/** Filter keys in canonical order. `none` means "not set" (미설정) where a field is optional. */
export const filterKeys = ['category', 'status', 'price', 'ready', 'duration', 'format', 'year', 'colour', 'series', 'target', 'explain', 'month'] as const;
export type FilterKey = (typeof filterKeys)[number];
export type ProductFilter = Record<FilterKey, string>;
export const emptyFilter: ProductFilter = Object.fromEntries(filterKeys.map((key) => [key, ''])) as ProductFilter;

/** Which kind a key belongs to (common keys apply to every category). */
export const keyKind: Partial<Record<FilterKey, CategoryKind>> = {
  duration: 'diary', format: 'diary', year: 'diary', colour: 'diary', series: 'diary',
  target: 'workbook', explain: 'workbook', month: 'workbook',
};
export const drawerTabs = ['basic', 'images', 'pdf', 'publish'] as const;
export type DrawerTab = (typeof drawerTabs)[number];

const LANGUAGE = /^[a-z]{2,3}$/;
const SERIES = /^[a-z][a-z0-9-]{1,39}$/;
const SLUG = /^[a-z0-9-]{1,63}$/;
/** Paths under /studio/products that are pages, never product slugs. */
const RESERVED = new Set(['new', 'bulk', 'series']);

type Source = URLSearchParams | Record<string, string | string[] | undefined> | null | undefined;
const read = (source: Source, key: string) => {
  if (!source) return '';
  const value = source instanceof URLSearchParams ? source.get(key) : source[key];
  return (Array.isArray(value) ? value[0] : value ?? '').trim();
};

/**
 * Parses list filters. Unknown or malformed values are dropped (never guessed). A kind-specific key is kept only
 * when the chosen category is of that kind, or when no category is chosen (then it simply matches nothing else).
 */
export function parseFilter(source: Source, categories: readonly { code: string; kind: CategoryKind }[]): ProductFilter {
  const out = { ...emptyFilter };
  const category = read(source, 'category');
  const chosen = categories.find((item) => item.code === category);
  if (chosen) out.category = chosen.code;
  const valid: Record<FilterKey, (value: string) => boolean> = {
    category: () => true,
    status: (v) => (productStatuses as readonly string[]).includes(v),
    price: (v) => v === 'none' || v === 'set',
    ready: (v) => v === 'ready' || v === 'blocked',
    duration: (v) => v === 'none' || (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 60),
    format: (v) => v === 'dated' || v === 'undated',
    year: (v) => /^\d{4}$/.test(v) && Number(v) >= 2000 && Number(v) <= 2100,
    colour: (v) => v.length >= 1 && v.length <= 40,
    series: (v) => v === 'none' || SERIES.test(v),
    target: (v) => v === 'none' || LANGUAGE.test(v),
    explain: (v) => v === 'none' || LANGUAGE.test(v),
    month: (v) => v === 'none' || (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 12),
  };
  for (const key of filterKeys) {
    if (key === 'category') continue;
    const value = read(source, key);
    if (!value || !valid[key](value)) continue;
    const kind = keyKind[key];
    if (kind && chosen && chosen.kind !== kind) continue;
    out[key] = key === 'duration' || key === 'month' ? (value === 'none' ? value : String(Number(value))) : value;
  }
  return out;
}

export const activeKeys = (filter: ProductFilter) => filterKeys.filter((key) => filter[key] !== '');

/** Detail fields the filters read (Studio reads every product under RLS as an operator). */
export type FilterDetail = { category: string; duration_months: number | null; dated: boolean | null; year_from: number | null;
  year_to: number | null; colour: string | null; series?: string | null; issue_month: number | null;
  target_language?: string | null; explanation_language?: string | null };
export type FilterProduct = { status: string; price_krw: number | null; ready: boolean };

const years = (detail: FilterDetail) => {
  if (detail.dated !== true || detail.year_from === null) return [];
  const to = detail.year_to ?? detail.year_from;
  return Array.from({ length: Math.max(0, to - detail.year_from) + 1 }, (_, i) => detail.year_from! + i);
};
const optional = (want: string, have: string | number | null | undefined) =>
  want === 'none' ? have === null || have === undefined || have === '' : String(have ?? '') === want;

/** Whether one product matches every active filter. A product without details matches only common filters. */
export function matches(product: FilterProduct, detail: FilterDetail | undefined, filter: ProductFilter, skip?: FilterKey) {
  const on = (key: FilterKey) => key !== skip && filter[key] !== '';
  if (on('status') && product.status !== filter.status) return false;
  if (on('price') && (filter.price === 'none') !== (product.price_krw === null)) return false;
  if (on('ready') && (filter.ready === 'ready') !== product.ready) return false;
  const needsDetail = filterKeys.some((key) => on(key) && !['status', 'price', 'ready'].includes(key));
  if (!needsDetail) return true;
  if (!detail) return false;
  if (on('category') && detail.category !== filter.category) return false;
  if (on('duration') && !optional(filter.duration, detail.duration_months)) return false;
  if (on('format') && detail.dated !== (filter.format === 'dated')) return false;
  if (on('year') && !years(detail).includes(Number(filter.year))) return false;
  if (on('colour') && (detail.colour ?? '').toLowerCase() !== filter.colour.toLowerCase()) return false;
  if (on('series') && !optional(filter.series, detail.series)) return false;
  if (on('target') && !optional(filter.target, detail.target_language)) return false;
  if (on('explain') && !optional(filter.explain, detail.explanation_language)) return false;
  if (on('month') && !optional(filter.month, detail.issue_month)) return false;
  return true;
}

/**
 * Canonical query for the list (and the edit route): filters in fixed order, then the period (omitted when it is the
 * default 30 days), the page (omitted when 1) and the drawer tab (omitted when 'basic'). Outcome flashes are added by callers.
 */
export function canonicalQuery(filter: ProductFilter, extra: { range?: Record<string, string>; page?: number; tab?: string } = {}) {
  const out = new URLSearchParams();
  for (const key of filterKeys) if (filter[key]) out.set(key, filter[key]);
  const range = extra.range ?? {};
  if (range.range && range.range !== '30d') out.set('range', range.range);
  if (range.from && range.to) { out.set('from', range.from); out.set('to', range.to); }
  if (extra.page && extra.page > 1) out.set('page', String(extra.page));
  if (extra.tab && extra.tab !== 'basic' && (drawerTabs as readonly string[]).includes(extra.tab)) out.set('tab', extra.tab);
  return out;
}

export const productsPath = '/studio/products';
/** True for a value that can be a product slug in the edit route (not one of the fixed pages). */
export const isEditSlug = (value: unknown): value is string => typeof value === 'string' && SLUG.test(value) && !RESERVED.has(value);
/** The list, or the edit route when `slug` is given, with a canonical query. */
export function listUrl(query: URLSearchParams, slug?: string) {
  const path = slug && isEditSlug(slug) ? `${productsPath}/${slug}` : productsPath;
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Selection scope: the filters (not the page, period, drawer or outcome) that decide which products a selection may
 * contain. A selection made under one scope is never applied under another (see components/studio-product-bulk.tsx).
 */
export const selectionScope = (filter: ProductFilter) => canonicalQuery(filter).toString() || 'all';
