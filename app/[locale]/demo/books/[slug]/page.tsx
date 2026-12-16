import { Button } from '@mantine/core';
import { notFound } from 'next/navigation';
import { placeOrder } from '@/app/[locale]/demo/actions';
import { ErrorNote, Intro } from '@/components/storefront';
import { refundCopy, won } from '@/lib/catalog';
import { findDemoBook } from '@/lib/demo/catalog';
import { store } from '@/lib/demo/store';
import { DemoCover } from '../demo-cover';
import s from '@/app/site.module.css';

export default async function DemoBook({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const book = findDemoBook(slug);
  if (!book) notFound();
  const { error } = await searchParams;
  const archived = store().isArchived(slug);
  return <><Intro label={`데모 교재 · ${book.season}`} title={book.title}>{book.description}</Intro>
    <div className={s.split}><div className={s.visual}><DemoCover book={book} /></div>
      <div className={s.stack}>
        <ErrorNote error={error} />
        <div className={s.card}><h2>합성 교재 정보</h2>
          <p>PDF · 가상 {book.pages}쪽 · 가상 가격 {won(book.price)}</p>
          <p className={s.meta}>데모 주문으로 제공되는 파일은 합성 연습지 한 장입니다.</p></div>
        <div className={s.note}><h3>데모 주문 및 환불 안내</h3><p>{refundCopy}</p><p>시뮬레이션에는 실제 송금이 필요하지 않습니다.</p></div>
        {archived ? <p>현재 주문을 받지 않는 교재입니다.</p> : <form action={placeOrder.bind(null, slug)}>
          <Button type="submit">데모 주문하기</Button>
        </form>}
      </div>
    </div>
  </>;
}
