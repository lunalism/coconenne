// Address of a picture or video managed in Studio (app/api/media/[id]/[size]). Pure module. A new file has a new id, so no copy
// kept by a browser or by the host can stand in for it.
export type Media = { id: string; kind: 'image' | 'video'; mime: string; bytes: number; width: number; height: number; alt: Partial<Record<'ko' | 'en' | 'ja', string>>; sizes: number[]; /** Also in the public bucket of product pictures (migration 38). */ shared?: boolean };
export const mediaPath = (id: string, size: number | 'original' = 'original') => `/api/media/${id}/${size}`;

export const imageWidths = [480, 960, 1600] as const;
/** Covers and pages of a PDF are shown as small as a stamp as well. */
export const goodsWidths = [160, 320, 640, 960, 1600] as const;
export const maxImageBytes = 4 * 1024 * 1024;
export const maxVideoBytes = 20 * 1024 * 1024;
/** What a file really is, from its first bytes; its name and the browser's word do not count. */
export function sniff(head: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | null {
  const text = String.fromCharCode(...head.slice(0, 16));
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp';
  return text.slice(4, 8) === 'ftyp' ? 'video/mp4' : null;
}
/** One “bytes=” range of a known length; null for none or one that cannot be served. */
export function byteRange(header: string | null, length: number): { from: number; to: number } | null {
  const found = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!found || (!found[1] && !found[2])) return null;
  const from = found[1] ? Number(found[1]) : Math.max(0, length - Number(found[2])), to = found[1] && found[2] ? Math.min(Number(found[2]), length - 1) : length - 1;
  return from <= to && from < length ? { from, to } : null;
}
