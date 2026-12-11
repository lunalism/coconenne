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

/** Studio settings: security (authenticators), payment accounts and product categories. /studio/settings opens security. */
export const studioSettingsPath = `${studioBase}/settings`;
export const studioSecurityPath = `${studioSettingsPath}/security`;
export const studioPaymentAccountsPath = `${studioSettingsPath}/payment-accounts`;
export const studioCategoriesPath = `${studioSettingsPath}/categories`;
export const studioSettingsPages = [
  { key: 'security', name: '보안' },
  { key: 'payment-accounts', name: '입금 계좌' },
  { key: 'categories', name: '상품 분류' },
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

/** A studio page to return to after the second-factor step; anything else falls back to /studio. */
export function safeStudioPath(value: unknown): string {
  if (typeof value !== 'string') return studioBase;
  if (value === studioSecurityPath || value === studioPaymentAccountsPath || value === studioCategoriesPath) return value;
  if (value === `${studioPath('products')}/new` || value === `${studioPath('products')}/bulk`) return value;
  const match = studioSections.find(({ key }) => studioPath(key) === value);
  return match ? studioPath(match.key) : studioBase;
}
