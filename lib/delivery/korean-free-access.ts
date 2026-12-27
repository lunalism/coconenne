import { isAbsolute, relative, resolve } from 'node:path';
import { isLocal } from '../site/environment.ts';

type Env = Record<string, string | undefined>;

/** The free workbook file the catalog names (lib/i18n/catalog/korean-series-data.ts, generated). */
export type KoreanFreeFile = { file: string; version: string; pages: number; bytes: number; sha256: string };

export type KoreanFreeAccess =
  | { state: 'off'; reason: 'unset' | 'production' | 'invalid-path' | 'public-folder' | 'invalid-url' | 'stale-version' }
  /** Local review: the owner's PDF and its rendered pages on this machine, served through gated route handlers. */
  | { state: 'preview'; file: string; pages: string }
  /** Published: the PDF and the page images in public Supabase Storage, linked directly (never through Vercel). */
  | { state: 'public'; pdf: string; pages: string };

/** `p01.jpg`–`pNN.jpg` (pages) and `t01.jpg`–`tNN.jpg` (thumbnails); anything else is not a page. */
export function koreanFreePageFile(name: string, pageCount: number): string | null {
  const match = /^([pt])(\d{2})\.jpg$/.exec(name);
  if (!match) return null;
  const page = Number(match[2]);
  return page >= 1 && page <= pageCount ? name : null;
}

/** https (or http on a loopback host, for local tests), no credentials, query or fragment. */
function storageUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const loopback = url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password || url.search || url.hash) return null;
  return url;
}

/**
 * Whether and how the English-explained free workbook is delivered (pure; tested in tests/korean-free-workbook.test.ts).
 * Workbook availability is its own setting, independent of storefront language publication.
 *
 * Published (production, after owner approval): COCONENNE_KOREAN_FREE_URL is the public Storage URL of the PDF and
 * COCONENNE_KOREAN_FREE_PAGES_URL the public Storage folder of its page images. Both must be set, https, and name the
 * catalog's current version: the PDF URL must end with the catalog's file name (…_v1.1.pdf) and the folder URL with
 * `/v<version>/`, so a folder of an older version (or an older PDF) is never offered with the current catalog facts.
 *
 * Local review: both COCONENNE_KOREAN_FREE_REVIEW_FILE (the owner's PDF) and COCONENNE_KOREAN_FREE_REVIEW_PAGES (its
 * rendered pages) must be absolute paths outside the app's `public/` folder, and the setting is refused on every
 * deployment. When the published URLs are set too, they win (that is what visitors get).
 */
export function koreanFreeAccessFrom(env: Env, appRoot: string, current: Pick<KoreanFreeFile, 'file' | 'version'>): KoreanFreeAccess {
  const pdfUrl = env.COCONENNE_KOREAN_FREE_URL?.trim();
  const pagesUrl = env.COCONENNE_KOREAN_FREE_PAGES_URL?.trim();
  if (pdfUrl || pagesUrl) {
    const pdf = pdfUrl ? storageUrl(pdfUrl) : null;
    const pages = pagesUrl ? storageUrl(pagesUrl.endsWith('/') ? pagesUrl : `${pagesUrl}/`) : null;
    if (!pdf || !pages) return { state: 'off', reason: 'invalid-url' };
    const name = decodeURIComponent(pdf.pathname.split('/').pop() ?? '');
    if (name !== current.file || !pages.pathname.endsWith(`/v${current.version}/`)) return { state: 'off', reason: 'stale-version' };
    return { state: 'public', pdf: pdf.href, pages: pages.href };
  }
  const file = env.COCONENNE_KOREAN_FREE_REVIEW_FILE?.trim();
  const pages = env.COCONENNE_KOREAN_FREE_REVIEW_PAGES?.trim();
  if (!file || !pages) return { state: 'off', reason: 'unset' };
  if (!isLocal(env)) return { state: 'off', reason: 'production' };
  if (!isAbsolute(file) || !isAbsolute(pages) || !file.toLowerCase().endsWith('.pdf')) return { state: 'off', reason: 'invalid-path' };
  const publicDir = resolve(appRoot, 'public');
  for (const path of [file, pages]) {
    const inside = relative(publicDir, resolve(path));
    if (inside === '' || (!inside.startsWith('..') && !isAbsolute(inside))) return { state: 'off', reason: 'public-folder' };
  }
  return { state: 'preview', file: resolve(file), pages: resolve(pages) };
}

/** Whether a page-image manifest (scripts/korean-handwriting.mjs free) was rendered from exactly this file. */
export function manifestMatches(manifest: unknown, current: KoreanFreeFile): boolean {
  if (!manifest || typeof manifest !== 'object') return false;
  const { source, images } = manifest as { source?: Record<string, unknown>; images?: unknown };
  if (!source || source.sha256 !== current.sha256 || source.bytes !== current.bytes || source.file !== current.file) return false;
  return Array.isArray(images) && images.length === current.pages * 2;
}
