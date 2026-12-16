import { Readable } from 'node:stream';
import { koreanFreeFile, koreanFreeReview, readStream } from '@/lib/delivery/korean-free-workbook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

function headers() {
  return {
    'Content-Type': 'application/pdf',
    'Content-Length': String(koreanFreeFile.bytes),
    'Content-Disposition': `attachment; filename="${koreanFreeFile.file}"`,
    // Local review delivery: never stored by a shared cache, never indexed.
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex',
    'X-Content-Type-Options': 'nosniff',
  };
}

/**
 * The complete original PDF of the English-explained free workbook, unchanged, without sign-in (local review only).
 * 404 unless review access is on and the file's size and SHA-256 match the generated catalog
 * (lib/delivery/korean-free-workbook.ts). Never used once the workbook is published: the page then links the public
 * Storage copy directly, and this route stays 404 (review access is refused on Vercel production). Independent of
 * storefront language publication.
 */
export async function GET() {
  const review = await koreanFreeReview();
  if (!review) return notFound();
  return new Response(Readable.toWeb(readStream(review.file)) as ReadableStream, { headers: headers() });
}

export async function HEAD() {
  return (await koreanFreeReview()) ? new Response(null, { headers: headers() }) : notFound();
}
