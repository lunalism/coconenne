import { revalidateTag } from 'next/cache';
import { contentTag, tags } from '@/lib/cache/tags';
import { contentKinds } from '@/lib/content/content';
import { publicFetch } from '@/lib/cache/read';

export const dynamic = 'force-dynamic';

/**
 * “Has something planned come due since the stored pages were made?” Asked by a page whose planned time has passed
 * (components/due-check.tsx). It compares the database's clock with what the stored pages know and expires them only when they
 * are behind, so asking again changes nothing. It takes no input and tells only yes or no.
 */
export async function POST() {
  const answer = (due: boolean) => Response.json({ due }, { headers: { 'Cache-Control': 'no-store' } });
  type Times = { last: string | null } | null;
  const [now, known] = await Promise.all([publicFetch('content_schedule', {}, { cache: 'no-store' }), publicFetch('content_schedule', {}, { next: { tags: [tags.all, tags.schedule], revalidate: 300 } })]).catch(() => [null, null]);
  if (!now || !known || now.error || known.error) return answer(false);
  if ((now.data as Times)?.last === (known.data as Times)?.last) return answer(true); // already refreshed by somebody else: this page is the old one
  for (const tag of [tags.schedule, tags.policies, ...contentKinds.map(contentTag)]) revalidateTag(tag, { expire: 0 });
  return answer(true);
}
