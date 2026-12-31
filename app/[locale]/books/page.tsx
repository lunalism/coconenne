import type { Metadata } from 'next';
import Link from 'next/link';
import { ShopBooks } from '@/components/shop-books';
import { StoreTabs } from '@/components/store-tabs';
import { IssueGrid, Intro, ProductGrid, type IssueCard } from '@/components/storefront';
import { ContentMark } from '@/components/content-mark';
import { Prose } from '@/components/catalog-bits';
import { coverUrl, extraProducts } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { freeWorkbook, issues as builtInIssues, seriesTitle, type Issue } from '@/lib/catalog';
import { str } from '@/lib/content/content';
import { bookOrder, seriesText } from '@/lib/content/server';
import { Ko } from '@/components/ko-text';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { koreanEditions, koreanSeriesText, type KoreanSeriesEntry } from '@/lib/i18n/catalog/korean-series';
import { defaultLocale, isDefaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { showcase } from '@/lib/i18n/products';
import { currentAvailability, currentMessages } from '@/lib/i18n/server';
import { salesMode } from '@/lib/site/switches';
import { freeOffer } from '@/lib/commerce/listings';
import s from '@/app/site.module.css';
import { pageMetadata } from '@/lib/seo/metadata';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { itemList, webPage } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import { productPath } from '@/lib/commerce/readiness';

/** What the page is called in search and in its structured data. */
async function booksMeta(locale: Locale) {
  const own = await seriesText(isDefaultLocale(locale) ? 'bimoji-ko' : `korean-handwriting-${locale}`, locale), c = catalogMessages[locale].books, series = isDefaultLocale(locale) ? str(own.title) || seriesTitle : seriesTitle;
  return { title: str(own.meta_title) || fill(c.metaTitle, { series }), description: str(own.meta_description) || fill(c.metaDescription, { series }) };
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await currentMessages();
  // Separate subjects per language (lib/seo/policy.ts): no hreflang between /books and /en/books.
  return pageMetadata({ page: { kind: 'books' }, ...await booksMeta(locale),
    card: locale === defaultLocale ? 'bimoji-series' : locale === 'en' ? 'korean-series' : 'korean-series-ja' });
}

/** Cards of the Korean-explained Japanese workbooks in another storefront language (same products, same links). */
const bimojiCards = (locale: Exclude<Locale, 'ko'>, issues: readonly Issue[]): IssueCard[] => issues.map((issue) => {
  const theme = bimojiCopy[locale].theme(issue);
  return { slug: issue.slug, cover: issue.cover, title: bimojiCopy[locale].issueShort(issue), theme: theme.text, themeLang: theme.lang, pages: issue.pages };
});

/** Cards of the Korean Handwriting issues explained in this page's language. */
const koreanCards = (locale: Exclude<Locale, 'ko'>, entries: readonly KoreanSeriesEntry[]): IssueCard[] => entries.map((entry) => ({
  slug: entry.slug!, cover: entry.cover, title: koreanSeriesText(locale, entry).month!,
  theme: showcase[locale].place[entry.issue!.place], themeLang: locale, pages: entry.pages,
}));

/**
 * Handwriting workbooks. Korean: the 12 built-in issues, then other published handwriting products (database only,
 * no code change), exactly as before. English and Japanese (i18n Phase 2): the Korean Handwriting series their
 * storefront features first, then the same Korean-explained Japanese workbooks, labelled by explanation language.
 */
export default async function Books() {
  const { locale } = await currentMessages();
  const c = catalogMessages[locale];
  // Sold on the outside store, the page is the shelf of this language's own books (P4.12); what follows is this site's own shop.
  if (salesMode() === 'external') { const meta = await booksMeta(locale); return <ShopBooks locale={locale} title={meta.title} description={meta.description} />; }
  const editionId = locale === 'ja' ? 'korean-handwriting-ja' : 'korean-handwriting-en', edition = koreanEditions[editionId];
  const [sale, issues, korean, bimojiOwn, koreanOwn] = await Promise.all([saleState(), bookOrder(builtInIssues, locale), bookOrder(edition.entries, locale), seriesText('bimoji-ko', locale), seriesText(editionId, locale)]), outside = salesMode() === 'external';
  const extras = extraProducts(sale.items, 'handwriting');
  const base = supabaseConfig()?.url;
  const more = extras.length > 0 && <section className={s.section} aria-labelledby="more-products"><div className={s.sectionHead}><h2 id="more-products">{c.books.more}</h2></div>
    <ProductGrid items={extras} locale={locale} covers={new Map(extras.map((item) => [item.slug, coverUrl(item.coverPath, base)]))} />
  </section>;
  // SEO Phase 3 (DEC-088): the catalog and the workbooks its grids show, in order (links only; no prices here).
  const catalogData = (entries: { url: string; name: string }[], name: string) => <StructuredData page={{ kind: 'books' }} nodes={({ canonical, language }) =>
    [webPage({ type: 'CollectionPage', canonical, name, description: fill(c.books.metaDescription, { series: seriesTitle }), language, mainEntity: `${canonical}#items` }), itemList(canonical, entries)]} />;
  const extraEntries = extras.map((item) => ({ url: absoluteUrl(localePath(locale, productPath(item.slug))), name: item.title }));
  if (isDefaultLocale(locale)) {
    return <div className={s.koProse}>{catalogData([...issues.map((issue) => ({ url: absoluteUrl(`/books/${issue.slug}`), name: issue.title })), ...extraEntries], str(bimojiOwn.title) || seriesTitle)}
      <StoreTabs locale={locale} now="books" />
      <Intro label={c.books.eyebrow} title={str(bimojiOwn.title) || seriesTitle}>
        <Ko text={str(bimojiOwn.lede) || (outside ? c.books.ledeOutside : c.books.lede)} />
      </Intro>
      {str(bimojiOwn.note) && <p className={s.meta}><Ko text={str(bimojiOwn.note)} /></p>}
      <IssueGrid items={issues} />
      {more}
      <section className={s.section}><div className={s.sectionHead}><h2>{c.common.tryFirst}</h2></div>
        <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} (${freeWorkbook.pages}쪽)`} /></p>
      </section>
      <ContentMark kinds={['product', 'series']} offers />
    </div>;
  }
  const showKorean = editionServed(editionId, (await currentAvailability()).served);
  const freeOutside = freeOffer(sale.listings, 'korean-free-ja') !== null;
  const freeState = locale === 'en' ? (showKorean && (await koreanFreeAvailable()) !== null ? c.koreanSeries.availableIntro : c.free.statusTitle) : freeOutside ? c.koreanSeries.outsideFreeButton : c.koreanSeries.freeStatusTitle;
  const free = koreanSeriesText(locale, edition.free);
  const bimoji = bimojiCopy[locale];
  const entries = [
    ...(showKorean ? korean.map((entry) => ({ url: absoluteUrl(localePath(locale, `/books/${entry.slug}`)), name: koreanSeriesText(locale, entry).title })) : []),
    ...issues.map((issue) => ({ url: absoluteUrl(localePath(locale, `/books/${issue.slug}`)), name: bimoji.issueTitle(issue) })),
    ...extraEntries,
  ];
  return <Prose locale={locale}>
    {catalogData(entries, str(koreanOwn.title) || showcase[locale].seriesTitle)}
    <StoreTabs locale={locale} now="books" />
    <Intro label={c.books.eyebrow} title={str(koreanOwn.title) || showcase[locale].seriesTitle}>{str(koreanOwn.lede) || (outside ? c.books.ledeOutside : c.books.lede)}</Intro>
    {showKorean && <section className={s.section} aria-labelledby="korean-issues" id={locale === 'en' ? 'english-edition' : 'japanese-edition'} data-edition={editionId} data-edition-status="preview">
      <div className={s.sectionHead}><h2 id="korean-issues">{c.books.koreanSeriesTitle}</h2></div>
      <p className={s.meta}>{str(koreanOwn.note) || (outside ? c.books.koreanSeriesNoteOutside : c.books.koreanSeriesNote)}</p>
      {/* The free workbook's state as its own page shows it: downloadable on the English page once offered. */}
      <p className={s.editionFree}><Link href={localePath(locale, edition.freePath)} lang={edition.language}>{free.title}</Link> · {fill(c.common.pages, { pages: edition.free.pages })} · {freeState}</p>
      <IssueGrid items={[]} cards={koreanCards(locale, korean)} locale={locale} />
    </section>}
    <section className={s.section} aria-labelledby="other-audience" data-edition="bimoji-ko" data-edition-status="sale">
      <div className={s.sectionHead}><h2 id="other-audience">{c.books.otherAudience}</h2></div>
      <p className={s.meta}>{str(bimojiOwn.lede) || c.books.otherAudienceNote}</p>
      <h3 className={s.subhead}>{str(bimojiOwn.title) || bimoji.seriesTitle}</h3>
      <IssueGrid items={issues} cards={bimojiCards(locale, issues)} locale={locale} />
      <p className={s.editionFree}><Link href={localePath(locale, '/free-workbook')}>{bimoji.free.title}</Link> · {bimoji.free.label} · {fill(c.common.pages, { pages: freeWorkbook.pages })}</p>
    </section>
    {more}
    <ContentMark kinds={['product', 'series']} offers />
  </Prose>;
}
