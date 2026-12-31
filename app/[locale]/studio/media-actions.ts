'use server';

import { randomUUID } from 'node:crypto';
import type { Failed, StudioMedia } from '@/lib/admin/content';
import { adminForAction } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { goodsWidths, imageWidths, maxImageBytes, maxVideoBytes, sniff } from '@/lib/content/media-path';
import { createServiceClient } from '@/lib/supabase/service';

// Pictures and videos for the site. The browser sends the bytes straight to the private bucket content-media, with addresses
// that work once, for a name chosen here. A file counts only after this server has read its first bytes and its real size.
const bucket = 'content-media';
const fail = (code: string): Failed => ({ ok: false, code, message: errorMessage(code) ?? `처리하지 못했습니다. (${code})` });
const ending: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4' };
const sizeOk = (size: string) => size === 'original' || ([...imageWidths, ...goodsWidths] as readonly number[]).includes(Number(size));
const pathOf = (id: string, size: string, mime: string) => `${id}/${size}.${ending[mime]}`;

export type UploadPlan = { ok: true; id: string; to: { size: string; url: string }[] } | Failed;
export async function planUpload(mime: string, sizes: string[]): Promise<UploadPlan> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const service = createServiceClient();
  if (!service || !Object.hasOwn(ending, mime) || !Array.isArray(sizes) || !sizes.includes('original') || new Set(sizes).size !== sizes.length || !sizes.every(sizeOk) || (mime === 'video/mp4' && sizes.length > 1)) return fail('CN_MEDIA_INVALID');
  const id = randomUUID(), to = [];
  for (const size of sizes) {
    const { data, error } = await service.storage.from(bucket).createSignedUploadUrl(pathOf(id, size, mime));
    if (error || !data) return fail('CN_MEDIA_INVALID');
    to.push({ size, url: data.signedUrl });
  }
  return { ok: true, id, to };
}

/** Looks at what really arrived, then lists the file. Something else than promised is never listed, so it can never be shown. */
export async function finishUpload(input: { id: string; mime: string; sizes: string[]; name: string; width: number; height: number; alt: { ko?: string; en?: string } }): Promise<{ ok: true; media: StudioMedia } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const service = createServiceClient(), { id, mime, sizes } = input;
  if (!service || !isUuid(id) || !Object.hasOwn(ending, mime) || !Array.isArray(sizes) || !sizes.includes('original') || !sizes.every(sizeOk)) return fail('CN_MEDIA_INVALID');
  let bytes = 0;
  for (const size of sizes) {
    const { data: signed } = await service.storage.from(bucket).createSignedUrl(pathOf(id, size, mime), 60);
    if (!signed) return fail('CN_MEDIA_INVALID');
    const head = await fetch(signed.signedUrl, { headers: { Range: 'bytes=0-63' }, cache: 'no-store' });
    const length = Number(head.headers.get('content-range')?.split('/')[1] ?? head.headers.get('content-length'));
    if (!head.ok || sniff(new Uint8Array(await head.arrayBuffer())) !== mime || !(length > 0) || length > (mime === 'video/mp4' ? maxVideoBytes : maxImageBytes)) return fail('CN_MEDIA_INVALID');
    if (size === 'original') bytes = length;
  }
  const { data, error } = await gate.supabase.rpc('studio_media_add', { p_id: id, p_kind: mime === 'video/mp4' ? 'video' : 'image', p_name: String(input.name).slice(0, 120), p_mime: mime, p_bytes: bytes,
    p_width: Math.round(input.width), p_height: Math.round(input.height), p_paths: Object.fromEntries(sizes.map((size) => [size, pathOf(id, size, mime)])), p_alt: { ko: String(input.alt?.ko ?? ''), en: String(input.alt?.en ?? '') } });
  return error ? fail(errorCode(error)) : { ok: true, media: { ...(data as StudioMedia), used: [] } };
}

export async function changeMedia(id: string, name: string, alt: { ko: string; en: string }, archived: boolean): Promise<{ ok: true } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(id)) return fail('CN_MEDIA_INVALID');
  const { error } = await gate.supabase.rpc('studio_media_change', { p_id: id, p_name: String(name).slice(0, 120), p_alt: { ko: String(alt?.ko ?? ''), en: String(alt?.en ?? '') }, p_archived: archived === true });
  if (error) return fail(errorCode(error));
  refreshPublic('project', 'product');
  return { ok: true };
}
