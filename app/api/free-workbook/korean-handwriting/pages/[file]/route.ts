import { readFile } from 'node:fs/promises';
import { koreanFreeAvailable, koreanFreePageFile, pageImagePath } from '@/lib/delivery/korean-free-workbook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

/**
 * One page image (p01.jpg … p83.jpg) or thumbnail (t01.jpg … t83.jpg) of the English-explained free workbook, for the
 * page viewer. Same gate as the PDF: 404 unless review access is on and the PDF is verified. Images are read from the
 * git-ignored review folder, never from `public/`, and are not cached by shared caches.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const name = koreanFreePageFile((await params).file);
  if (!name) return notFound();
  const access = await koreanFreeAvailable();
  if (!access) return notFound();
  const path = pageImagePath(access.pages, name);
  if (!path) return notFound();
  try {
    const body = await readFile(path);
    return new Response(new Uint8Array(body), { headers: {
      'Content-Type': 'image/jpeg', 'Content-Length': String(body.length),
      'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return notFound();
  }
}
