import type { ContentKind } from '@/lib/content/content';
import { contentMark } from '@/lib/content/server';
import { offersMark } from '@/lib/commerce/sale';

/** Which published state this page was made from, for Studio's check after a change (components/content-check.tsx). Nothing to see. */
export async function ContentMark({ kinds, offers = false }: { kinds: readonly ContentKind[]; offers?: boolean }) {
  const marks = await Promise.all([...kinds.map((kind) => contentMark(kind)), ...(offers ? [offersMark()] : [])]);
  return <span hidden data-content-mark={marks.join(' ')} />;
}
