import Link from 'next/link';
import type { Book } from '@/lib/catalog';
import { won } from '@/lib/catalog';
import s from '@/app/site.module.css';

export { ActionLink } from './action-link';

export function Intro({ label, title, children }: { label: string; title: string; children?: React.ReactNode }) {
  return <div className={s.intro}><p className={s.eyebrow}>{label}</p><h1>{title}</h1>{children && <p>{children}</p>}</div>;
}

export function Cover({ book }: { book: Book }) {
  return <div className={s.art} aria-hidden="true">
    <div className={`${s.cover} ${s[book.color]}`}>
      <small>coconenne</small>
      <strong lang="ja">{book.japanese}</strong>
      <small>가상 표지 · {book.season}</small>
    </div>
  </div>;
}

export function SampleArt() {
  return <div className={s.art} aria-hidden="true"><div className={s.sheet}>
    <small>coconenne</small><strong lang="ja">書く時間</strong><div className={s.lines} /><small>체험 예시</small>
  </div></div>;
}

export function BookGrid({ items }: { items: readonly Book[] }) {
  return items.length ? <div className={s.grid}>{items.map((book) => <Link key={book.slug} href={`/books/${book.slug}`} className={s.tile}>
    <div className={s.tileArt}><Cover book={book} /></div>
    <h3>{book.title}</h3><p className={s.meta}>PDF · 예시 {won(book.price)}</p>
  </Link>)}</div> : <p>현재 공개된 데모 교재가 없습니다.</p>;
}

export function ErrorNote({ error }: { error?: string }) {
  return error ? <p className={s.note} role="alert">{error}</p> : null;
}
