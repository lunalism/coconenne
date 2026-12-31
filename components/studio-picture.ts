'use client';

import { finishUpload, planUpload } from '@/app/[locale]/studio/media-actions';
import type { StudioMedia } from '@/lib/admin/content';
import { imageWidths, maxImageBytes } from '@/lib/content/media-path';

export type Part = { size: string; blob: Blob };
export type Made = { mime: string; width: number; height: number; parts: Part[] };
/** One picture in every size, drawn in this browser. `source` may be a photograph, a drawing or a page of a PDF. */
export async function sized(source: CanvasImageSource, width: number, height: number, quality = 0.86, widths: readonly number[] = imageWidths): Promise<Made> {
  const make = async (w: number, type: string) => {
    const canvas = document.createElement('canvas'), h = Math.round((height * w) / width);
    canvas.width = w; canvas.height = h;
    const pen = canvas.getContext('2d')!;
    if (type === 'image/jpeg') { pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h); }
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(source, 0, 0, w, h);
    const blob = await new Promise<Blob>((done, stop) => canvas.toBlob((made) => (made ? done(made) : stop(new Error('draw'))), type, quality));
    canvas.width = 0; // Safari keeps the memory of a canvas until it is told
    return blob;
  };
  // A browser that cannot write WebP answers with another type: then every size is JPEG.
  let mime = 'image/webp', original = await make(width, mime);
  if (original.type !== mime) { mime = 'image/jpeg'; original = await make(width, mime); }
  const parts: Part[] = [{ size: 'original', blob: original }];
  for (const w of widths) if (w < width) parts.push({ size: String(w), blob: await make(w, mime) });
  return { mime, width, height, parts };
}
export class SendError extends Error {}
/** Straight to the private bucket, then checked by the server. Throws SendError with words for the operator. */
export async function sendMade(made: Made, name: string, alt: { ko: string; en: string }, say: (text: string) => void = () => {}): Promise<StudioMedia> {
  if (made.mime !== 'video/mp4' && made.parts.some(({ blob }) => blob.size > maxImageBytes)) throw new SendError('줄인 뒤에도 4MB가 넘는 그림입니다. 더 작은 그림을 올려 주세요.');
  const plan = await planUpload(made.mime, made.parts.map(({ size }) => size));
  if (!plan.ok) throw new SendError(plan.message);
  let sent = 0;
  await Promise.all(plan.to.map(async ({ size, url }) => {
    const answer = await fetch(url, { method: 'PUT', headers: { 'Content-Type': made.mime, 'Cache-Control': 'max-age=3600' }, body: made.parts.find((part) => part.size === size)!.blob });
    if (!answer.ok) throw new Error('send');
    say(`올리고 있습니다… (${sent += 1}/${plan.to.length})`);
  }));
  say('올린 파일을 검사하고 있습니다…');
  const done = await finishUpload({ id: plan.id, mime: made.mime, sizes: made.parts.map(({ size }) => size), name: name.replace(/[/\\]/g, ' ').slice(0, 120), width: made.width, height: made.height, alt });
  if (!done.ok) throw new SendError(done.message);
  return done.media;
}
