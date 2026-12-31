import Image from 'next/image';
import Link from 'next/link';
import type { Issue } from '@/lib/catalog';
import { diarySummary } from '@/lib/commerce/diary';
import { catalogCards } from '@/lib/commerce/diary-series';
import { productPath, type SaleItem } from '@/lib/commerce/readiness';
import { DiaryCardCover } from './diary-card-cover';
import { ProductCover } from './product-cover';
import { KeepColours, Ko } from '@/components/ko-text';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { diaryWordsNow } from '@/lib/content/server';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { priceIn } from '@/lib/i18n/format';
import s from '@/app/site.module.css';

import { IssuePrice } from './issue-price';

export { ActionLink } from './action-link';

/** koTitle: keep short phrases of a Korean title together (DEC-081), e.g. “1년 · 만년형” never starts a line with “·”. */
/** koTitle: diary prose wrapping (Ko). keepColours: order/product titles, only diary colour names kept on one line. */
/** titleLang: the title's language when it differs from the page's (an English product name on a Japanese page). */
export function Intro({ label, title, children, koTitle = false, keepColours = false, titleLang }: { label: string; title: string; children?: React.ReactNode; koTitle?: boolean; keepColours?: boolean; titleLang?: string }) {
  return <div className={s.intro}><p className={s.eyebrow}>{label}</p><h1 lang={titleLang}>{koTitle ? <Ko text={title} /> : keepColours ? <KeepColours text={title} /> : title}</h1>{children && <p>{children}</p>}</div>;
}

/** Page 1 of the PDF, uncropped (900×1273, the A4 ratio of the source). */
export function CoverImage({ src, alt, sizes, className, priority = false }: {
  src: string; alt: string; sizes: string; className?: string; priority?: boolean;
}) {
  return <Image className={`${s.coverImage} ${className ?? ''}`} src={src} alt={alt} width={900} height={1273} sizes={sizes} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} />;
}

/** “판매 준비 중” unless Supabase has a published row with a price. */
export function priceLabel(price: number | undefined, locale: Locale = defaultLocale) {
  return price === undefined ? catalogMessages[locale].common.notOnSale : priceIn(locale, price);
}

/** Text of an issue card, per storefront language (Korean: the catalog's own fields). */
export type IssueCard = { slug: string; cover: string; title: string; theme: string; themeLang: string; pages: number };

export function IssueGrid({ items, locale = defaultLocale, cards }: { items: readonly Issue[]; locale?: Locale; cards?: readonly IssueCard[] }) {
  const list: readonly IssueCard[] = cards ?? items.map((issue) => ({ slug: issue.slug, cover: issue.cover, title: issue.shortTitle, theme: issue.theme, themeLang: issue.themeLang, pages: issue.pages }));
  const t = catalogMessages[locale].common;
  return <div className={s.grid}>{list.map((issue) => <Link key={issue.slug} href={localePath(locale, `/books/${issue.slug}`)} className={s.tile}>
    <div className={s.tileArt}><CoverImage className={s.issueCover} src={issue.cover} alt="" sizes="(max-width: 650px) 30vw, 220px" /></div>
    <h3>{issue.title}</h3>
    <p className={s.meta} lang={issue.themeLang}>{issue.theme}</p>
    <p className={s.meta}>{locale === defaultLocale ? <>PDF · {issue.pages}쪽 · </> : <>{fill(t.pdfPages, { pages: issue.pages })} · </>}<IssuePrice slug={issue.slug} locale={locale} /></p>
  </Link>)}</div>;
}

/**
 * Products registered in Studio (any category): cover, title and sale state from the database; links to
 * /products/<slug>. Each edition of a known diary series (duration, date format and record period) forms one card
 * (DEC-073) that opens a listed colour of it; its price counts only products that can be ordered now.
 */
export async function ProductGrid({ items, covers, previews = true, locale = defaultLocale }: { items: readonly SaleItem[]; covers: ReadonlyMap<string, string | null>; previews?: boolean; locale?: Locale }) {
  const korean = locale === defaultLocale;
  const words = await diaryWordsNow(locale);
  const diary = new Set(items.filter((item) => item.category === 'diary').map((item) => item.slug));
  const cards = catalogCards(items, (amount) => priceIn(locale, amount), (item) => (item.category === 'diary' ? diarySummary(item.diary, words) : ''), { previews }, words);
  // Titles of products outside a known diary series are the database's Korean titles, marked as Korean.
  const text = (value: string, title = false) => (korean ? <Ko text={value} /> : title ? <span lang="ko">{value}</span> : value);
  return <div className={s.grid}>{cards.map((card) => <Link key={card.key} href={localePath(locale, productPath(card.slug))} className={s.tile}
    aria-label={card.series ? cardLabel(card, locale) : undefined}>
    <div className={s.tileArt}>{card.series
      ? <DiaryCardCover src={covers.get(card.slug) ?? null} preview={card.preview ? covers.get(card.preview.slug) ?? null : null} missing={catalogMessages[locale].common.coverPreparing} />
      : <ProductCover src={covers.get(card.slug) ?? null} alt="" missing={catalogMessages[locale].common.coverPreparing} />}</div>
    <h3>{card.series ? text(card.title) : text(card.title, true)}</h3>
    {card.summary && <p className={s.meta}>{text(card.summary)}</p>}
    <p className={s.meta}>{text(`${diary.has(card.slug) ? words.format : 'PDF'}${words.separator}${card.price}`)}</p>
  </Link>)}</div>;
}

/** Accessible name of a diary edition card: its name and the colours it offers (or the one colour shown). */
export function cardLabel(card: { title: string; colours: number; colourLabel: string | null }, locale: Locale = defaultLocale) {
  const t = catalogMessages[locale].diaries;
  return card.colourLabel ? fill(t.cardColour, { title: card.title, colour: card.colourLabel }) : fill(t.cardPick, { title: card.title, count: card.colours });
}

export function ErrorNote({ error }: { error?: string }) {
  return error ? <p className={s.note} role="alert">{error}</p> : null;
}
