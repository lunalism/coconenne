import { revalidateTag, unstable_cache } from 'next/cache';
import { contentTag, tags } from '@/lib/cache/tags';
import { contentKinds } from '@/lib/content/content';
import { publicFetch } from '@/lib/cache/read';

export const dynamic = 'force-dynamic';

/**
 * “Has something planned come due since the stored pages were made?” Asked by a page whose planned time has passed
 * (components/due-check.tsx). The first question after each planned time expires what could show it; the time itself is then
 * remembered, so asking again changes nothing. It takes no input and tells only yes or no.
 */
export async function POST() {
  const answer = (due: boolean) => Response.json({ due }, { headers: { 'Cache-Control': 'no-store' } });
  const now = await publicFetch('content_schedule', {}, { cache: 'no-store' }).catch(() => null);
  const last = (now?.data as { last?: string | null } | null)?.last;
  if (!last) return answer(false);
  let first = false;
  await unstable_cache(async () => { first = true; return true; }, ['due', last])();
  if (first) for (const tag of [tags.schedule, tags.policies, tags.apps, ...contentKinds.map(contentTag)]) revalidateTag(tag, { expire: 0 });
  return answer(true);
}
