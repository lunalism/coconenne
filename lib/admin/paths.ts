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
  { key: 'audit', name: '감사 기록' },
] as const;
export type StudioSection = (typeof studioSections)[number]['key'];

export const studioPath = (section: StudioSection = '') => (section ? `${studioBase}/${section}` : studioBase);

/** A studio page to return to after the second-factor step; anything else falls back to /studio. */
export function safeStudioPath(value: unknown): string {
  if (typeof value !== 'string') return studioBase;
  const match = studioSections.find(({ key }) => studioPath(key) === value);
  return match ? studioPath(match.key) : studioBase;
}
