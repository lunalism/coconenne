import type { SalesMode } from '../site/switches.ts';
import { drawerTabs, filterKeys, isEditSlug, type DrawerTab } from './product-filters.ts';
// Operator console paths, in one place. The location is not a security boundary: every
// studio page and action authorizes on the server and again in the database (DEC-043).
// Pure module (no Next.js imports) so it can be unit-tested with node --test.

export const studioBase = '/studio';
export const studioMfaPath = `${studioBase}/mfa`;
export const studioSections = [
  { key: '', name: '요약' },
  { key: 'home', name: '홈페이지' },
  { key: 'projects', name: '프로젝트' },
  { key: 'apps', name: '앱' },
  { key: 'orders', name: '주문·입금' },
  { key: 'payments', name: '결제' },
  { key: 'refunds', name: '환불' },
  { key: 'sales', name: '매출' },
  { key: 'products', name: '상품' },
  { key: 'goods', name: '상품 등록' },
  { key: 'texts', name: '상품 문구' },
  { key: 'media', name: '미디어' },
  { key: 'links', name: '판매 링크' },
  { key: 'downloads', name: '다운로드' },
  { key: 'analytics', name: '방문 분석' },
  { key: 'audit', name: '감사 기록' },
] as const;
export type StudioSection = (typeof studioSections)[number]['key'];

export const studioPath = (section: StudioSection = '') => (section ? `${studioBase}/${section}` : studioBase);

/** Texts managed in Studio (lib/content). A project key is its address; a product text is named by kind and key. */
const contentKey = /^[a-z0-9][a-z0-9_-]{0,79}$/;
export const studioProjectPath = (key: string) => `${studioPath('projects')}/${key}`;
/** One app, and one version of one of its documents (Studio → 앱). */
export const studioAppPath = (app: string, document?: string) => `${studioPath('apps')}/${app}${document ? `/${document}` : ''}`;
export const studioTextPath = (kind: 'series' | 'edition' | 'colour' | 'product', key: string) => `${studioPath('texts')}/${kind}/${key}`;
/** Goods registered in Studio alone (migration 37). */
export const studioGoodsPath = (kind: 'category' | 'collection' | 'item' | 'pdf', key: string) => `${studioPath('goods')}/${kind}/${key}`;
export const studioImportPath = `${studioPath('goods')}/import`;
export const studioPreviewPath = `${studioBase}/preview`;
/** The new Studio: every product in one list, the one way to register, and the calculator. */
export const studioCatalogPath = `${studioBase}/catalog`;
export const studioRegisterPath = `${studioBase}/register`;
export const studioPricingPath = `${studioBase}/pricing`;
export const studioGoodsPublishPath = studioPath('goods');
export const studioRegisterOpen = (key: string) => `${studioRegisterPath}?edit=${encodeURIComponent(key)}`;

/** One order in Studio (Telegram notification button, order list links). The id must be a UUID. */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const studioOrderPath = (id: string) => {
  if (!uuidPattern.test(id)) throw new Error('Order id must be a UUID.');
  return `${studioPath('orders')}/${id}`;
};
const orderPathPattern = /^\/studio\/orders\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Studio settings: security (authenticators), payment accounts, product categories, seller/support details, notices and storefront languages. /studio/settings opens security. */
export const studioSettingsPath = `${studioBase}/settings`;
export const studioSecurityPath = `${studioSettingsPath}/security`;
export const studioPaymentAccountsPath = `${studioSettingsPath}/payment-accounts`;
export const studioCategoriesPath = `${studioSettingsPath}/categories`;
export const studioSellerPath = `${studioSettingsPath}/seller`;
export const studioAssistantPath = `${studioSettingsPath}/assistant`;
export const studioNoticesPath = `${studioSettingsPath}/notices`;
export const studioPoliciesPath = `${studioSettingsPath}/policies`;
export const studioPolicyReleasePath = `${studioPoliciesPath}/release`;
export const studioLegalPath = `${studioSettingsPath}/legal`;
export const studioPolicyPath = (id: string) => `${studioPoliciesPath}/${id}`;
export const studioPaymentsSettingsPath = `${studioSettingsPath}/payments`;
export const studioLanguagesPath = `${studioSettingsPath}/languages`;
export const studioSearchPath = `${studioSettingsPath}/search`;
export const studioHolidaysPath = `${studioSettingsPath}/holidays`;
export const studioPrivacyPath = `${studioSettingsPath}/privacy`;
export const studioSitePath = `${studioSettingsPath}/site`;
export const studioReadinessPath = `${studioSettingsPath}/readiness`;
export const studioSettingsPages = [
  { key: 'site', name: '사이트 운영' },
  { key: 'security', name: '보안' },
  { key: 'payment-accounts', name: '입금 계좌' },
  { key: 'payments', name: '카드·간편결제' },
  { key: 'categories', name: '상품 분류' },
  { key: 'seller', name: '판매자·고객지원' },
  { key: 'assistant', name: 'AI 고객상담' },
  { key: 'policies', name: '정책 및 약관' },
  { key: 'legal', name: '일본 법정표시' },
  { key: 'notices', name: '구매·다운로드 안내' },
  { key: 'languages', name: '언어 관리' },
  { key: 'search', name: '검색·AI 노출' },
  { key: 'holidays', name: '영업일' },
  { key: 'privacy', name: '개인정보·탈퇴' },
  { key: 'readiness', name: '판매 준비' },
] as const;
/** What each way of selling has no use for in the menu. */
const unusedSettings: Record<SalesMode, readonly string[]> = { commerce: [], external: ['payment-accounts', 'payments', 'notices'] };
const unusedSections: Record<SalesMode, readonly string[]> = { commerce: ['links', 'goods'], external: ['payments', 'sales'] };
/** Sections about orders made on this site. With outside sales they form their own group, shown while such orders exist. */
const earlierSections: readonly string[] = ['orders', 'refunds', 'downloads'];
/** Texts and pictures of the site; the local review copy (/demo/studio) has none. */
const contentSections: readonly string[] = ['home', 'projects', 'apps', 'goods', 'texts', 'media'];
/** Settings that only orders made on this site need. */
const shopSettings: readonly string[] = ['payment-accounts', 'payments', 'notices', 'holidays', 'privacy'];
/** Studio pages of the preserved own shop: 404 while the switch shop_studio is off (requireAdmin, after it knows the operator). */
export const isShopStudioPath = (path: string) => {
  const [, base, section, page] = path.split(/[?#]/)[0].split('/');
  return base === 'studio' && (section === 'settings' ? shopSettings.includes(page) : ['orders', 'refunds', 'downloads', 'payments', 'sales'].includes(section));
};
/** Settings tabs under `base` (/studio or /demo/studio). */
export const settingsNavFor = (base: string, mode: SalesMode = 'commerce', shop = true) => studioSettingsPages.filter(({ key }) => !unusedSettings[mode].includes(key) && (shop || !shopSettings.includes(key))).map(({ key, name }) => ({ href: `${base}/settings/${key}`, name }));

/**
 * Navigation: the operations sections, then settings (current for any page under <base>/settings).
 * `base` is /studio, or /demo/studio for the local synthetic review copy (same items, never authorized by it).
 */
export const studioNavFor = (base: string, mode: SalesMode = 'commerce', shop = true) => [
  ...studioSections.filter(({ key }) => !unusedSections[mode].includes(key) && (base === studioBase || !contentSections.includes(key)) && (shop || !earlierSections.includes(key))).map(({ key, name }) => {
    const href = key ? `${base}/${key}` : base;
    return { href, name: mode === 'external' && !key ? '대시보드' : name, earlier: mode === 'external' && earlierSections.includes(key), current: (path: string) => path === href || (!!key && path.startsWith(`${href}/`)) };
  }),
  ...(mode === 'external' ? [{ href: `${base}/settings/policies`, name: '정책', earlier: false, current: (path: string) => path.startsWith(`${base}/settings/policies`) },
    { href: `${base}/settings/seller`, name: '사업자 정보', earlier: false, current: (path: string) => path.startsWith(`${base}/settings/seller`) }] : []),
  { href: `${base}/settings/${mode === 'external' ? 'site' : 'security'}`, name: '설정', earlier: false, current: (path: string) => path === `${base}/settings` || (path.startsWith(`${base}/settings/`) && !(mode === 'external' && /\/settings\/(policies|seller)/.test(path))) },
];
export const studioNav = studioNavFor(studioBase);

/** A studio page to return to after the second-factor step (fixed pages or one order by id); anything else falls back to /studio. */
export function safeStudioPath(value: unknown): string {
  if (typeof value !== 'string') return studioBase;
  if (value === studioSecurityPath || value === studioPaymentAccountsPath || value === studioCategoriesPath || value === studioSellerPath || value === studioNoticesPath
    || value === studioLanguagesPath || value === studioHolidaysPath || value === studioPrivacyPath || value === studioReadinessPath
    || value === studioPoliciesPath || value === studioPolicyReleasePath || value === studioLegalPath || value === studioSitePath || value === studioPaymentsSettingsPath) return value;
  // One policy version (lower-case UUID only), so a new login returns to the text being written.
  if (/^\/studio\/settings\/policies\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) return value;
  const text = /^\/studio\/(?:projects|texts\/(?:series|edition|colour|product))\/([^/]+)$/.exec(value);
  if (text && contentKey.test(text[1])) return value;
  if (/^\/studio\/apps\/[a-z][a-z0-9-]{0,39}(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/.test(value)) return value;
  if (value === studioCatalogPath || value === studioRegisterPath || value === studioPricingPath || /^\/studio\/register\?edit=[a-z0-9][a-z0-9-]{0,79}$/.test(value)) return value;
  if (value === studioPreviewPath || value === studioImportPath || /^\/studio\/goods\/(?:category|collection|item|pdf)\/[a-z0-9][a-z0-9-]{0,79}$/.test(value)) return value;
  if (value === `${studioPath('products')}/new` || value === `${studioPath('products')}/bulk` || value === `${studioPath('products')}/series`) return value;
  // One product's edit route (a slug, never one of the fixed pages above), so a reload or a new login reopens its drawer.
  if (/^\/studio\/products\/[a-z0-9-]{1,63}$/.test(value) && !['new', 'bulk', 'series'].includes(value.slice('/studio/products/'.length))) return value;
  // One bulk-registration batch (lower-case UUID only), so a reload or a new login returns to it.
  if (typeof value === 'string' && /^\/studio\/products\/bulk\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) return value;
  // The exact-order view (lower-case UUID only), so a Telegram link survives the second-factor step.
  if (orderPathPattern.test(value)) return value;
  const match = studioSections.find(({ key }) => studioPath(key) === value);
  return match ? studioPath(match.key) : studioBase;
}

/**
 * Studio → 상품 list state carried through the edit drawer and its server actions: filters, period, page, the open
 * product (`edit`, which becomes the path /studio/products/<slug>) and drawer tab. Only these keys survive, each value
 * capped and pattern-checked, so a forged `return` field can neither change the path nor smuggle other parameters.
 * Outcome keys (saved/error) are added by the caller.
 */
export const productListKeys = [...filterKeys, 'range', 'from', 'to', 'page', 'edit', 'tab'] as const;
export const productDrawerTabs = drawerTabs;
export type ProductDrawerTab = DrawerTab;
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
    if (key === 'edit' && !isEditSlug(value)) continue;
    if (key === 'page' && !/^[1-9]\d{0,4}$/.test(value)) continue;
    out.set(key, value);
  }
  return out;
}
/**
 * Where a product action returns: the edit route /studio/products/<slug> when a drawer was open (else the list),
 * with the kept list state, then the outcome. Always a path under /studio/products; never an external URL.
 */
export function productsReturnUrl(raw: unknown, outcome: { saved?: string; error?: string } = {}): string {
  const query = productListQuery(typeof raw === 'string' ? raw : null);
  const slug = query.get('edit') ?? undefined;
  query.delete('edit');
  if (query.get('tab') === 'basic') query.delete('tab');
  if (query.get('range') === '30d') query.delete('range');
  if (outcome.saved) query.set('saved', outcome.saved);
  if (outcome.error) query.set('error', outcome.error);
  const text = query.toString();
  return `${slug ? `${studioPath('products')}/${slug}` : studioPath('products')}${text ? `?${text}` : ''}`;
}
