import Image from 'next/image';
import Link from 'next/link';
import type { Issue } from '@/lib/catalog';
import { diaryFormat, diarySummary } from '@/lib/commerce/diary';
import { catalogCards } from '@/lib/commerce/diary-series';
import { productPath, type SaleItem } from '@/lib/commerce/readiness';
import { DiaryCardCover } from './diary-card-cover';
import { ProductCover } from './product-cover';
import { won } from '@/lib/catalog';
import { KeepColours, Ko } from '@/components/ko-text';
import s from '@/app/site.module.css';

import { IssuePrice } from './issue-price';

export { ActionLink } from './action-link';

/** koTitle: keep short phrases of a Korean title together (DEC-081), e.g. “1년 · 만년형” never starts a line with “·”. */
/** koTitle: diary prose wrapping (Ko). keepColours: order/product titles, only diary colour names kept on one line. */
export function Intro({ label, title, children, koTitle = false, keepColours = false }: { label: string; title: string; children?: React.ReactNode; koTitle?: boolean; keepColours?: boolean }) {
  return <div className={s.intro}><p className={s.eyebrow}>{label}</p><h1>{koTitle ? <Ko text={title} /> : keepColours ? <KeepColours text={title} /> : title}</h1>{children && <p>{children}</p>}</div>;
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

/**
 * Products registered in Studio (any category): cover, title and sale state from the database; links to
 * /products/<slug>. Each edition of a known diary series (duration, date format and record period) forms one card
 * (DEC-073) that opens a listed colour of it; its price counts only products that can be ordered now.
 */
export function ProductGrid({ items, covers, previews = true }: { items: readonly SaleItem[]; covers: ReadonlyMap<string, string | null>; previews?: boolean }) {
  const diary = new Set(items.filter((item) => item.category === 'diary').map((item) => item.slug));
  const cards = catalogCards(items, won, (item) => (item.category === 'diary' ? diarySummary(item.diary) : ''), { previews });
  return <div className={s.grid}>{cards.map((card) => <Link key={card.key} href={productPath(card.slug)} className={s.tile}
    aria-label={card.series ? cardLabel(card) : undefined}>
    <div className={s.tileArt}>{card.series
      ? <DiaryCardCover src={covers.get(card.slug) ?? null} preview={card.preview ? covers.get(card.preview.slug) ?? null : null} />
      : <ProductCover src={covers.get(card.slug) ?? null} alt="" />}</div>
    <h3><Ko text={card.title} /></h3>
    {card.summary && <p className={s.meta}><Ko text={card.summary} /></p>}
    <p className={s.meta}><Ko text={`${diary.has(card.slug) ? diaryFormat : 'PDF'} · ${card.price}`} /></p>
  </Link>)}</div>;
}

/** Accessible name of a diary edition card: its name and the colours it offers (or the one colour shown). */
export function cardLabel(card: { title: string; colours: number; colourLabel: string | null }) {
  return `${card.title}: ${card.colourLabel ? `${card.colourLabel} 보기` : `색상 ${card.colours}가지 중 고르기`}`;
}

export function ErrorNote({ error }: { error?: string }) {
  return error ? <p className={s.note} role="alert">{error}</p> : null;
}
