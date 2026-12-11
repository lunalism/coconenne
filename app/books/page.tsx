import { BookGrid, Intro } from '@/components/storefront';
import { books } from '@/lib/catalog';
import { demoArchivedSlugs } from '@/lib/demo/visibility';

export const dynamic = 'force-dynamic';

export default async function Books() {
  const archived = await demoArchivedSlugs();
  return <><Intro label="PDF 교재" title="계절별 손글씨 교재">합성 표지와 가격으로 교재 탐색과 주문을 체험할 수 있습니다.</Intro>
    <BookGrid items={books.filter((book) => !archived.has(book.slug))} /></>;
}
