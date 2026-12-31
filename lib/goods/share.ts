import 'server-only';
import { goodsKinds } from '@/lib/content/content';
import { refreshPublic } from '@/lib/cache/refresh';
import { pictureBucket } from '@/lib/shop/picture-twin';
import { pictureMode } from '@/lib/shop/pictures';
import { createServiceClient } from '@/lib/supabase/service';

// Pictures of registered goods in the public bucket (migration 38). The storage copies them itself: no picture passes through this server.
// Whatever is not there yet is shown through this site's own address (lib/goods/server.ts), so a step that fails shows nothing wrong.
type Row = { id: string; mime: string; paths: Record<string, string>; open: boolean };
const folder = (id: string, path: string) => `media/${id}/${path.split('/').at(-1)}`;
export type Shared = { done: number; left: number; failed: number } | null;

/** One round: what became public is copied, what no longer is is taken away. Null: not in use here. Operators' actions only. */
export async function sharePictures(limit = 40): Promise<Shared> {
  const service = createServiceClient();
  if (!service || !['storage', 'hybrid'].includes(pictureMode())) return null;
  const { data, error } = await service.rpc('media_share_plan', { p_limit: limit });
  if (error) return null; // a database before the migration
  const { rows, left } = data as { rows: Row[]; left: number }, bucket = service.storage.from(pictureBucket), ready: Record<'in' | 'out', string[]> = { in: [], out: [] };
  let at = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (at < rows.length) {
      const row = rows[at]; at += 1;
      const paths = Object.values(row.paths);
      if (row.open) {
        const results = await Promise.all(paths.map((path) => service.storage.from('content-media').copy(path, folder(row.id, path), { destinationBucket: pictureBucket }).catch((reason: unknown) => ({ error: reason }))));
        // A copy from a round that stopped half-way is there already: the same file, as a name is never used twice.
        if (results.every(({ error: wrong }) => !wrong || /exist|duplicate/i.test(String((wrong as { message?: string }).message)))) ready.in.push(row.id);
      } else if (!(await bucket.remove(paths.map((path) => folder(row.id, path))).catch((reason: unknown) => ({ error: reason }))).error) ready.out.push(row.id);
    }
  }));
  for (const [ids, shared] of [[ready.out, false], [ready.in, true]] as const) if (ids.length) await service.rpc('media_shared', { p_ids: ids, p_shared: shared });
  const done = ready.in.length + ready.out.length;
  if (done) refreshPublic(...goodsKinds);
  return { done, left: left - done, failed: rows.length - done };
}
/** How many pictures are still to be copied or taken away. */
export async function picturesWaiting(): Promise<number> {
  const service = createServiceClient();
  if (!service || !['storage', 'hybrid'].includes(pictureMode())) return 0;
  const { data } = await service.rpc('media_share_plan', { p_limit: 1 });
  return Number((data as { left?: number } | null)?.left ?? 0);
}
