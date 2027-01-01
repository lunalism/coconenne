import { NextResponse } from 'next/server';
import { beforeMigration, publicFetch } from '@/lib/cache/read';
import { ages, contentTag, tags } from '@/lib/cache/tags';
import { choiceOf } from '@/lib/commerce/diary-series';
import { saleItems, type SaleRow } from '@/lib/commerce/readiness';
import type { PublicRow } from '@/lib/content/content';
import { diaryPreviewGroup } from '@/lib/diary-previews';
import { approvedFor, onSite } from '@/lib/shop/approved';
import { ownersOf } from '@/lib/shop/picture-owners';

const refused = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });

/**
 * This site's own file of a built-in product picture, for a visitor whom the storage did not send it (components/picture-guard.tsx).
 * Given while the product is public, by the answers the stored pages were made from: Studio expires them with every change. When that
 * cannot be told, it is not given: a product taken back does not come back through here.
 */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const src = `/${(await params).path.join('/')}`, owners = onSite(src) && approvedFor(src, 'public') ? ownersOf(src) : null;
  if (!owners) return refused();
  try {
    const read = (name: string, args: Record<string, string>, tag: string) => publicFetch(name, args, { next: { revalidate: ages.list, tags: [tags.all, tag] } });
    const [products, catalogue] = await Promise.all([read('content_public', { p_kind: 'product' }, contentTag('product')), 'workbooks' in owners ? null : read('catalog_sale', {}, tags.catalog)]);
    if ((products?.error && !beforeMigration(products.error)) || catalogue?.error) return refused();
    const hidden = new Set(((products?.data ?? []) as PublicRow[]).filter((row) => !row.shown).map((row) => row.key));
    // Without a database there is nothing to take back.
    const shown = !products || ('workbooks' in owners ? owners.workbooks.some((key) => !hidden.has(key))
      : [...saleItems((catalogue?.data ?? []) as SaleRow[])].some(([slug, item]) => !hidden.has(slug) && ('diary' in owners ? slug === owners.diary
        : diaryPreviewGroup(item.diary)?.key === owners.group && (!owners.colour || choiceOf(item)?.colour === owners.colour))));
    return shown ? new NextResponse(null, { status: 307, headers: { Location: src, 'Cache-Control': 'no-store' } }) : refused();
  } catch { return refused(); }
}
