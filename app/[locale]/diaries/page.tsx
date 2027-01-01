import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { FreeFirst, Prose, Txt } from '@/components/catalog-bits';
import { ContentMark } from '@/components/content-mark';
import { str } from '@/lib/content/content';
import { diaryWordsNow, seriesText } from '@/lib/content/server';
import { DiaryGuide } from '@/components/diary-guide';
import { FilterPanel } from '@/components/filter-panel';
import { Ko } from '@/components/ko-text';
import { ResetIcon } from '@/components/reset-icon';
import { DiarySample } from '@/components/outside-free';
import { ShopDiaries } from '@/components/shop-diaries';
import { StoreTabs } from '@/components/store-tabs';
import { salesMode } from '@/lib/site/switches';
import { Intro, ProductGrid } from '@/components/storefront';
import { freeWorkbook } from '@/lib/catalog';
import { diaryCovers } from '@/lib/commerce/diary';
import { coverUrl, diaryFilterOptions, extraProducts, matchesDiary, parseDiaryFilter, productPath, type DiaryFilter } from '@/lib/commerce/readiness';
import { groupCatalog } from '@/lib/commerce/diary-series';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { isDefaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { diaryWords as homeDiaryWords } from '@/lib/i18n/home';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { currentLocale } from '@/lib/i18n/server';
import { englishPages } from '@/lib/shop/diaries';
import s from '@/app/site.module.css';
import { pageMetadata } from '@/lib/seo/metadata';
import { itemList, webPage } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const c = catalogMessages[locale].diaries;
  // Filtered views (?duration=…&colour=…) share this canonical, the unfiltered catalog; only it is in the sitemap.
  const own = await seriesText('coconenne-diary', locale);
  return pageMetadata({ page: { kind: 'diaries' }, title: str(own.meta_title) || c.metaTitle, description: str(own.meta_description) || c.metaDescription, card: `diaries-${locale}` });
}

const filterHref = (locale: Locale, filter: DiaryFilter) => {
  const params = new URLSearchParams();
  if (filter.duration !== null) params.set('duration', String(filter.duration));
  if (filter.format) params.set('format', filter.format);
  if (filter.year !== null) params.set('year', String(filter.year));
  if (filter.colour) params.set('colour', filter.colour);
  const query = params.toString();
  return localePath(locale, query ? `/diaries?${query}` : '/diaries');
};

/**
 * Filters built only from the diaries actually listed: duration, format, year covered, colour. Plain links: the URL is the
 * only filter state, so history, sharing and reloads restore it. One model (groups, applied chips, counts) is rendered
 * twice — a sticky sidebar on wide screens and the FilterPanel disclosure on phones and narrow tablets (DEC-081); the
 * one not in use is display:none, so neither is ever a hidden focus target. A selection the list no longer offers stays
 * applied and is named (“지금 없음”), never dropped. The same filter query works in every storefront language.
 */
async function DiaryCatalog({ all, filter, items, base, locale }: {
  all: Parameters<typeof diaryFilterOptions>[0]; filter: DiaryFilter; items: Parameters<typeof diaryFilterOptions>[0]; base: string | undefined; locale: Locale;
}) {
  const t = catalogMessages[locale].diaries;
  const words = await diaryWordsNow(locale);
  const options = diaryFilterOptions(all);
  const count = groupCatalog(items, words).length;
  const href = (next: DiaryFilter) => filterHref(locale, next);
  const chip = (label: string, next: DiaryFilter, current: boolean) =>
    <li key={label}><Link href={href(next)} prefetch={false} aria-current={current ? 'true' : undefined} scroll={false}>{label}</Link></li>;
  const group = (name: string, choices: React.ReactNode[]) =>
    <div className={s.filterGroup} key={name}><p className={s.filterLabel} aria-hidden="true">{name}</p><ul className={s.filterChips} aria-label={name}>{choices}</ul></div>;
  const hasOptions = options.durations.length + options.formats.length + options.years.length + options.colours.length > 0;
  const formatName = (format: 'dated' | 'undated') => (format === 'dated' ? words.dated : words.undated);
  const applied = [
    filter.duration !== null && { label: words.duration(filter.duration), clear: { ...filter, duration: null }, missing: !options.durations.includes(filter.duration) },
    filter.format && { label: formatName(filter.format), clear: { ...filter, format: '' as const }, missing: !options.formats.includes(filter.format) },
    filter.year !== null && { label: words.year(filter.year), clear: { ...filter, year: null }, missing: !options.years.includes(filter.year) },
    filter.colour && { label: words.colour(filter.colour), clear: { ...filter, colour: '' }, missing: !options.colours.some((c) => c.toLowerCase() === filter.colour.toLowerCase()) },
  ].filter(Boolean) as { label: string; clear: DiaryFilter; missing: boolean }[];
  const groups = <>
    {options.durations.length > 0 && group(t.groupDuration, [chip(t.all, { ...filter, duration: null }, filter.duration === null),
      ...options.durations.map((months) => chip(words.duration(months), { ...filter, duration: months }, filter.duration === months))])}
    {options.formats.length > 0 && group(t.groupFormat, [chip(t.all, { ...filter, format: '' }, filter.format === ''),
      ...options.formats.map((format) => chip(formatName(format), { ...filter, format }, filter.format === format))])}
    {options.years.length > 0 && group(t.groupYear, [chip(t.all, { ...filter, year: null }, filter.year === null),
      ...options.years.map((year) => chip(words.year(year), { ...filter, year }, filter.year === year))])}
    {options.colours.length > 0 && group(t.groupColour, [chip(t.all, { ...filter, colour: '' }, filter.colour === ''),
      ...options.colours.map((colour) => chip(words.colour(colour), { ...filter, colour }, filter.colour.toLowerCase() === colour.toLowerCase()))])}
  </>;
  const chips = applied.length > 0 && <ul className={s.appliedChips} aria-label={t.applied}>
    {applied.map((item) => <li key={item.label} data-missing={item.missing || undefined}>
      <span>{item.label}{item.missing && <span className={s.meta}>{words.separator}{t.missing}</span>}</span>
      <Link href={href(item.clear)} prefetch={false} scroll={false} aria-label={fill(t.remove, { label: item.label })}>✕</Link></li>)}
  </ul>;
  const reset = filterHref(locale, { duration: null, format: '', year: null, colour: '' });
  return <div className={hasOptions ? s.catalogLayout : undefined} data-diary-catalog>
    {hasOptions && <aside className={s.catalogSide} aria-labelledby="diary-filter-title">
      <h2 id="diary-filter-title" className={s.catalogSideTitle}>{t.filter}</h2>
      <nav aria-label={t.filterNav}>{groups}</nav>
    </aside>}
    <div className={s.catalogMain}>
      {hasOptions && <div className={s.filterMobile}>
        <FilterPanel applied={applied.length} count={count} clearHref={reset} resultsId="diary-results"
          labels={{ filter: t.filter, appliedCount: t.appliedCount, results: t.results, showResults: t.showResults, reset: t.reset, navMobile: t.filterNavMobile }}>{groups}</FilterPanel>
      </div>}
      <div className={s.catalogHead}>
        <p id="diary-results" tabIndex={-1} className={s.catalogCount} role="status">{fill(t.count, { count })}</p>
        {chips}
        {applied.length > 0 && <Link href={reset} prefetch={false} scroll={false} className={s.filterReset} data-filter-reset><ResetIcon />{t.reset}</Link>}
      </div>
      {applied.some((item) => item.missing) && <p className={s.meta} role="status">{t.missingNote}</p>}
      {items.length === 0 ? <p className={s.note} role="status">{t.empty} <Link href={reset}>{t.emptyLink}</Link></p>
        : <div className={s.catalogResults}><ProductGrid items={items} locale={locale} previews={!filter.colour} covers={new Map(items.map((item) => [item.slug, coverUrl(item.coverPath, base)]))} /></div>}
    </div>
  </div>;
}

/**
 * Diary PDFs: published products of the diary category, from the database only (DEC-053, DEC-054, DEC-067).
 * The same products and filters in every language. Sold outside, each comes in a Korean and an English edition (there is
 * no Japanese one), and the page says so.
 */
export default async function Diaries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = await currentLocale();
  const t = catalogMessages[locale];
  if (salesMode() === 'external') return <ShopDiaries locale={locale} title={t.diaries.title} description={t.diaries.metaDescription} duration={parseDiaryFilter(await searchParams).duration} />;
  const [sale, own, words] = await Promise.all([saleState(), seriesText('coconenne-diary', locale), diaryWordsNow(locale)]);
  const all = extraProducts(sale.items, 'diary');
  const filter = parseDiaryFilter(await searchParams);
  const items = all.filter((item) => matchesDiary(item, filter));
  const base = supabaseConfig()?.url;
  const korean = isDefaultLocale(locale), outside = salesMode() === 'external';
  const alts = korean ? diaryCovers.map((cover) => cover.alt) : homeDiaryWords[locale].coverAlts;
  // SEO Phase 3 (DEC-088): the diary cards this view shows (one per edition card, linked to the colour it opens).
  const cards = groupCatalog(items, words).map((entry) => entry.kind === 'edition'
    ? { url: absoluteUrl(localePath(locale, productPath(entry.representative.slug))), name: entry.name }
    : { url: absoluteUrl(localePath(locale, productPath(entry.item.slug))), name: entry.item.title });
  const data = <StructuredData page={{ kind: 'diaries' }} nodes={({ canonical, language }) =>
    [webPage({ type: 'CollectionPage', canonical, name: t.diaries.title, description: t.diaries.metaDescription, language, ...(cards.length ? { mainEntity: `${canonical}#items` } : {}) }),
      ...(cards.length ? [itemList(canonical, cards)] : [])]} />;
  return <Prose locale={locale}>{data}<StoreTabs locale={locale} now="diaries" /><Intro label={t.diaries.eyebrow} title={t.diaries.title}>
      <Txt locale={locale} text={str(own.lede) || t.diaries.lede} />
    </Intro>
    {!korean && <p className={`${s.note} ${s.languageNote}`} data-file-language={outside ? 'ko,en' : 'ko'}>{outside ? englishPages() ? t.diaries.fileLanguageBoth : t.diaries.fileLanguageOutside : t.diaries.fileLanguage}</p>}
    {!sale.known ? <p className={s.note} role="status">{t.diaries.unknown}</p>
      : all.length === 0 ? <div className={`${s.card} ${s.diaryPreparing}`}>
          <div className={s.diaryCovers} aria-label={t.diaries.coversLabel} role="group">{diaryCovers.map((cover, index) =>
            <Image key={cover.src} className={s.coverImage} src={cover.src} alt={alts[index]} width={900} height={1200} sizes="(max-width: 650px) 30vw, 150px" />)}</div>
          <div><h2>{t.diaries.preparingTitle}</h2><p>{t.diaries.preparingText}</p></div>
        </div>
      : <DiaryCatalog all={all} filter={filter} items={items} base={base} locale={locale} />}
    {outside && <DiarySample locale={locale} />}
    <section className={s.section} aria-labelledby="diary-choose"><div className={s.sectionHead}><h2 id="diary-choose">{t.diaries.howTo}</h2></div>
      <DiaryGuide locale={locale} />
      <p className={s.meta}><Txt locale={locale} text={str(own.note) || t.diaries.seriesNote} /></p>
    </section>
    <ContentMark kinds={['product', 'series', 'colour']} offers />
    {korean ? <section className={s.section}><div className={s.sectionHead}><h2>{t.common.tryFirst}</h2></div>
      <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} (${freeWorkbook.pages}쪽)`} /></p>
    </section> : <FreeFirst locale={locale} heading="tryFirst" />}
  </Prose>;
}
