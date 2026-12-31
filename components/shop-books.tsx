import { galleryShots } from '@/lib/shop/pictures';
import Link from 'next/link';
import { ContentMark } from '@/components/content-mark';
import { StoreTabs } from '@/components/store-tabs';
import { Figures, ShopGallery } from '@/components/shop-gallery';
import { Covers, FreeStrip, galleryLabels, Head, Pic, Sets, ShopPage, T, cardPrice } from '@/components/shop-bits';
import { findIssue } from '@/lib/catalog';
import { goodsNow, filesOf, pdfShots, pictureOf, type Picture } from '@/lib/goods/server';
import { shelfSections } from '@/lib/goods/goods';
import { offerPrice } from '@/lib/commerce/offers';
import { findKoreanIssue, koreanEditions } from '@/lib/i18n/catalog/korean-series';
import type { Locale } from '@/lib/i18n/config';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { itemList, webPage } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import { builtInCategories } from '@/lib/goods/keys';
import { freeCard, goodsCard, goodsLine, monthlyLine, type Card, type Line } from '@/lib/shop/books';
import { shopCopy } from '@/lib/shop/copy';
import { bimojiFreeShots, issueShots, koreanShots, type Shot } from '@/lib/shop/shots';
import g from '@/app/shop.module.css';

export type Section = { key: string; title: string; text: string; lines: Line[]; singles: Card[] };
/** Everything on this language's shelf of books, by section: the one list behind the page, its structured data and its counts. */
export async function bookShelf(locale: Locale): Promise<Section[]> {
  const goods = await goodsNow(locale), sections = shelfSections(goods, locale, 'books'), covers = await coversOf(sections.flatMap((section) => [...section.series.flatMap((entry) => entry.items), ...section.singles]).map((item) => item.cover));
  const monthly = await monthlyLine(locale), known = new Map(goods.categories.map((category) => [category.key, category]));
  const made = new Map<string, Section>();
  if (monthly) made.set('monthly', { key: 'monthly', title: known.get('monthly')?.title ?? builtInCategories.monthly.title[locale], text: known.get('monthly')?.text ?? '', lines: [monthly], singles: [] });
  for (const { category, series, singles } of sections) {
    const into = made.get(category.key) ?? { key: category.key, title: category.title, text: category.text, lines: [], singles: [] };
    into.lines.push(...await Promise.all(series.map((entry) => goodsLine(locale, entry.series, entry.items, covers))));
    into.singles.push(...await Promise.all(singles.map((item) => goodsCard(locale, item, covers))));
    made.set(category.key, into);
  }
  const order = goods.categories.map((category) => category.key);
  return [...made.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}
export async function coversOf(ids: readonly string[]): Promise<ReadonlyMap<string, Picture | null>> { const files = await filesOf(ids); return new Map(ids.map((id) => [id, pictureOf(files.get(id))])); }

/** The three pages of a day, from the first volume that has them. */
function dayOf(locale: Locale): Shot[] {
  const shots = locale === 'ko' ? issueShots(locale, findIssue('bimoji-monthly-01')!) : koreanShots(locale, koreanEditions[`korean-handwriting-${locale}`].entries[0]);
  return shots.length >= 5 ? shots.slice(2, 5) : [];
}

export async function ShopBooks({ locale, title, description }: { locale: Locale; title: string; description: string }) {
  const t = shopCopy[locale], c = catalogMessages[locale].books, [sections, free] = await Promise.all([bookShelf(locale), freeCard(locale)]);
  const first = locale === 'ko' ? bimojiFreeShots(locale, { src: free!.cover, alt: '', pages: free!.pages }) : free ? koreanShots(locale, koreanEditions[`korean-handwriting-${locale}`].free) : [], day = dayOf(locale);
  const entries = sections.flatMap((section) => [...section.lines.flatMap((line) => line.cards.map((card) => ({ url: absoluteUrl(card.href), name: `${line.title} — ${card.name}` }))), ...section.singles.map((card) => ({ url: absoluteUrl(card.href), name: card.name }))]);
  return <ShopPage locale={locale} data-shop="books">
    <StructuredData page={{ kind: 'books' }} nodes={({ canonical, language }) => [webPage({ type: 'CollectionPage', canonical, name: title, description, language, mainEntity: `${canonical}#items` }), itemList(canonical, entries)]} />
    <StoreTabs locale={locale} now="books" />
    <Head locale={locale} title={t.booksTitle} lead={t.booksLead} />
    {free && <section className={g.free} aria-labelledby="start-free" data-free-first><Link href={free.href} prefetch={false} tabIndex={-1} aria-hidden="true" className={g.cover}><Pic picture={{ src: free.cover, width: 900, height: 1273 }} alt="" sizes="(max-width: 900px) 118px, 190px" eager /></Link>
      <div><h2 id="start-free">{t.freeHead}</h2><h3>{free.title}</h3><p><T locale={locale} text={t.freeText} /></p><small>{t.free} · PDF · {t.pages(free.pages)}</small><Link className={g.button} href={free.href} prefetch={false}>{t.freeOpen}</Link></div>
      {first.length > 3 && <div className={g.peek}>{first.slice(2, 5).map((shot) => <figure key={shot.src}><Pic picture={shot} alt={shot.alt} sizes="(max-width: 900px) 30vw, 170px" /><figcaption>{shot.title}</figcaption></figure>)}</div>}</section>}
    {sections.map((section, at) => <section key={section.key} id={section.key} aria-labelledby={`shelf-${section.key}`} data-shelf={section.key}>
      {/* The name of a section is only worth a line when there is more than one. */}
      <h2 id={`shelf-${section.key}`} className={sections.length > 1 ? g.shelf : g.hidden}>{section.title}</h2>{section.text && <p>{section.text}</p>}
      {section.lines.map((line) => <LineBlock key={line.key} locale={locale} line={line} day={section.key === 'monthly' && at === 0 && line.months ? day : []} />)}
      {section.singles.length > 0 && <Covers locale={locale} cards={section.singles} />}
    </section>)}
    {!free && !sections.length && <p>{fill(c.metaDescription, { series: '' })}</p>}
    <ContentMark kinds={['product', 'series', 'category', 'collection', 'item', 'pdf']} offers />
  </ShopPage>;
}

function LineBlock({ locale, line, day }: { locale: Locale; line: Line; day: readonly Shot[] }) {
  const t = shopCopy[locale], prices = [...new Set(line.cards.flatMap((card) => (card.view.state === 'on_sale' ? [offerPrice(card.view.offers[0], locale)] : [])))];
  return <article className={g.series} data-series={line.key}>
    <div className={g.intro}><div><h3 className={g.lineTitle}>{line.title}</h3><p className={g.meta}>{t.volumes(line.volumes)}{prices.length === 1 && prices[0] && ` · ${t.eachFrom(prices[0])}`}</p>
      {line.cards[0] && <div className={g.actions}><Link className={g.button} href={line.cards[0].href} prefetch={false}>{t.inside}</Link></div>}</div>
      <div>{[line.learners, line.goal, line.note].filter(Boolean).map((text) => <p key={text}><T locale={locale} text={text} /></p>)}</div></div>
    <div><h4 className={g.sub}>{line.months ? t.chooseMonth : t.chooseVolume}</h4><Covers locale={locale} cards={line.cards} /></div>
    {day.length === 3 && <ShopGallery sets={{ one: galleryShots(day) }} first="one" labels={galleryLabels(locale)} korean={locale === 'ko'}><div className={g.dayBox}><h3>{t.dayHead}</h3><Figures steps={line.steps} hint={t.swipe} /></div></ShopGallery>}
    {line.sets.length > 0 && <div><h3>{t.sets}</h3><Sets locale={locale} sets={line.sets} name={line.title} /><p className={g.small}>{t.outside} {t.currency}</p></div>}
  </article>;
}
export { cardPrice, findKoreanIssue, FreeStrip, pdfShots };
