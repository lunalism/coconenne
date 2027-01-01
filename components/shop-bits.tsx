import Image from 'next/image';
import Link from 'next/link';
import { Ko } from '@/components/ko-text';
import { FreshSale } from '@/components/fresh-sale';
import { OfferButton } from '@/components/offer-button';
import { PolicyLinks } from '@/components/policy-links';
import { sampleOffers } from '@/lib/commerce/listings';
import { offerCopy, offerPrice, platforms, type OfferView } from '@/lib/commerce/offers';
import { saleState } from '@/lib/commerce/sale';
import type { Locale } from '@/lib/i18n/config';
import { fill } from '@/lib/i18n/fill';
import { faqGroups } from '@/lib/i18n/catalog/faq';
import { messages } from '@/lib/i18n/messages';
import { languageName } from '@/lib/goods/keys';
import type { Picture } from '@/lib/goods/server';
import { withSources } from '@/lib/shop/pictures';
import { PictureGuard } from '@/components/picture-guard';
import { shopCopy } from '@/lib/shop/copy';
import { shownEdition } from '@/lib/shop/diaries';
import type { Card, Line, SetRow } from '@/lib/shop/books';
import type { GalleryLabels } from '@/components/shop-gallery';
import g from '@/app/shop.module.css';
import s from '@/app/site.module.css';

// Server pieces shared by the lists and the product pages.
export const T = ({ locale, text }: { locale: Locale; text: string }) => (locale === 'ko' ? <Ko text={text} /> : <>{text}</>);
export const galleryLabels = (locale: Locale): GalleryLabels => { const t = shopCopy[locale]; return { gallery: t.gallery, enlarge: t.enlarge, close: t.close, prev: t.prev, next: t.next, zoomIn: t.zoomIn, zoomOut: t.zoomOut, position: t.position, loadError: t.loadError }; };
export const ShopPage = ({ locale, children, ...rest }: { locale: Locale; children: React.ReactNode } & Record<`data-${string}`, string | undefined>) => <div className={`${locale === 'ko' ? s.koProse : s.localeProse} ${g.page}`} lang={locale} {...rest}>{children}<PictureGuard lost={shopCopy[locale].pictureLost} /></div>;

export function Pic({ picture, alt, sizes, eager = false }: { picture: Picture; alt: string; sizes: string; eager?: boolean }) {
  const { src, width, height, srcSet, avif, unoptimized, original } = withSources(picture), load = { 'data-original': original, loading: eager ? 'eager' as const : 'lazy' as const, fetchPriority: eager ? 'high' as const : undefined };
  return srcSet !== undefined ? <picture>{avif && <source type="image/avif" srcSet={avif} sizes={sizes} />}<img src={src} srcSet={srcSet || undefined} sizes={sizes} width={width} height={height} alt={alt} decoding="async" {...load} /></picture>
    : <Image src={src} width={width} height={height} alt={alt} sizes={sizes} unoptimized={unoptimized} {...load} />;
}
export const Head = ({ locale, title, lead, children }: { locale: Locale; title: string; lead: string; children?: React.ReactNode }) => <header className={g.head}><h1>{title}</h1><p><T locale={locale} text={lead} /></p>{children}</header>;
export const Facts = ({ rows }: { rows: readonly (readonly [string, React.ReactNode] | null | false)[] }) => <dl className={g.facts}>{rows.flatMap((row) => (row ? [<div key={row[0]}><dt>{row[0]}</dt><dd>{row[1]}</dd></div>] : []))}</dl>;

/** The price line of a card: what it costs, or why it cannot be bought now. */
export function cardPrice(card: Card, locale: Locale): string {
  const c = offerCopy(locale);
  if (card.view.state === 'on_sale') return card.free ? c.free : offerPrice(card.view.offers[0], locale) ?? '';
  return card.view.state === 'preparing' ? c.soon : c[card.view.state];
}
export function Covers({ locale, cards, six = false }: { locale: Locale; cards: readonly Card[]; six?: boolean }) {
  const t = shopCopy[locale];
  return <ul className={`${g.covers} ${six ? g.six : ''}`} data-covers>{cards.map((card) => <li key={card.key}><Link href={card.href} prefetch={false} data-product={card.key}>
    {card.cover ? <Pic picture={card.cover} alt="" sizes={six ? '(max-width: 560px) 44vw, (max-width: 900px) 30vw, 170px' : '(max-width: 560px) 44vw, (max-width: 900px) 30vw, 270px'} /> : <span className={g.noCover}>{t.cover}</span>}
    <h3>{card.name}</h3>{card.theme && <p><T locale={locale} text={card.theme} /></p>}<small>{card.pages > 0 && `${t.pages(card.pages)} · `}<b>{cardPrice(card, locale)}</b></small></Link></li>)}</ul>;
}
export function Sets({ locale, sets, name }: { locale: Locale; sets: readonly SetRow[]; name?: string }) {
  const t = shopCopy[locale], c = offerCopy(locale);
  if (!sets.length) return null;
  return <ul className={g.sets} data-offer-sets aria-label={name}>{sets.map((set) => <li key={set.key}><div><b>{set.name}</b>{set.note && <small className={g.save}>{set.note}</small>}</div><strong>{offerPrice(set.offer, locale)}</strong>
    <a className={`${g.button} ${g.line}`} href={set.offer.url!} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-offer={set.key}>{t.buySet}<span aria-hidden>&nbsp;↗</span><span className={g.hidden}>{` (${c.tab})`}</span></a></li>)}</ul>;
}
/** In place of the button while nothing can be bought. */
export function SaleState({ locale, view, unknown = false }: { locale: Locale; view: Exclude<OfferView, { state: 'on_sale' }>; unknown?: boolean }) {
  const c = offerCopy(locale);
  return <div className={g.state} data-offer-state={unknown ? 'unknown' : view.state}><h2>{view.state === 'preparing' ? c.soon : c[view.state]}</h2>
    <p><T locale={locale} text={view.state === 'preparing' ? c.soonText : view.state === 'ended' ? c.endedText : view.notice ?? c.stoppedText} /></p></div>;
}
/** What has to be read before buying, right under the button; the rest is in the notice at the end of the page. */
export function BuyNote({ locale }: { locale: Locale }) {
  const t = shopCopy[locale], c = offerCopy(locale);
  return <div className={g.small}><FreshSale /><p data-offer-refund><T locale={locale} text={c.refund} /></p><p>{t.outside} <a href="#notice">{t.refundLink}</a></p><p>{t.currency}</p></div>;
}
export function Notice({ locale, licence = true }: { locale: Locale; licence?: boolean }) {
  const t = shopCopy[locale], c = offerCopy(locale);
  return <section id="notice" className={g.notice} aria-labelledby="notice-title"><h2 id="notice-title">{t.notice}</h2><p data-offer-note><T locale={locale} text={c.note(platforms.gumroad.name)} /></p><p><T locale={locale} text={c.refund} /></p><p><T locale={locale} text={c.exact} /></p>
    {licence && <p><T locale={locale} text={t.licence} /></p>}<PolicyLinks locale={locale} show={['refund', 'license']} /></section>;
}
export type Question = { q: string; a: string; link?: { href: string; label: string } };
export const questionsOf = (locale: Locale, group: 'workbooks' | 'diaries', japaneseDiary = false): readonly Question[] => faqGroups(locale, japaneseDiary).find((entry) => entry.id === group)?.items ?? [];
export function Questions({ locale, items }: { locale: Locale; items: readonly Question[] }) {
  if (!items.length) return null;
  return <section className={g.faq} aria-labelledby="faq-title" data-shop-faq><h2 id="faq-title">{shopCopy[locale].faq}</h2>{items.map((item) => <details key={item.q}><summary><T locale={locale} text={item.q} /></summary>{item.a.split('\n\n').map((part) => <p key={part}><T locale={locale} text={part} /></p>)}</details>)}</section>;
}
export function FreeStrip({ locale, free }: { locale: Locale; free: { href: string; title: string; cover: string } | null }) {
  const t = shopCopy[locale];
  return free && <section className={g.freeLine} data-free-first><Link href={free.href} prefetch={false} tabIndex={-1} aria-hidden="true" className={g.cover}><Pic picture={{ src: free.cover, width: 900, height: 1273 }} alt="" sizes="120px" /></Link>
    <div><h2>{t.freeFirst}</h2><p><T locale={locale} text={t.freeText} /></p><Link className={`${g.button} ${g.line}`} href={free.href} prefetch={false}>{t.freeOpen}</Link></div></section>;
}
/** The free January of the diary, in the languages it is offered in. */
export async function Sample({ locale }: { locale: Locale }) {
  const edition = shownEdition(locale), offers = sampleOffers((await saleState()).listings, locale).sort((a, b) => Number(b.language === edition) - Number(a.language === edition)), t = shopCopy[locale], c = offerCopy(locale);
  if (!offers.length) return null;
  return <section className={g.sample} aria-labelledby="diary-sample" data-diary-sample><div className={g.pair}><Pic picture={{ src: edition === 'en' ? '/previews/diary-en-covers/1year-dated-2027-oatmeal-p001.jpg' : '/covers/diary-000003.jpg', width: 900, height: 1200 }} alt="" sizes="130px" /><Pic picture={{ src: edition === 'en' ? '/previews/diary-en/diary-en-1year-dated-2027-oatmeal-p005.jpg' : '/previews/diary/diary-1year-dated-2027-oatmeal-p005.jpg', width: 1200, height: 1600 }} alt="" sizes="130px" /></div>
    <div><h2 id="diary-sample">{t.sample}</h2><p><T locale={locale} text={t.sampleText} /></p><div className={g.actions}>{offers.map((offer, index) => <OfferButton key={offer.url} href={offer.url!} label={t.sampleEdition[offer.language!]} tab={c.tab} primary={index === 0} />)}</div></div></section>;
}
/** A page opened in a language that does not explain the book: it stays readable, and says where the fitting shelf is. */
export function OtherLanguage({ locale, explanation, path, same }: { locale: Locale; explanation: Locale; path: string; /** The same volume explained in this page's language, when there is one. */ same: string | null }) {
  const t = shopCopy[locale], name = languageName(explanation, locale), own = explanation === 'ko' ? path : `/${explanation}${path}`;
  return <aside className={g.guide} data-other-language={explanation}><p><b>{t.otherLanguage(name)}</b></p><p>{same ? <Link href={same}>{t.sameMonth}</Link> : <Link href={locale === 'ko' ? '/books' : `/${locale}/books`}>{t.ownShelf}</Link>} · <Link href={own} hrefLang={explanation}>{t.ownPage(name)}</Link></p></aside>;
}
export const otherCards = (line: Line, key: string, count = 6): Card[] => { const at = line.cards.findIndex((card) => card.key === key), rest = [...line.cards.slice(at + 1), ...line.cards.slice(0, Math.max(at, 0))]; return rest.slice(0, count); };
export const position = (locale: Locale, index: number, count: number) => fill(shopCopy[locale].position, { index, count });
export const storeName = (locale: Locale) => messages[locale].shell.nav.books;
