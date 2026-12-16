import { isAbsolute, relative, resolve } from 'node:path';

type Env = Record<string, string | undefined>;

export type KoreanFreeAccess =
  | { state: 'off'; reason: 'unset' | 'production' | 'invalid-path' | 'public-folder' }
  | { state: 'preview'; file: string; pages: string };

/** Number of pages of the v1.0 file; page images are p01.jpg … p83.jpg (and t01.jpg … thumbnails). */
export const koreanFreePageCount = 83;

/**
 * Whether the English-explained free workbook may be delivered (pure; tested in tests/korean-free-workbook.test.ts).
 *
 * Local review only: both COCONENNE_KOREAN_FREE_REVIEW_FILE (the owner's PDF) and COCONENNE_KOREAN_FREE_REVIEW_PAGES
 * (its rendered pages) must be absolute paths outside the app's `public/` folder, and the setting is refused on
 * Vercel production. There is no public state yet: public distribution needs owner approval and a storage copy
 * (docs/HANDOFF.md). The setting is independent of storefront language publication.
 */
export function koreanFreeAccessFrom(env: Env, appRoot: string): KoreanFreeAccess {
  const file = env.COCONENNE_KOREAN_FREE_REVIEW_FILE?.trim();
  const pages = env.COCONENNE_KOREAN_FREE_REVIEW_PAGES?.trim();
  if (!file || !pages) return { state: 'off', reason: 'unset' };
  if (env.VERCEL_ENV === 'production') return { state: 'off', reason: 'production' };
  if (!isAbsolute(file) || !isAbsolute(pages) || !file.toLowerCase().endsWith('.pdf')) return { state: 'off', reason: 'invalid-path' };
  const publicDir = resolve(appRoot, 'public');
  for (const path of [file, pages]) {
    const inside = relative(publicDir, resolve(path));
    if (inside === '' || (!inside.startsWith('..') && !isAbsolute(inside))) return { state: 'off', reason: 'public-folder' };
  }
  return { state: 'preview', file: resolve(file), pages: resolve(pages) };
}

/** `p01.jpg`–`p83.jpg` (pages) and `t01.jpg`–`t83.jpg` (thumbnails); anything else is not a page. */
export function koreanFreePageFile(name: string): string | null {
  const match = /^([pt])(\d{2})\.jpg$/.exec(name);
  if (!match) return null;
  const page = Number(match[2]);
  return page >= 1 && page <= koreanFreePageCount ? name : null;
}
