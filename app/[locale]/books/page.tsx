import type { Metadata } from 'next';
import Link from 'next/link';
import { StoreTabs } from '@/components/store-tabs';
import { IssueGrid, Intro, ProductGrid, type IssueCard } from '@/components/storefront';
import { Prose } from '@/components/catalog-bits';
import { coverUrl, extraProducts } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { freeWorkbook, issues, seriesTitle } from '@/lib/catalog';
import { Ko } from '@/components/ko-text';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { koreanFreeEntry, koreanFreePath, koreanSeriesEntries, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { defaultLocale, isDefaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { showcase } from '@/lib/i18n/products';
import { currentAvailability, currentMessages } from '@/lib/i18n/server';
import { salesMode } from '@/lib/site/switches';
import s from '@/app/site.module.css';
import { pageMetadata } from '@/lib/seo/metadata';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { itemList, webPage } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import { productPath } from '@/lib/commerce/readiness';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await currentMessages();
  const c = catalogMessages[locale].books;
  // Separate subjects per language (lib/seo/policy.ts): no hreflang between /books and /en/books.
  return pageMetadata({ page: { kind: 'books' }, title: fill(c.metaTitle, { series: seriesTitle }), description: fill(c.metaDescription, { series: seriesTitle }),
    card: locale === defaultLocale ? 'bimoji-series' : locale === 'en' ? 'korean-series' : `home-${locale}` });
}

/** Cards of the Korean-explained Japanese workbooks in another storefront language (same products, same links). */
const bimojiCards = (locale: Exclude<Locale, 'ko'>): IssueCard[] => issues.map((issue) => {
  const theme = bimojiCopy[locale].theme(issue);
  return { slug: issue.slug, cover: issue.cover, title: bimojiCopy[locale].issueShort(issue), theme: theme.text, themeLang: theme.lang, pages: issue.pages };
});

/** Cards of the English-explained Korean Handwriting issues (preview edition: no price, no download). */
const koreanCards = (locale: Exclude<Locale, 'ko'>): IssueCard[] => koreanSeriesEntries.map((entry) => ({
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
  const sale = await saleState(), outside = salesMode() === 'external';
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
    return <div className={s.koProse}>{catalogData([...issues.map((issue) => ({ url: absoluteUrl(`/books/${issue.slug}`), name: issue.title })), ...extraEntries], seriesTitle)}
      <StoreTabs locale={locale} now="books" />
      <Intro label={c.books.eyebrow} title={seriesTitle}>
        <Ko text={outside ? c.books.ledeOutside : c.books.lede} />
      </Intro>
      <IssueGrid items={issues} />
      {more}
      <section className={s.section}><div className={s.sectionHead}><h2>{c.common.tryFirst}</h2></div>
        <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} (${freeWorkbook.pages}쪽)`} /></p>
      </section>
    </div>;
  }
  const showKorean = editionServed('korean-handwriting-en', (await currentAvailability()).served);
  const freeOffered = locale === 'en' && showKorean && (await koreanFreeAvailable()) !== null;
  const free = koreanSeriesText(locale, koreanFreeEntry);
  const bimoji = bimojiCopy[locale];
  const entries = [
    ...(showKorean ? koreanSeriesEntries.map((entry) => ({ url: absoluteUrl(localePath(locale, `/books/${entry.slug}`)), name: koreanSeriesText(locale, entry).title })) : []),
    ...issues.map((issue) => ({ url: absoluteUrl(localePath(locale, `/books/${issue.slug}`)), name: bimoji.issueTitle(issue) })),
    ...extraEntries,
  ];
  return <Prose locale={locale}>
    {catalogData(entries, showcase[locale].seriesTitle)}
    <StoreTabs locale={locale} now="books" />
    <Intro label={c.books.eyebrow} title={showcase[locale].seriesTitle}>{outside ? c.books.ledeOutside : c.books.lede}</Intro>
    {locale === 'ja' && <section className={`${s.note} ${s.languageNote}`} aria-labelledby="planned-edition" data-edition="korean-handwriting-ja" data-edition-status="planned">
      <h3 id="planned-edition">{c.books.plannedTitle}</h3>
      <p>{c.books.plannedText}</p>
      {showKorean && <p><Link href="#english-edition">{c.books.plannedLink}</Link></p>}
    </section>}
    {showKorean && <section className={s.section} aria-labelledby="korean-issues" id="english-edition" data-edition="korean-handwriting-en" data-edition-status="preview">
      <div className={s.sectionHead}><h2 id="korean-issues">{c.books.koreanSeriesTitle}</h2></div>
      <p className={s.meta}>{outside ? c.books.koreanSeriesNoteOutside : c.books.koreanSeriesNote}</p>
      {/* The free workbook's state as its own page shows it: downloadable on the English page once offered. */}
      <p className={s.editionFree}><Link href={localePath(locale, koreanFreePath)} lang="en">{free.title}</Link> · {fill(c.common.pages, { pages: koreanFreeEntry.pages })} · {freeOffered ? c.koreanSeries.availableIntro : c.free.statusTitle}</p>
      <IssueGrid items={[]} cards={koreanCards(locale)} locale={locale} />
    </section>}
    <section className={s.section} aria-labelledby="other-audience" data-edition="bimoji-ko" data-edition-status="sale">
      <div className={s.sectionHead}><h2 id="other-audience">{c.books.otherAudience}</h2></div>
      <p className={s.meta}>{c.books.otherAudienceNote}</p>
      <h3 className={s.subhead}>{bimoji.seriesTitle}</h3>
      <IssueGrid items={issues} cards={bimojiCards(locale)} locale={locale} />
      <p className={s.editionFree}><Link href={localePath(locale, '/free-workbook')}>{bimoji.free.title}</Link> · {bimoji.free.label} · {fill(c.common.pages, { pages: freeWorkbook.pages })}</p>
    </section>
    {more}
  </Prose>;
}
