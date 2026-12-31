import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { Ko } from '@/components/ko-text';
import { KoreanOrder, koreanOrderFallback, LanguageFacts, Prose } from '@/components/catalog-bits';
import { ContentMark } from '@/components/content-mark';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { list, str } from '@/lib/content/content';
import { hiddenProducts, ownText } from '@/lib/content/server';
import { ShopBook } from '@/components/shop-book';
import { workbookPage } from '@/lib/shop/pages';
import { KoreanSeriesPage } from '@/components/korean-series-page';
import { PreviewGallery } from '@/components/preview-gallery';
import { ActionLink, CoverImage, ErrorNote, Intro } from '@/components/storefront';
import { findIssue, freeWorkbook, issueSummary, printedSeriesTitle, type Issue } from '@/lib/catalog';
import { errorMessage } from '@/lib/commerce/errors';
import { productPath } from '@/lib/commerce/readiness';
import { saleState, type SaleState } from '@/lib/commerce/sale';
import { Purchase, purchaseFallback } from '@/components/purchase';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { findKoreanIssue, koreanEditions, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { isDefaultLocale, localePath, type OtherLocale } from '@/lib/i18n/config';
import { editions, editionServed } from '@/lib/i18n/editions';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { issuePreviews, issueUsage } from '@/lib/previews';
import s from '@/app/site.module.css';
import { ExternalPurchase } from '@/components/external-purchase';
import { salesMode } from '@/lib/site/switches';
import { pageMetadata } from '@/lib/seo/metadata';
import { webPage, workbook } from '@/lib/seo/jsonld';
import { workbookListed } from '@/lib/seo/listed';
import { viewOffers } from '@/lib/seo/offers';
import { bimojiSearch, koreanIssueSearch } from '@/lib/seo/search-copy';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import type { KoreanSeriesEntry } from '@/lib/i18n/catalog/korean-series';
import type { Locale } from '@/lib/i18n/config';

/**
 * A monthly workbook of 365일 일본어 바른 글씨 습관 (SEO Phase 3, DEC-088). Its Offer is
 * the one its own button shows: the outside store's, or this site's while it sells by itself.
 */
async function bimojiData(issue: Issue, slug: string, locale: Locale, name: string, description: string) {
  const state = await saleState(), sale = state.items.get(slug);
  const offers = salesMode() === 'external' ? viewOffers(state.outside.get(slug)?.view, locale)
    : locale === 'ko' && sale?.orderable && sale.price ? [{ priceMinor: sale.price, currency: 'KRW' as const, url: absoluteUrl(`/books/${slug}`), store: null }] : [];
  return <StructuredData page={{ kind: 'bimoji-issue', slug, listed: listedNow(state, slug) }} nodes={({ canonical, language }) => {
    const item = workbook({
      path: `/books/${slug}`, name, alternateName: `${printedSeriesTitle} ${issue.month}月号`, description, url: absoluteUrl(`/books/${slug}`),
      cover: issue.cover, teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: issue.pages, topics: [issue.theme], free: false, offers,
    });
    return [webPage({ type: 'ItemPage', canonical, name, description, language, mainEntity: item['@id'] as string }), item];
  }} />;
}

/** A Korean handwriting issue. Sold on the outside stores only, so its Offer is the one its button shows, if any. */
async function koreanIssueData(entry: KoreanSeriesEntry, locale: Locale) {
  const state = await saleState();
  const text = koreanSeriesText(locale, entry), { language: explained } = koreanEditions[entry.edition];
  return <StructuredData page={{ kind: 'korean-issue', slug: entry.slug!, explained, listed: listedNow(state, entry.slug!) }} nodes={({ canonical, language }) => {
    const item = workbook({
      // Identified by the page in the language that explains it; each language names it as its page shows it.
      path: `/${explained}/books/${entry.slug}`, name: text.title, description: text.description, url: absoluteUrl(`/${explained}/books/${entry.slug}`),
      cover: entry.cover, teachesLanguage: 'ko', pdfLanguages: ['ko', explained], pages: entry.pages, topics: [...entry.topics], free: false, offers: viewOffers(state.outside.get(entry.slug!)?.view, locale),
    });
    return [webPage({ type: 'ItemPage', canonical, name: text.title, description: text.description, language, mainEntity: item['@id'] as string }), item];
  }} />;
}

/** Whether searchers of its language are sent to this workbook now (lib/seo/listed.ts); selling here, a published product row decides. */
const listedNow = (state: SaleState, slug: string) => (salesMode() === 'external' ? workbookListed(state.outside.get(slug)?.view) : state.items.has(slug));

type Params = { params: Promise<{ slug: string }> };

/** The Korean Handwriting issue for this slug when its edition is served to this request (else null → 404). */
async function servedKoreanIssue(slug: string) {
  const entry = findKoreanIssue(slug);
  return entry && !(await hiddenProducts()).has(slug) && editionServed(entry.edition, (await currentAvailability()).served) ? entry : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const locale = await currentLocale();
  const issue = (await hiddenProducts()).has(slug) ? undefined : findIssue(slug), own = await ownText('product', slug, locale);
  const written = { title: str(own.meta_title) || str(own.title), description: str(own.meta_description) || str(own.summary) };
  if (issue) {
    // Primary (Korean storefront) while it is on sale or only paused.
    const page = { kind: 'bimoji-issue' as const, slug, listed: listedNow(await saleState(), slug) }, found = bimojiSearch(issue);
    if (isDefaultLocale(locale)) return pageMetadata({ page, title: written.title || found.title, absoluteTitle: !written.title, card: slug, description: written.description || found.description,
      social: { title: `${str(own.title) || issue.title} · coconenne`, description: written.description || found.description } });
    return pageMetadata({ page, title: written.title || bimojiCopy[locale].issueTitle(issue), description: written.description || bimojiCopy[locale].summary, card: slug });
  }
  const korean = await servedKoreanIssue(slug);
  if (korean) {
    const text = koreanSeriesText(locale, korean), found = koreanIssueSearch(locale, korean), description = written.description || found?.description || text.description;
    return pageMetadata({ page: { kind: 'korean-issue', slug, explained: koreanEditions[korean.edition].language, listed: listedNow(await saleState(), slug) }, title: written.title || found?.title || text.title, absoluteTitle: !written.title && !!found, description,
      social: { title: `${str(own.title) || text.title} · coconenne`, description }, card: korean.edition === 'korean-handwriting-ja' ? 'korean-series-ja' : slug });
  }
  return {};
}

/**
 * Facts come from the real catalog; sale readiness and the price only from
 * Supabase (public.catalog_sale), and the purchase notice only from an
 * owner-activated version. Without them no order form is rendered, and the
 * server action and public.place_order refuse the order anyway.
 *
 * i18n Phase 2: in English and Japanese the same workbook is described in that language (same slug, cover, PDF and
 * previews), with its learning, explanation and PDF languages stated; ordering links to its Korean page. The
 * English-explained Korean Handwriting issues (/books/korean-handwriting-NN) are preview pages, in any language,
 * only where that edition is served.
 */
export default async function IssuePage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  const locale = await currentLocale();
  const issue = findIssue(slug), own = await ownText('product', slug, locale);
  if ((await hiddenProducts()).has(slug)) notFound();
  const { error } = await searchParams;
  if (!issue) {
    const korean = await servedKoreanIssue(slug);
    if (korean) return salesMode() === 'external' ? <ShopBook page={await workbookPage(locale, korean, () => koreanIssueData(korean, locale))} /> : <>{koreanIssueData(korean, locale)}<KoreanSeriesPage locale={locale} entry={korean} /></>;
    // Not a built-in issue. A product registered in Studio lives at /products/<slug>; send old-style links
    // there only if it is published (drafts stay invisible: 404, never a redirect that reveals them).
    const product = (await saleState()).items.get(slug);
    if (!product) notFound();
    permanentRedirect(localePath(locale, productPath(slug)));
  }
  if (salesMode() === 'external') return <ShopBook page={await workbookPage(locale, issue, (name, description) => bimojiData(issue, slug, locale, name, description))} />;
  if (!isDefaultLocale(locale)) return <>{await bimojiData(issue, slug, locale, str(own.title) || bimojiCopy[locale].issueTitle(issue), str(own.summary) || bimojiCopy[locale].summary)}<LocalizedIssue locale={locale} issue={issue} slug={slug} /></>;
  const previews = issuePreviews(issue);
  const c = catalogMessages.ko;

  // Korean wrapping (DEC-081): the storefront content is in .koProse; the order form (Purchase) is left as it is.
  return <>{await bimojiData(issue, slug, locale, str(own.title) || issue.title, str(own.summary) || `${issue.shortTitle} · ${issue.theme} · A4 PDF ${issue.pages}쪽, ${issue.days}일 과정. ${issueSummary}`)}<div className={s.koProse}><Intro label={`월간 교재 · ${issue.shortTitle}`} title={str(own.title) || issue.title}><Subtitle own={own} /><span lang={issue.themeLang}>{issue.theme}</span></Intro></div>
    <div className={s.split}><div className={s.visual}><CoverImage src={issue.cover} alt={issue.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <ErrorNote error={errorMessage(error)} />
        <div className={s.koProse}><div className={s.card}><h2>교재 구성</h2>
          <p>{str(own.summary) || issueSummary}</p>
          <div className={s.facts}>
            <p>A4 PDF · {typeof own.pages === 'number' ? own.pages : issue.pages}쪽 (연습 {issue.practicePages}쪽)</p>
            <p>{issue.days}일 과정 · 하루 3쪽</p>
            <p>단어 {issue.words}개 · 일상 표현 {issue.expressions}개 · 응용 문장 {issue.sentences}개{issue.grammar ? ' · 오늘의 문법' : ''}</p>
            <p className={s.meta}>표지 제목 <span lang="ja">{printedSeriesTitle} {issue.month}月号</span></p>
          </div>
        </div></div>
        {/* Sale state streams in; the 404 above is decided before this boundary. Same-shape placeholder. */}
        <Suspense fallback={purchaseFallback}>{salesMode() === 'external' ? <ExternalPurchase slug={slug} locale={locale} /> : <Purchase slug={slug} title={issue.title} />}</Suspense>
      </div>
    </div>
    <div className={s.koProse}>
    <section className={s.section} aria-labelledby="issue-preview"><div className={s.sectionHead}><h2 id="issue-preview">{issue.shortTitle} 미리 보기</h2></div>
      <p className={s.lede}><Ko text={`실제 교재의 학습 안내와 1일차 3쪽입니다. 날마다 이 3쪽 구성으로 ${issue.days}일을 이어 갑니다. 페이지를 누르면 크게 볼 수 있습니다.`} /></p>
      <PreviewGallery items={previews} label={`${issue.shortTitle} 미리 보기`} koText labels={c.gallery} />
    </section>
    <section className={s.section} aria-labelledby="issue-usage"><div className={s.sectionHead}><h2 id="issue-usage">이렇게 사용하세요</h2></div>
      <ol className={s.usage}>{(list(own.usage).length ? list(own.usage) : issueUsage).map((line) => <li key={line}><Ko text={line} /></li>)}</ol>
    </section>
    <ProductExtras own={own} locale={locale} shown={['usage', 'pages']} /><ContentMark kinds={['product']} offers />
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 무료 워크북으로</h2><ActionLink href="/free-workbook" light>무료 워크북 보기</ActionLink></div>
      <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} · ${freeWorkbook.pages}쪽`} /></p>
    </section>
    </div>
  </>;
}

/** The same Korean-explained Japanese workbook, described in English or Japanese. No order form: see KoreanOrder. */
async function LocalizedIssue({ locale, issue, slug }: { locale: OtherLocale; issue: Issue; slug: string }) {
  const copy = bimojiCopy[locale], own = await ownText('product', slug, locale);
  const c = catalogMessages[locale];
  const theme = copy.theme(issue);
  const short = copy.issueShort(issue);
  const edition = editions['bimoji-ko'];
  return <Prose locale={locale}>
    <div data-edition={edition.id} data-edition-status={edition.status} data-product-page={slug}>
      <Intro label={fill(c.issue.eyebrow, { short })} title={str(own.title) || copy.issueTitle(issue)}><Subtitle own={own} /><span lang={theme.lang}>{theme.text}</span></Intro>
      <div className={s.split}><div className={s.visual}><CoverImage src={issue.cover} alt={copy.coverAlt(issue)} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
        <div className={s.stack}>
          <section className={s.card} aria-labelledby="issue-contents"><h2 id="issue-contents">{c.issue.contents}</h2>
            <p>{str(own.summary) || copy.summary}</p>
            <div className={s.facts}>
              {copy.facts(issue).map((fact) => <p key={fact}>{fact}</p>)}
              <p className={s.meta}>{c.issue.printedTitle} <span lang="ja">{printedSeriesTitle} {issue.month}月号</span></p>
            </div>
          </section>
          <LanguageFacts locale={locale} learning={edition.learning} explanation={edition.explanation} pdf={edition.pdfLanguages} />
          <Suspense fallback={koreanOrderFallback}>{salesMode() === 'external' ? <ExternalPurchase slug={slug} locale={locale} /> : <KoreanOrder locale={locale} slug={slug} koreanPath={productPath(slug)} />}</Suspense>
        </div>
      </div>
      <section className={s.section} aria-labelledby="issue-preview"><div className={s.sectionHead}><h2 id="issue-preview">{fill(c.issue.preview, { short })}</h2></div>
        <p className={s.lede}>{fill(c.issue.previewLede, { days: issue.days })}</p>
        <PreviewGallery items={copy.previews(issue)} label={fill(c.issue.preview, { short })} labels={c.gallery} />
      </section>
      <section className={s.section} aria-labelledby="issue-usage"><div className={s.sectionHead}><h2 id="issue-usage">{c.common.usage}</h2></div>
        <ol className={s.usage}>{(list(own.usage).length ? list(own.usage) : copy.usage).map((line) => <li key={line}>{line}</li>)}</ol>
      </section>
      <ProductExtras own={own} locale={locale} shown={['usage']} /><ContentMark kinds={['product']} offers />
      {/* This workbook's own free companion (same audience: Japanese handwriting, Korean explanations). */}
      <section className={s.section}><div className={s.sectionHead}><h2>{c.common.freeFirst}</h2><ActionLink href={localePath(locale, '/free-workbook')} light>{c.common.freeLink}</ActionLink></div>
        <p><Link href={localePath(locale, '/free-workbook')}>{copy.free.title}</Link> · {copy.free.label} · {fill(c.common.pages, { pages: freeWorkbook.pages })}</p>
      </section>
    </div>
  </Prose>;
}
