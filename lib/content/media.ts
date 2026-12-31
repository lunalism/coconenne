import 'server-only';
import { cache } from 'react';
import { publicRead } from '@/lib/cache/read';
import { ages, contentTag } from '@/lib/cache/tags';
import { showingDrafts } from '@/lib/content/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Locale } from '@/lib/i18n/config';
import { mediaPath, type Media } from '@/lib/content/media-path';

export type { Media };
/** Files by id: only those a published text uses (public.media_public), or any for the operator looking at drafts. */
export const mediaFiles = cache(async (ids: string): Promise<ReadonlyMap<string, Media>> => {
  if (!ids) return new Map();
  let data: unknown;
  if (await showingDrafts()) data = ((await (await createSupabaseServerClient())!.rpc('studio_media')).data as (Media & { paths: Record<string, string> })[] ?? [])
    .map((file) => ({ ...file, sizes: Object.keys(file.paths).filter((size) => size !== 'original').map(Number).sort((a, b) => a - b) }));
  // The database reads at most a hundred at a time.
  else data = (await Promise.all(Array.from({ length: Math.ceil(ids.length / 3700) }, (_, n) => ids.slice(n * 3700, (n + 1) * 3700)).map(async (part) => (await publicRead('media_public', { args: { p_ids: part.replace(/^,|,$/g, '') }, tag: [contentTag('project'), contentTag('product'), contentTag('collection'), contentTag('item'), contentTag('pdf')], age: ages.list }))?.data))).flat();
  return new Map((Array.isArray(data) ? data as Media[] : []).map((file) => [file.id, file]));
});
export const altOf = (file: Media, locale: Locale) => file.alt[locale] ?? '';
export const srcSet = (file: Media) => file.sizes.map((size) => `${mediaPath(file.id, size)} ${size}w`).join(', ');
