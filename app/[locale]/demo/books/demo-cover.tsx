import type { DemoBook } from '@/lib/demo/catalog';
import s from '@/app/site.module.css';

/** Drawn placeholder cover for the synthetic demo catalog only. */
export function DemoCover({ book }: { book: DemoBook }) {
  return <div className={s.art} aria-hidden="true">
    <div className={`${s.cover} ${s[book.color]}`}>
      <small>coconenne · 데모</small>
      <strong lang="ja">{book.japanese}</strong>
      <small>가상 표지 · {book.season}</small>
    </div>
  </div>;
}
