import Link from 'next/link';
import { Intro } from '@/components/storefront';
import { won } from '@/lib/catalog';
import { demoBooks } from '@/lib/demo/catalog';
import { store } from '@/lib/demo/store';
import { DemoCover } from './demo-cover';
import s from '@/app/site.module.css';

export default function DemoBooks() {
  const items = demoBooks.filter((book) => !store().isArchived(book.slug));
  return <><Intro label="데모 교재" title="합성 교재 목록">로컬 데모 전용 합성 교재입니다. 제목, 쪽수와 가격은 모두 가상입니다.</Intro>
    {items.length ? <div className={s.grid}>{items.map((book) => <Link key={book.slug} href={`/demo/books/${book.slug}`} className={s.tile}>
      <div className={s.tileArt}><DemoCover book={book} /></div>
      <h3>{book.title}</h3><p className={s.meta}>PDF · 가상 가격 {won(book.price)}</p>
    </Link>)}</div> : <p>현재 공개된 데모 교재가 없습니다.</p>}
  </>;
}
