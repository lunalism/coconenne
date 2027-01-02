import { mediaTag } from '@/lib/cache/tags';
import { adminForAction } from '@/lib/auth/session';
import { byteRange } from '@/lib/content/media-path';
import { videoOpen } from '@/lib/content/video-open';
import { isUuid } from '@/lib/commerce/labels';
import { supabaseConfig } from '@/lib/supabase/config';
import { createServiceClient } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';
const missing = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });

/**
 * One picture or video of the private bucket content-media. Sent only while a published text uses it (public.media_object), or to
 * the operator. The host keeps a public one under the tag `content-media`, which Studio expires with every change to texts, so a
 * file is gone from its address when the project that showed it is. The browser keeps it five minutes at most.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; size: string }> }) {
  const { id, size } = await params, service = createServiceClient(), settings = supabaseConfig();
  if (!isUuid(id) || !/^(original|[1-9]\d{2,3})$/.test(size) || !service || !settings) return missing();
  const { data, error } = await service.rpc('media_object', { p_id: id });
  const file = data as { mime: string; paths: Record<string, string>; public: boolean } | null;
  const path = file?.paths[size];
  if (error || !file || !path) return missing();
  const video = file.mime === 'video/mp4', open = file.public && (!video || await videoOpen(id));
  if (!open && !(await adminForAction()).ok) return missing();
  const headers = new Headers();
  const asked = video ? request.headers.get('range') : null;
  const { data: signed } = await service.storage.from('content-media').createSignedUrl(path, 60);
  if (!signed?.signedUrl) return missing();
  const range = asked && byteRange(asked, Number.MAX_SAFE_INTEGER) ? asked : null;
  // Twenty seconds for an answer. A video may take longer to watch than that, and ends when the visitor leaves.
  const late = new AbortController(), timer = setTimeout(() => late.abort(), 20000);
  const source = await fetch(signed.signedUrl, { cache: 'no-store', headers: range ? { Range: range } : {}, signal: video ? AbortSignal.any([late.signal, request.signal]) : AbortSignal.timeout(20000) }).finally(() => clearTimeout(timer));
  if (!source.ok || !source.body) return missing();
  headers.set('Content-Type', file.mime);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  headers.set('Content-Disposition', 'inline');
  for (const name of ['content-length', 'content-range']) { const value = source.headers.get(name); if (value) headers.set(name, value); }
  if (video) headers.set('Accept-Ranges', 'bytes');
  if (!open) headers.set('X-Robots-Tag', 'noindex');
  headers.set('Cache-Control', open ? 'public, max-age=300' : 'private, no-store');
  // Pieces of a video are not kept: the host would have to tell one range from another.
  // Each host reads its own two headers and drops them; updateTag (lib/cache/refresh.ts) expires what carries the tag on both.
  if (open && !video) {
    headers.set('Netlify-CDN-Cache-Control', 'public, s-maxage=2592000, durable'); headers.set('Netlify-Cache-Tag', mediaTag);
    headers.set('Vercel-CDN-Cache-Control', 'public, s-maxage=2592000'); headers.set('Vercel-Cache-Tag', mediaTag);
  }
  return new Response(source.body, { status: source.status === 206 ? 206 : 200, headers });
}
