import Image from 'next/image';
import Link from 'next/link';
import type { Issue } from '@/lib/catalog';
import { diaryFormat, diarySummary } from '@/lib/commerce/diary';
import { productPath, type SaleItem } from '@/lib/commerce/readiness';
import { ProductCover } from './product-cover';
import { won } from '@/lib/catalog';
import s from '@/app/site.module.css';

import { IssuePrice } from './issue-price';

export { ActionLink } from './action-link';

export function Intro({ label, title, children }: { label: string; title: string; children?: React.ReactNode }) {
  return <div className={s.intro}><p className={s.eyebrow}>{label}</p><h1>{title}</h1>{children && <p>{children}</p>}</div>;
}

/** Page 1 of the PDF, uncropped (900×1273, the A4 ratio of the source). */
export function CoverImage({ src, alt, sizes, className, priority = false }: {
  src: string; alt: string; sizes: string; className?: string; priority?: boolean;
}) {
  return <Image className={`${s.coverImage} ${className ?? ''}`} src={src} alt={alt} width={900} height={1273} sizes={sizes} priority={priority} />;
}

/** “판매 준비 중” unless Supabase has a published row with a price. */
export function priceLabel(price: number | undefined) {
  return price === undefined ? '판매 준비 중' : won(price);
}

export function IssueGrid({ items }: { items: readonly Issue[] }) {
  return <div className={s.grid}>{items.map((issue) => <Link key={issue.slug} href={`/books/${issue.slug}`} className={s.tile}>
    <div className={s.tileArt}><CoverImage src={issue.cover} alt="" sizes="(max-width: 650px) 60vw, 220px" /></div>
    <h3>{issue.shortTitle}</h3>
    <p className={s.meta} lang={issue.themeLang}>{issue.theme}</p>
    <p className={s.meta}>PDF · {issue.pages}쪽 · <IssuePrice slug={issue.slug} /></p>
  </Link>)}</div>;
}

/** Products registered in Studio (any category): cover, title and sale state from the database; links to /products/<slug>. */
export function ProductGrid({ items, covers }: { items: readonly SaleItem[]; covers: ReadonlyMap<string, string | null> }) {
  return <div className={s.grid}>{items.map((item) => <Link key={item.slug} href={productPath(item.slug)} className={s.tile}>
    <div className={s.tileArt}><ProductCover src={covers.get(item.slug) ?? null} alt="" /></div>
    <h3>{item.title}</h3>
    {item.category === 'diary' && diarySummary(item.diary) && <p className={s.meta}>{diarySummary(item.diary)}</p>}
    <p className={s.meta}>{item.category === 'diary' ? diaryFormat : 'PDF'} · {item.orderable && item.price !== null ? won(item.price) : '판매 준비 중'}</p>
  </Link>)}</div>;
}

export function ErrorNote({ error }: { error?: string }) {
  return error ? <p className={s.note} role="alert">{error}</p> : null;
}
