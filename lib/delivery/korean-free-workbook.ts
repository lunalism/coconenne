import 'server-only';
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { koreanFreeEntry } from '@/lib/i18n/catalog/korean-series';
import { koreanFreeAccessFrom, koreanFreePageFile, type KoreanFreeAccess } from '@/lib/delivery/korean-free-access';

export { koreanFreeAccessFrom, koreanFreePageFile, type KoreanFreeAccess };

/**
 * Delivery of Beautiful Korean Handwriting, the English-explained free workbook (owner file v1.0), for local review
 * only. Workbook availability is its own setting, independent of which storefront languages are published.
 *
 * - The original PDF stays where the owner keeps it; nothing is copied into `public/` or into the repository.
 * - Page images are rendered beforehand (read-only) into a git-ignored folder outside `public/`.
 * - Both are served only through route handlers that check access on every request; with access off they answer
 *   404, so neither a static URL nor the image optimizer can reach the file.
 * - The PDF is served only after its byte size and SHA-256 match the owner catalog; a changed file is refused.
 */
export function koreanFreeAccess(): KoreanFreeAccess {
  return koreanFreeAccessFrom(process.env, process.cwd());
}

let verified: { key: string; ok: boolean } | null = null;

/** True when the configured file is exactly the catalog's v1.0 (size and SHA-256), cached per path, size and mtime. */
export async function koreanFreeFileVerified(file: string): Promise<boolean> {
  let key: string;
  try {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size !== koreanFreeEntry.source.bytes) return false;
    key = `${file}:${stat.size}:${stat.mtimeMs}`;
  } catch {
    return false;
  }
  if (verified?.key === key) return verified.ok;
  const sha = createHash('sha256').update(await readFile(file)).digest('hex');
  const ok = sha === koreanFreeEntry.source.sha256;
  if (!ok) console.error('korean free workbook: SHA-256 does not match the catalog; delivery refused');
  verified = { key, ok };
  return ok;
}

/** The page is offered (viewer and download) only when access is on and the file is verified. */
export async function koreanFreeAvailable(): Promise<Extract<KoreanFreeAccess, { state: 'preview' }> | null> {
  const access = koreanFreeAccess();
  if (access.state !== 'preview') return null;
  return (await koreanFreeFileVerified(access.file)) ? access : null;
}

export function readStream(file: string) {
  return createReadStream(file);
}

/** Resolve a page image inside the pages folder, never outside it. */
export function pageImagePath(pages: string, name: string): string | null {
  const path = resolve(join(pages, name));
  const inside = relative(resolve(pages), path);
  return inside && !inside.startsWith('..') && !isAbsolute(inside) ? path : null;
}
