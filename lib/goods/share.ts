import 'server-only';
import { goodsKinds } from '@/lib/content/content';
import { refreshPublic } from '@/lib/cache/refresh';
import { pictureBucket } from '@/lib/shop/picture-twin';
import { pictureMode, storageBase } from '@/lib/shop/pictures';
import { createServiceClient } from '@/lib/supabase/service';
import { nothing, stateOf, unknownShare, type Shared } from './share-state';

// Pictures of registered goods in the public bucket (migrations 38 and 39). The storage copies them itself: no picture passes through this
// server. A copy that is not made yet is shown through this site's own address (lib/goods/server.ts), so that failure shows nothing wrong.
// A copy that is not taken away is another matter: whoever has its address can still open it. So its absence is read from the storage before
// it is written down, and a failure is told, never swallowed. Only copies in the public bucket are deleted; the private originals stay.
type Row = { id: string; mime: string; paths: Record<string, string>; open: boolean };
type Plan = { rows: Row[]; left: number };
const folder = (id: string) => `media/${id}`, nameOf = (path: string) => path.split('/').at(-1)!;
const most = 200; // rows of one plan; those to take away come first

/** 'off': there is no public storage here, or its migration is not applied. */
async function planOf(service: NonNullable<ReturnType<typeof createServiceClient>>): Promise<Plan | 'off' | null> {
  const { data, error } = await service.rpc('media_share_plan', { p_limit: most });
  if (error) return error.code === 'PGRST202' ? 'off' : null;
  const plan = data as Plan | null;
  return plan && Array.isArray(plan.rows) && Number.isInteger(plan.left) ? plan : null;
}
/** More than one plan can hold: all of its rows may be pictures to take away, and the rest is counted with them until the next look. */
const leftOf = ({ rows, left }: Plan) => { const out = rows.filter((row) => !row.open).length; return out === rows.length ? { in: 0, out: left } : { in: left - out, out }; };

/** What is still to be done, without doing it. */
export async function shareState(): Promise<Shared> {
  if (!storageBase()) return nothing;
  try {
    const service = createServiceClient(), plan = service && await planOf(service);
    if (plan === 'off') return nothing;
    if (!plan) return unknownShare;
    const left = leftOf(plan), now = { ...nothing, left: pictureMode() === 'storage' ? left : { in: 0, out: left.out } };
    return { ...now, state: stateOf(now) };
  } catch { return unknownShare; }
}

/** One round: what no longer is public is taken away, what became public is copied. Never throws. Operators' actions only. */
export async function sharePictures(limit = 40): Promise<Shared> {
  if (!storageBase()) return nothing;
  try {
    const service = createServiceClient(), plan = service && await planOf(service);
    if (plan === 'off') return nothing;
    if (!service || !plan) return unknownShare;
    // With COCONENNE_PICTURES=host pages do not use the bucket: nothing is added to it, but what must leave it still does.
    const adding = pictureMode() === 'storage', work = plan.rows.filter((row) => adding || !row.open).slice(0, limit), bucket = service.storage.from(pictureBucket);
    const ready: Record<'in' | 'out', string[]> = { in: [], out: [] };
    let at = 0, failedIn = 0, failedOut = 0, unsure = 0, cached = 0;
    const bring = async (row: Row) => {
      const results = await Promise.all(Object.values(row.paths).map((path) => service.storage.from('content-media').copy(path, `${folder(row.id)}/${nameOf(path)}`, { destinationBucket: pictureBucket }).catch((reason: unknown) => ({ error: reason }))));
      // A copy from a round that stopped half-way is there already: the same file, as a name is never used twice.
      if (results.every(({ error }) => !error || /exist|duplicate/i.test(String((error as { message?: string }).message)))) ready.in.push(row.id); else failedIn += 1;
    };
    const take = async (row: Row) => {
      const names = Object.values(row.paths).map(nameOf);
      await bucket.remove(names.map((name) => `${folder(row.id)}/${name}`)).catch(() => null);
      // The answer to a removal does not say what is still there, and a lost answer says nothing: the storage is asked.
      const { data, error } = await bucket.list(folder(row.id), { limit: 100 }).catch((reason: unknown) => ({ data: null, error: reason }));
      if (error || !data) { unsure += 1; return; }
      if (data.some(({ name }) => names.includes(name))) { failedOut += 1; return; }
      ready.out.push(row.id);
      const address = `${storageBase()}/${folder(row.id)}/${nameOf(row.paths.original)}`;
      if (await fetch(address, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) }).then((answer) => answer.ok, () => false)) cached += 1;
    };
    await Promise.all(Array.from({ length: 6 }, async () => { while (at < work.length) { const row = work[at]; at += 1; await (row.open ? bring(row) : take(row)); } }));
    let added = 0, removed = 0;
    for (const [ids, shared] of [[ready.out, false], [ready.in, true]] as const) {
      if (!ids.length) continue;
      const { error } = await service.rpc('media_shared', { p_ids: ids, p_shared: shared });
      // Not written down: it stays in the plan, and the next round finds it done.
      if (error) { if (shared) failedIn += ids.length; else unsure += ids.length; } else if (shared) added = ids.length; else removed = ids.length;
    }
    if (added + removed) refreshPublic(...goodsKinds);
    const left = leftOf(plan), now = { added, removed, failedIn, failedOut, unsure, cached, left: { in: adding ? Math.max(left.in - added, 0) : 0, out: Math.max(left.out - removed, 0) } };
    return { ...now, state: stateOf(now) };
  } catch { return unknownShare; }
}
