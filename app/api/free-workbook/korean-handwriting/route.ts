import { Readable } from 'node:stream';
import { koreanFreeAvailable, readStream } from '@/lib/delivery/korean-free-workbook';
import { koreanFreeEntry } from '@/lib/i18n/catalog/korean-series';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fileName = 'COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf';
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

function headers() {
  return {
    'Content-Type': 'application/pdf',
    'Content-Length': String(koreanFreeEntry.source.bytes),
    'Content-Disposition': `attachment; filename="${fileName}"`,
    // Local review delivery: never stored by a shared cache, never indexed.
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex',
    'X-Content-Type-Options': 'nosniff',
  };
}

/**
 * The complete original PDF of the English-explained free workbook, unchanged, without sign-in (local review only).
 * 404 unless review access is on and the file's size and SHA-256 match the owner catalog
 * (lib/delivery/korean-free-workbook.ts). Independent of storefront language publication.
 */
export async function GET() {
  const access = await koreanFreeAvailable();
  if (!access) return notFound();
  return new Response(Readable.toWeb(readStream(access.file)) as ReadableStream, { headers: headers() });
}

export async function HEAD() {
  return (await koreanFreeAvailable()) ? new Response(null, { headers: headers() }) : notFound();
}
