// Operator console paths, in one place. The location is not a security boundary: every
// studio page and action authorizes on the server and again in the database (DEC-043).
// Pure module (no Next.js imports) so it can be unit-tested with node --test.

export const studioBase = '/studio';
export const studioMfaPath = `${studioBase}/mfa`;
export const studioSections = [
  { key: '', name: '요약' },
  { key: 'orders', name: '주문·입금' },
  { key: 'products', name: '상품' },
  { key: 'downloads', name: '다운로드' },
  { key: 'analytics', name: '방문 분석' },
  { key: 'audit', name: '감사 기록' },
] as const;
export type StudioSection = (typeof studioSections)[number]['key'];

export const studioPath = (section: StudioSection = '') => (section ? `${studioBase}/${section}` : studioBase);

/** One order in Studio (Telegram notification button, order list links). The id must be a UUID. */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const studioOrderPath = (id: string) => {
  if (!uuidPattern.test(id)) throw new Error('Order id must be a UUID.');
  return `${studioPath('orders')}/${id}`;
};
const orderPathPattern = /^\/studio\/orders\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Studio settings: security (authenticators), payment accounts, product categories, seller/support details and notices. /studio/settings opens security. */
export const studioSettingsPath = `${studioBase}/settings`;
export const studioSecurityPath = `${studioSettingsPath}/security`;
export const studioPaymentAccountsPath = `${studioSettingsPath}/payment-accounts`;
export const studioCategoriesPath = `${studioSettingsPath}/categories`;
export const studioSellerPath = `${studioSettingsPath}/seller`;
export const studioNoticesPath = `${studioSettingsPath}/notices`;
export const studioSettingsPages = [
  { key: 'security', name: '보안' },
  { key: 'payment-accounts', name: '입금 계좌' },
  { key: 'categories', name: '상품 분류' },
  { key: 'seller', name: '판매자·고객지원' },
  { key: 'notices', name: '구매·다운로드 안내' },
] as const;
/** Settings tabs under `base` (/studio or /demo/studio). */
export const settingsNavFor = (base: string) => studioSettingsPages.map(({ key, name }) => ({ href: `${base}/settings/${key}`, name }));

/**
 * Navigation: the operations sections, then settings (current for any page under <base>/settings).
 * `base` is /studio, or /demo/studio for the local synthetic review copy (same items, never authorized by it).
 */
export const studioNavFor = (base: string) => [
  ...studioSections.map(({ key, name }) => {
    const href = key ? `${base}/${key}` : base;
    return { href, name, current: (path: string) => path === href || (!!key && path.startsWith(`${href}/`)) };
  }),
  { href: `${base}/settings/security`, name: '설정', current: (path: string) => path === `${base}/settings` || path.startsWith(`${base}/settings/`) },
];
export const studioNav = studioNavFor(studioBase);

/** A studio page to return to after the second-factor step (fixed pages or one order by id); anything else falls back to /studio. */
export function safeStudioPath(value: unknown): string {
  if (typeof value !== 'string') return studioBase;
  if (value === studioSecurityPath || value === studioPaymentAccountsPath || value === studioCategoriesPath || value === studioSellerPath || value === studioNoticesPath) return value;
  if (value === `${studioPath('products')}/new` || value === `${studioPath('products')}/bulk`) return value;
  // The exact-order view (lower-case UUID only), so a Telegram link survives the second-factor step.
  if (orderPathPattern.test(value)) return value;
  const match = studioSections.find(({ key }) => studioPath(key) === value);
  return match ? studioPath(match.key) : studioBase;
}

/**
 * Studio → 상품 list state carried through the edit drawer and its server actions: filters, range,
 * the open product (`edit`) and drawer tab. Only these keys survive, each value capped, so a forged
 * `return` field can neither change the path nor smuggle other parameters. Outcome keys (saved/error)
 * are added by the caller.
 */
export const productListKeys = ['range', 'from', 'to', 'category', 'format', 'year', 'colour', 'edit', 'tab'] as const;
export const productDrawerTabs = ['basic', 'images', 'pdf', 'publish'] as const;
export type ProductDrawerTab = (typeof productDrawerTabs)[number];
export function productListQuery(input: string | URLSearchParams | Record<string, string | undefined> | null | undefined,
  drop: readonly string[] = []): URLSearchParams {
  const source = input instanceof URLSearchParams ? input
    : typeof input === 'string' ? new URLSearchParams(input.startsWith('?') ? input.slice(1) : input)
    : new URLSearchParams(Object.entries(input ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const out = new URLSearchParams();
  for (const key of productListKeys) {
    if (drop.includes(key)) continue;
    const value = source.get(key);
    if (value === null || value === '' || value.length > 80) continue;
    if (key === 'tab' && !(productDrawerTabs as readonly string[]).includes(value)) continue;
    if (key === 'edit' && !/^[a-z0-9-]{1,63}$/.test(value)) continue;
    out.set(key, value);
  }
  return out;
}
/** Where a product action returns: /studio/products with the kept list state plus the outcome. */
export function productsReturnUrl(raw: unknown, outcome: { saved?: string; error?: string } = {}): string {
  const query = productListQuery(typeof raw === 'string' ? raw : null);
  if (outcome.saved) query.set('saved', outcome.saved);
  if (outcome.error) query.set('error', outcome.error);
  const text = query.toString();
  return `${studioPath('products')}${text ? `?${text}` : ''}`;
}
