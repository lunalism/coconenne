import { Button } from '@mantine/core';
import { notFound } from 'next/navigation';
import { placeOrder } from '@/app/actions';
import { ActionLink, Cover, ErrorNote, Intro, SampleArt } from '@/components/storefront';
import { findBook, refundCopy, won } from '@/lib/catalog';
import { store } from '@/lib/store';
import s from '@/app/site.module.css';

export default async function Book({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const book = findBook(slug);
  if (!book) notFound();
  const archived = store().isArchived(slug);
  return <><Intro label={`계절 교재 · ${book.season}`} title={book.title}>{book.description}</Intro>
    <div className={s.split}><div className={s.visual}><Cover book={book} /></div>
      <div className={s.stack}>
        <ErrorNote error={(await searchParams).error} />
        <div className={s.card}><h2>교재 구성 예시</h2>
          <p>일본어 입문 · PDF · 예시 {book.pages}쪽</p><p>개인 연습용 · 예시 가격 {won(book.price)}</p>
          <p className={s.meta}>데모 주문으로 제공되는 파일은 합성 연습지 한 장입니다.</p></div>
        <div className={s.note}><h3>데모 주문 및 환불 안내</h3><p>{refundCopy}</p><p>시뮬레이션에는 실제 송금이 필요하지 않습니다.</p></div>
        {archived ? <p>현재 주문을 받지 않는 교재입니다.</p> : <form action={placeOrder.bind(null, slug)}>
          <Button type="submit">데모 주문하기</Button>
        </form>}
      </div>
    </div>
    <section className={s.section}><div className={s.sectionHead}><h2>연습 칸 미리보기</h2><ActionLink href="/samples" light>무료 체험</ActionLink></div>
      <div className={s.visual}><SampleArt /></div>
    </section>
  </>;
}
