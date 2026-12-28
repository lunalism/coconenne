import 'server-only';
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { saleControls } from '@/lib/commerce/controls-server';
import { switchedOn } from '@/lib/site/switches';
import { koreanFreeEntry } from '@/lib/i18n/catalog/korean-series';
import { koreanFreeAccessFrom, koreanFreePageFile, manifestMatches, type KoreanFreeAccess, type KoreanFreeFile } from '@/lib/delivery/korean-free-access';

export { koreanFreeAccessFrom, type KoreanFreeAccess };

/**
 * Delivery of Beautiful Korean Handwriting, the English-explained free workbook (the file the generated catalog names,
 * v1.1). Workbook availability is its own setting, independent of which storefront languages are published.
 *
 * - Published: the PDF and page images live in public Supabase Storage and the page links to them directly, so the
 *   11.4 MB file never passes through a server function. Uploading is publication (scripts/korean-free-upload.mjs).
 * - Local review: the original PDF stays where the owner keeps it; page images are rendered beforehand (read-only)
 *   into a git-ignored folder outside `public/`. Both are served only through route handlers that check access on
 *   every request; with access off they answer 404, so neither a static URL nor the image optimizer can reach them.
 *   The PDF is served only after its size and SHA-256 match the catalog, and the images only when their manifest was
 *   rendered from that same file (so images of an earlier version are never shown).
 */
export const koreanFreeFile: KoreanFreeFile = {
  file: koreanFreeEntry.source.file, version: koreanFreeEntry.source.version, pages: koreanFreeEntry.source.pages,
  bytes: koreanFreeEntry.source.bytes, sha256: koreanFreeEntry.source.sha256,
};

export function koreanFreeAccess(): KoreanFreeAccess {
  if (!switchedOn('free_downloads')) return { state: 'off', reason: 'unset' };
  return koreanFreeAccessFrom(process.env, process.cwd(), koreanFreeFile);
}

export const koreanFreePage = (name: string) => koreanFreePageFile(name, koreanFreeFile.pages);

let verified: { key: string; ok: boolean } | null = null;

/** True when the review PDF is exactly the catalog's file (size and SHA-256) and its page images were rendered from
 * it; cached per path, size and modification time of both. */
async function reviewVerified(file: string, pages: string): Promise<boolean> {
  let key: string;
  const manifestPath = join(pages, 'manifest.json');
  try {
    const stat = statSync(file);
    const manifest = statSync(manifestPath);
    if (!stat.isFile() || stat.size !== koreanFreeFile.bytes) return false;
    key = `${file}:${stat.size}:${stat.mtimeMs}:${manifestPath}:${manifest.mtimeMs}`;
  } catch {
    return false;
  }
  if (verified?.key === key) return verified.ok;
  const sha = createHash('sha256').update(await readFile(file)).digest('hex');
  let manifest: unknown = null;
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch {
    manifest = null;
  }
  const ok = sha === koreanFreeFile.sha256 && manifestMatches(manifest, koreanFreeFile);
  if (!ok) console.error('korean free workbook: the review file or its page images do not match the catalog; delivery refused');
  verified = { key, ok };
  return ok;
}

/** How the page offers the workbook (null: not available, the page says “coming soon”). */
export type KoreanFreeDelivery = { kind: 'review' | 'public'; pdf: string; pageBase: string };

/** The routes the review state serves (app/api/free-workbook/korean-handwriting). */
export const koreanFreeReviewPdf = '/api/free-workbook/korean-handwriting';
const reviewPages = '/api/free-workbook/korean-handwriting/pages/';

export async function koreanFreeAvailable(): Promise<KoreanFreeDelivery | null> {
  if (!(await saleControls()).free) return null;
  const access = koreanFreeAccess();
  if (access.state === 'public') {
    // Supabase Storage answers with Content-Disposition: attachment and this file name when `download` is given.
    const pdf = new URL(access.pdf);
    pdf.searchParams.set('download', koreanFreeFile.file);
    return { kind: 'public', pdf: pdf.href, pageBase: access.pages };
  }
  if (access.state !== 'preview') return null;
  return (await reviewVerified(access.file, access.pages)) ? { kind: 'review', pdf: koreanFreeReviewPdf, pageBase: reviewPages } : null;
}

/** The review file and pages folder, only while local review access is on and verified (the gated routes). */
export async function koreanFreeReview(): Promise<{ file: string; pages: string } | null> {
  const access = koreanFreeAccess();
  if (access.state !== 'preview') return null;
  return (await reviewVerified(access.file, access.pages)) ? { file: access.file, pages: access.pages } : null;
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
