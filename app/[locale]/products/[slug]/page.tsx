import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { ColourSwatches, DiaryChoice, PurchaseGuard } from '@/components/diary-options';
import { ContentMark } from '@/components/content-mark';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { str } from '@/lib/content/content';
import { contentsNow, diaryWordsNow, introNow, ownText } from '@/lib/content/server';
import { DiaryPurchase } from '@/components/diary-purchase';
import { Ko } from '@/components/ko-text';
import { DiaryPreviews, type EditionPreview } from '@/components/diary-previews';
import { NavSection } from '@/components/nav-section';
import { ProductCover } from '@/components/product-cover';
import { Purchase, purchaseFallback } from '@/components/purchase';
import { ActionLink, ErrorNote, Intro } from '@/components/storefront';
import { freeWorkbook, won } from '@/lib/catalog';
import { diaryFormat } from '@/lib/commerce/diary';
import { DIARY_SERIES, diaryOptions, seriesMembers } from '@/lib/commerce/diary-series';
import { errorMessage } from '@/lib/commerce/errors';
import { catalogPathFor, coverUrl, diaryFacts, isIssueSlug, productPath } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { diaryIntro } from '@/lib/diary-intros';
import { diaryPreviewGroup, diaryPreviewSet, type DiaryPreviewItem, type DiaryPreviewSet } from '@/lib/diary-previews';
import { englishEditionTitle, englishPreviewSrc, forEnglishEdition } from '@/lib/diary-previews-en';
import { FreeFirst, KoreanOrder, koreanOrderFallback, LanguageFacts, MarkKorean, Prose } from '@/components/catalog-bits';
import { diaryCopy } from '@/lib/i18n/catalog/diary-copy';
import { diaryFactsIn } from '@/lib/i18n/catalog/diary-words';
import { isDefaultLocale, localePath, type Locale, type OtherLocale } from '@/lib/i18n/config';
import { priceIn } from '@/lib/i18n/format';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { currentLocale } from '@/lib/i18n/server';
import type { SaleItem } from '@/lib/commerce/readiness';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

const goodsSeo = async (item: GoodsItem) => ({ kind: 'goods' as const, slug: item.key, locales: searchLocales(item, await itemTexts(item.key)) });
/** A product of Studio's own: a book when it teaches a language, otherwise a product. Its Offers are its buttons. */
async function goodsData(item: GoodsItem, locale: Locale, name: string, description: string) {
  const path = `/products/${item.key}`, seo = await goodsSeo(item), url = absoluteUrl(localePath(seo.locales[0] ?? locale, path)), offers = viewOffers(await goodsView(item, locale), locale), cover = pictureOf((await filesOf([item.cover])).get(item.cover))?.src ?? null, [pdf] = item.pdfs;
  return <StructuredData page={seo} nodes={({ canonical, language }) => {
    const node = item.learning && pdf ? workbook({ path, name, alternateName: item.coverTitle || undefined, description, url, cover, teachesLanguage: item.learning, pdfLanguages: [...new Set([item.learning, ...(item.explanation ? [item.explanation] : []), ...item.pdfs.map((entry) => entry.language)])], pages: pdf.pages, topics: item.contents.map((entry) => entry.title), free: item.free && item.pdfs.every((entry) => !entry.offer || entry.offer.free), offers })
      : productNode({ path, name, description, url, image: cover, sku: item.key, offers });
    return [webPage({ type: 'ItemPage', canonical, name, description, language, mainEntity: node['@id'] as string }), node, ...(item.faq.length ? [faqPage(canonical, language, item.faq.map((entry) => ({ q: entry.title, a: entry.text })))] : [])];
  }} />;
}

// Database products (DEC-053): /products/<slug>. Everything on the page comes from the product's row
// (public.catalog_sale), so a product registered in Studio needs no code change. Drafts and archived
// products are not in catalog_sale and give 404. The 12 monthly issues have built-in pages under /books.

import { ExternalPurchase } from '@/components/external-purchase';
import { DiarySample } from '@/components/outside-free';
import { salesMode } from '@/lib/site/switches';
import { pageMetadata } from '@/lib/seo/metadata';
import { faqPage, product as productNode, webPage, workbook } from '@/lib/seo/jsonld';
import { ShopBook } from '@/components/shop-book';
import { ShopDiary, shopDiary } from '@/components/shop-diaries';
import { englishPages } from '@/lib/shop/diaries';
import { siteCover } from '@/lib/shop/pictures';
import { goodsPage } from '@/lib/shop/pages';
import { filesOf, goodsNow, goodsView, itemTexts, pictureOf } from '@/lib/goods/server';
import { searchLocales, type GoodsItem } from '@/lib/goods/goods';
import { representatives } from '@/lib/seo/listed';
import { viewOffers } from '@/lib/seo/offers';
import { diarySearch } from '@/lib/seo/search-copy';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';

/**
 * A published product (SEO Phase 3, DEC-088). On the outside stores one purchase of a diary brings every colour, so all its
 * colours are one product here, named by the page that stands for them (lib/seo/listed.ts), without a colour of its own. Its
 * Offers are the page's own buttons; while the site sells by itself, each SKU stays its own product at its KRW price.
 */
function productData(item: SaleItem, stands: string | undefined, { locale, name, description, pageDescription = description, colour, cover }: { locale: Locale; name: string; description: string; pageDescription?: string; colour: string | null; cover: string | null }) {
  const together = salesMode() === 'external' && stands !== undefined, path = productPath(together ? stands : item.slug);
  const offers = salesMode() === 'external' ? viewOffers(item.outside?.view, locale) : locale === 'ko' && item.orderable && item.price ? [{ priceMinor: item.price, currency: 'KRW' as const, url: absoluteUrl(path), store: null }] : [];
  return <StructuredData page={{ kind: 'product', slug: item.slug, shared: item.category === 'diary', representative: stands }} nodes={({ canonical, language }) => {
    const node = productNode({ path, name, description, url: together ? absoluteUrl(localePath(locale, path)) : canonical, image: cover && (siteCover(cover, item.slug) ?? cover), sku: together ? stands : item.slug, category: locale === 'ko' ? item.categoryName : undefined, color: together ? null : colour, offers });
    return [webPage({ type: 'ItemPage', canonical, name, description: pageDescription, language, mainEntity: node['@id'] as string }), node];
  }} />;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  if (isIssueSlug(slug)) return {};
  const sale = await saleState();
  const product = sale.items.get(slug);
  const locale = await currentLocale();
  if (!product) {
    const item = (await goodsNow(locale)).items.find((entry) => entry.key === slug);
    if (!item) return {};
    const cover = pictureOf((await filesOf([item.cover])).get(item.cover));
    return pageMetadata({ page: await goodsSeo(item), title: item.metaTitle || (item.series && item.volume ? `${item.title} — ${item.series.title}`.slice(0, 120) : item.title), description: item.metaDescription || item.summary || item.subtitle || item.title, card: `home-${locale}`,
      picture: cover ? { url: cover.src, width: cover.width, height: cover.height, alt: item.title } : undefined });
  }
  // Diaries are the same files in every storefront language (hreflang among published languages); other products
  // are Korean-storefront pages (lib/seo/policy.ts).
  const diary = product.category === 'diary';
  const stands = representatives(sale.items.values()).get(slug), page = { kind: 'product' as const, slug, shared: diary, representative: stands };
  const card = diary ? `diaries-${locale}` : `home-${locale}`;
  const fallback = catalogMessages[locale].diaries.metaDescription, words = await diaryWordsNow(locale), own = await ownText('product', slug, locale);
  // A grouped diary (DEC-073) is shared under its product name and the colour shown; in search it is described by what it is.
  const view = product.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product, String, words) : null;
  const name = str(own.title) || (view ? `${view.name}${words.separator}${view.colour}` : product.title);
  const group = diary && product.series === DIARY_SERIES ? diaryPreviewGroup(product.diary) : null;
  const found = group && view ? diarySearch(locale, group, { colour: !stands || stands === slug ? null : view.colour, everyColour: salesMode() === 'external', japanese: !!(await goodsNow(locale)).diaries.get(group.key)?.some((pdf) => pdf.language === 'ja') }) : null;
  const written = str(own.meta_title) || str(own.title), description = str(own.meta_description) || str(own.summary) || found?.description || (isDefaultLocale(locale) && product.description) || fallback;
  return pageMetadata({ page, title: written || found?.title || name, absoluteTitle: !written && !!found, description, card, ...(found ? { social: { title: `${name} · coconenne`, description } } : {}) });
}

export default async function ProductPage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  const locale = await currentLocale();
  if (isIssueSlug(slug)) permanentRedirect(localePath(locale, productPath(slug))); // one canonical URL per product
  const sale = await saleState();
  const product = sale.items.get(slug);
  if (!product) {
    // Registered in Studio alone (migration 37): everything on the page comes from there.
    const item = (await goodsNow(locale)).items.find((entry) => entry.key === slug);
    if (!item) notFound();
    return <ShopBook page={await goodsPage(locale, item, (name, description) => goodsData(item, locale, name, description))} />;
  }
  const shopGroup = salesMode() === 'external' ? shopDiary(product) : null;
  if (shopGroup) return <ShopDiary locale={locale} product={product} group={shopGroup} data={(name, description) => productData(product, representatives(sale.items.values()).get(product.slug), { locale, name, cover: coverUrl(product.coverPath, supabaseConfig()?.url), description, pageDescription: catalogMessages[locale].diaries.metaDescription, colour: null })} />;
  // i18n Phase 2: the same product (same SKU, cover, price, previews) described in English or Japanese.
  if (!isDefaultLocale(locale)) return <LocalizedProduct locale={locale} product={product} items={sale.items} />;
  const { error } = await searchParams, outside = salesMode() === 'external';
  const words = await diaryWordsNow(locale), own = await ownText('product', slug, locale), colourText = product.diary.colour ? str((await ownText('colour', product.diary.colour, locale)).text) : '';
  // A member of a known series (DEC-073) offers the colours of exactly its edition; other editions are separate
  // products, listed below as related products, never as purchase options.
  const view = product.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product, won, words) : null;
  if (view && str(own.title)) view.name = str(own.title);
  const seriesName = view && product.series ? words.series[product.series] ?? null : null;
  const cover = coverUrl(product.coverPath, supabaseConfig()?.url);
  const diary = product.category === 'diary';
  const facts = diary ? diaryFacts(product.diary, words.colour)
    : product.issue.month ? [`${product.issue.year ? `${product.issue.year}년 ` : ''}${product.issue.month}월호`] : [];
  // Diaries (DEC-075): price and “구매하기” here; the order form is on the separate checkout page of this SKU.
  // Previews only for a series member whose edition matches an inspected PDF exactly (lib/diary-previews.ts).
  const group = diary && product.series === DIARY_SERIES ? diaryPreviewGroup(product.diary) : null;
  const previews = group ? diaryPreviewSet(group, product.diary.colour) : null;
  const purchase = <Suspense fallback={purchaseFallback}>
    {outside ? <ExternalPurchase slug={product.slug} locale={locale} /> : diary ? <DiaryPurchase slug={product.slug} /> : <Purchase slug={product.slug} title={product.title} />}</Suspense>;
  // Reviewed editorial introduction (DEC-077) only for an edition matched exactly to an inspected PDF group; the
  // database description stays as stored and is shown for every other product.
  const editorial = group ? await introNow(group.key, locale, diaryIntro(group)) : null, contents = group ? await contentsNow(group.key, locale, group.contents) : [];
  const intro = editorial && !str(own.summary)
    ? <section className={`${s.card} ${s.diaryIntro}`} aria-labelledby="diary-intro-title" data-diary-intro={editorial.key}>
        <h2 id="diary-intro-title" className={s.introHeadline}>{editorial.headline.map((line, n) => <span key={n}><Ko text={line} /></span>)}</h2>
        <div className={s.introBody}>{editorial.body.map((line) => <p key={line}><Ko text={line} /></p>)}</div>
        <p className={s.introClosing}><Ko text={editorial.closing} /></p>
        <ul className={s.introFeatures} aria-label="이 다이어리의 구성">{editorial.features.map((feature) => <li key={feature.title}>
          <strong><Ko text={feature.title} /></strong><span><Ko text={feature.text} /></span></li>)}</ul>
        <p className={s.introSummary} data-diary-summary>{editorial.summary.map((part, n) => <span key={part}>{n > 0 && ' · '}<span className={s.keep}>{part}</span></span>)}</p>
      </section>
    : product.description
    ? <div className={s.card}><h2>소개</h2><p className={s.prewrap}>{product.description}</p>
        <div className={s.facts}><p>{diary ? diaryFormat : 'PDF'} · {outside ? catalogMessages.ko.product.paidNoteOutside : catalogMessages.ko.product.paidNote}</p>{facts.map((fact) => <p key={fact}>{fact}</p>)}</div></div>
    : diary ? <div className={s.card}><p>{diaryFormat}{facts.length ? ` · ${facts.join(' · ')}` : ''}</p></div> : null;
  const coverAlt = `${view ? `${view.name} ${view.colour}` : product.title} 표지`;
  // A diary edition with colours (DEC-076): one grid with two aligned rows — cover | introduction, then colour |
  // purchase — in the same column widths as other products; on phones cover, colour, introduction, purchase.
  const hero = view
    ? <DiaryChoice selected={product.slug}>
        <ErrorNote error={errorMessage(error)} />
        <div className={s.diaryHero} data-diary-hero>
          <div className={`${s.visual} ${s.heroCover}`}><ProductCover src={cover} alt={coverAlt} eager /></div>
          <div className={s.heroIntro}>{intro}</div>
          <div className={s.heroColour}><ColourSwatches colours={view.colours} />{outside && <p className={s.meta} data-colour-preview><Ko text={catalogMessages.ko.product.colourPreview} /></p>}{colourText && <p className={s.meta} data-colour-text><Ko text={colourText} /></p>}</div>
          <div className={s.heroBuy}><PurchaseGuard>{purchase}</PurchaseGuard></div>
        </div>
      </DiaryChoice>
    : <div className={s.split}><div className={s.visual}><ProductCover src={cover} alt={coverAlt} eager /></div>
        <div className={s.stack}>
          <ErrorNote error={errorMessage(error)} />
          {intro}
          {purchase}
        </div>
      </div>;
  const data = productData(product, representatives(sale.items.values()).get(product.slug), { locale, name: view ? (outside ? view.name : `${view.name} · ${view.colour}`) : product.title, cover,
    // The product as the page shows it: the reviewed introduction where there is one, otherwise the stored description.
    description: editorial && !str(own.summary) ? editorial.body.join(' ') : product.description || product.title,
    pageDescription: product.description || (diary ? catalogMessages.ko.diaries.metaDescription : product.title), colour: view ? view.colour : null });
  const page = <>{data}<NavSection href={catalogPathFor(product.category)} />
    {/* Grouped diaries (DEC-073): the heading is the shared product name, as on its card and in the colour card;
        the selected colour is shown on its own line. The database title, SKU, checkout target and order snapshot
        are unchanged (the checkout page still names the exact SKU). Standalone or ambiguous products keep their title. */}
    <Intro label={seriesName ?? product.categoryName} title={view ? view.name : product.title} koTitle={diary}><Subtitle own={own} />
      {view && <span data-selected-colour>선택한 색상 <strong className={s.keep}>{view.colour}</strong></span>}
    </Intro>
    {hero}
    {previews && <section className={s.section} aria-labelledby="diary-contents">
      <div className={s.sectionHead}><h2 id="diary-contents">안에 담긴 구성</h2></div>
      {/* Two columns where the section is wide enough, one otherwise (DEC-080). Every item is one cell and the DOM order
          (fixed by item id in the manifest) is the reading order, row by row. Label in bold, then each sentence on its
          own line (DEC-079). */}
      <ul role="list" className={s.contentsGrid} data-diary-contents={previews.group.key}>{contents.map((item) =>
        <li key={item.id} data-content={item.id}>
          <strong>{item.label}<span className={s.visuallyHidden}>: </span></strong>
          {item.text.split(/(?<=[.])\s+/).map((sentence) => <span key={sentence}><Ko text={sentence} />{' '}</span>)}
        </li>)}</ul>
    </section>}
    {previews && <section className={s.section} aria-labelledby="diary-preview">
      <div className={s.sectionHead}><h2 id="diary-preview">내지 미리보기</h2></div>
      <DiaryPreviews editions={previewEditions('ko', previews, previews.items, words)} first="ko" label={`${view?.name ?? product.title} 내지 미리보기`}
        action={catalogMessages.ko.product.previewAction} choice={catalogMessages.ko.product.previewEdition} koText labels={catalogMessages.ko.gallery} />
    </section>}
    {outside && view && <DiarySample locale="ko" />}
    {diary && <section className={s.section} aria-labelledby="diary-file">
      <div className={s.sectionHead}><h2 id="diary-file">파일과 이용 안내</h2></div>
      <ul className={s.usage}>
        <li><Ko text={fill(outside ? catalogMessages.ko.product.fileDeliveryOutside : catalogMessages.ko.product.fileDelivery, { format: diaryFormat, colour: outside && view ? catalogMessages.ko.product.allColours : product.diary.colour ? ` · ${words.colour(product.diary.colour)}` : '' })} /></li>
        <li><Ko text="구매한 분의 기기에서 쓰고 개인 용도로 인쇄할 수 있습니다. 파일이나 인쇄물을 다른 사람과 공유하거나 재판매·재배포할 수 없습니다." /></li>
      </ul>
    </section>}
    <ProductExtras own={own} locale={locale} /><ContentMark kinds={['product', 'series', 'edition', 'colour']} offers />
    {view && view.related.length > 0 && <section className={s.section} aria-labelledby="diary-related">
      <div className={s.sectionHead}><h2 id="diary-related">같은 시리즈의 다른 다이어리</h2></div>
      <p className={s.meta}>기간이나 날짜 형식이 다른 다이어리는 별도 상품입니다. 열면 그 상품의 표지·가격·구매로 바뀝니다.</p>
      <ul className={s.relatedList}>{view.related.map((entry) => <li key={entry.key}>
        <Link href={productPath(entry.slug)}><Ko text={entry.name} /></Link><span className={s.meta}>{entry.price}</span></li>)}</ul>
    </section>}
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 무료 워크북으로</h2><ActionLink href="/free-workbook" light>무료 워크북 보기</ActionLink></div>
      <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} · ${freeWorkbook.pages}쪽`} /></p>
    </section>
  </>;
  // Diary pages only (DEC-078): Korean lines break at spaces; other products are rendered exactly as before.
  return diary ? <div className={s.koProse}>{page}</div> : page;
}

/** This build has the English edition's pages (next.config.ts), and the site sells that edition. */
const englishPreviews = englishPages() && salesMode() === 'external';
/** The previews of both editions: the same pages and colours; the English ones quote what the English file prints. */
function previewEditions(locale: 'ko' | OtherLocale, set: DiaryPreviewSet, items: readonly DiaryPreviewItem[], words: Awaited<ReturnType<typeof diaryWordsNow>>): { ko: EditionPreview; en?: EditionPreview } {
  const c = catalogMessages[locale].product;
  const selected = items.find((item) => item.exactColour);
  const colour = { selected: words.colour(set.selected ?? ''), sample: words.colour(set.group.sample) };
  const facts = (edition: 'ko' | 'en', shown: readonly DiaryPreviewItem[]) => `${fill(englishPreviews ? c.previewFactsEdition : c.previewFacts, { edition: c.previewEdition[edition], total: set.group.total, count: shown.length })} ${
    set.allExact ? fill(c.previewAllExact, colour) : set.selectedLabel ? fill(c.previewMixed, { page: shown[items.indexOf(selected!)]?.title ?? '', ...colour }) : fill(c.previewSample, colour)}`;
  const korean = { items, facts: facts('ko', items) };
  if (!englishPreviews) return { ko: korean };
  const english = items.map((item, at) => ({ ...item, src: englishPreviewSrc(item.src), title: englishEditionTitle(set.group.pages[at], item.title, locale),
    caption: forEnglishEdition(item.caption, locale), alt: forEnglishEdition(item.alt, locale) }));
  return { ko: korean, en: { items: english, facts: facts('en', english) } };
}

/**
 * A product page in English or Japanese (i18n Phase 2). Same product, SKU, cover, colour choice and previews as the
 * Korean page; only the wording changes. Diaries state the language of their files. Products registered in
 * Studio keep their Korean title and description (no translation exists), marked as Korean. Ordering links to the
 * product's Korean page (KoreanOrder); no order form, notice or checkout runs in another language.
 */
async function LocalizedProduct({ locale, product, items }: { locale: OtherLocale; product: SaleItem; items: ReadonlyMap<string, SaleItem> }) {
  const c = catalogMessages[locale];
  const words = await diaryWordsNow(locale), own = await ownText('product', product.slug, locale), colourText = product.diary.colour ? str((await ownText('colour', product.diary.colour, locale)).text) : '';
  const price = (amount: number) => priceIn(locale, amount);
  const view = product.series ? diaryOptions(seriesMembers(items.values(), product.series), product, price, words) : null;
  if (view && str(own.title)) view.name = str(own.title);
  const seriesName = view && product.series ? words.series[product.series] ?? null : null;
  const cover = coverUrl(product.coverPath, supabaseConfig()?.url);
  const diary = product.category === 'diary';
  const group = diary && product.series === DIARY_SERIES ? diaryPreviewGroup(product.diary) : null;
  const set = group ? diaryPreviewSet(group, product.diary.colour) : null;
  const copy = diaryCopy[locale];
  const pages = group ? new Map(copy.pages(group).map((page) => [page.page, page])) : null;
  const previews = set && pages ? set.items.map((item) => {
    const page = pages.get(item.page);
    const shown = item.src.match(/-(sage|oatmeal|dusty-blue|rose-beige|aqua-2027)-p\d+\.jpg$/)?.[1]?.replace('-', '_') ?? '';
    const colour = words.colour(shown);
    return { ...item, title: page?.title ?? item.title, caption: page?.caption ?? item.caption,
      alt: fill(c.product.colourAlt, { alt: page?.alt ?? item.alt, colour }),
      colourNote: item.exactColour ? fill(c.product.colourExact, { colour }) : fill(c.product.colourSample, { colour }) };
  }) : null;
  const intro = group && !str(own.summary) ? await introNow(group.key, locale, copy.intro(group)) : null, contents = group ? await contentsNow(group.key, locale, copy.contents(group)) : [];
  const title = view ? view.name : product.title;
  const titleLang = view || str(own.title) ? undefined : 'ko';
  const koreanPath = productPath(product.slug);
  const outside = salesMode() === 'external';
  const order = <Suspense fallback={koreanOrderFallback}>{outside ? <ExternalPurchase slug={product.slug} locale={locale} /> : <KoreanOrder locale={locale} slug={product.slug} koreanPath={koreanPath} />}</Suspense>;
  const facts = diary ? diaryFactsIn(locale, product.diary) : [];
  const about = intro
    ? <section className={`${s.card} ${s.diaryIntro}`} aria-labelledby="diary-intro-title" data-diary-intro={intro.key}>
        <h2 id="diary-intro-title" className={s.introHeadline}>{intro.headline.map((line, n) => <span key={n}>{line}</span>)}</h2>
        <div className={s.introBody}>{intro.body.map((line) => <p key={line}>{line}</p>)}</div>
        <p className={s.introClosing}>{intro.closing}</p>
        <ul className={s.introFeatures} aria-label={c.product.featuresLabel}>{intro.features.map((feature) => <li key={feature.title}>
          <strong>{feature.title}</strong><span><MarkKorean text={feature.text} /></span></li>)}</ul>
        <p className={s.introSummary} data-diary-summary>{intro.summary.map((part, n) => <span key={part}>{n > 0 && words.separator}<span className={s.keep}>{part}</span></span>)}</p>
      </section>
    : <div className={s.card}><h2>{c.product.intro}</h2>
        {str(own.summary) ? <p className={s.prewrap}>{str(own.summary)}</p> : product.description && <><p className={s.meta}>{c.product.koreanText}</p><p className={s.prewrap} lang="ko">{product.description}</p></>}
        <div className={s.facts}><p>{diary ? words.format : 'PDF'}</p>{facts.map((fact) => <p key={fact}>{fact}</p>)}</div></div>;
  const languages = <LanguageFacts locale={locale} pdf={outside && view ? ['ko', 'en'] : ['ko']} pdfText={outside && view ? c.diaries.pdfEditions : undefined} />;
  const hero = view
    ? <DiaryChoice selected={product.slug} locale={locale}>
        <div className={s.diaryHero} data-diary-hero>
          <div className={`${s.visual} ${s.heroCover}`}><ProductCover src={cover} alt={fill(c.product.coverAlt, { title: `${view.name} ${view.colour}` })} eager missing={c.common.coverPreparing} /></div>
          <div className={s.heroIntro}>{about}</div>
          <div className={s.heroColour}><ColourSwatches colours={view.colours}
            labels={{ heading: c.product.colours, selected: c.product.colourSelected, link: c.product.colourLink, loading: c.product.colourLoading }} />{outside && <p className={s.meta} data-colour-preview>{c.product.colourPreview}</p>}{colourText && <p className={s.meta} data-colour-text>{colourText}</p>}</div>
          <div className={s.heroBuy}><PurchaseGuard>{order}</PurchaseGuard></div>
        </div>
      </DiaryChoice>
    : <div className={s.split}><div className={s.visual}><ProductCover src={cover} alt={fill(c.product.coverAlt, { title })} eager missing={c.common.coverPreparing} /></div>
        <div className={s.stack}>{about}{diary && languages}{order}</div>
      </div>;
  return <Prose locale={locale}>
    {productData(product, representatives(items.values()).get(product.slug), { locale, name: view ? (salesMode() === 'external' ? view.name : `${view.name}${words.separator}${view.colour}`) : product.title, cover,
      // The product as this page describes it (its visible introduction); the page itself by its meta description.
      description: intro ? intro.body.join(' ') : product.description || product.title,
      pageDescription: diary ? catalogMessages[locale].diaries.metaDescription : undefined, colour: view ? view.colour : null })}
    <div data-product-page={product.slug} data-sku={product.slug}>
      <NavSection href={catalogPathFor(product.category)} />
      <Intro label={seriesName ?? product.categoryName} title={title} titleLang={titleLang}><Subtitle own={own} />
        {view && <span data-selected-colour>{c.product.selectedColour} <strong className={s.keep}>{view.colour}</strong></span>}
      </Intro>
      {diary && <p className={`${s.note} ${s.languageNote}`} data-file-language={outside && view ? 'ko,en' : 'ko'}>{outside && view ? englishPreviews ? c.diaries.fileLanguageBoth : c.diaries.fileLanguageOutside : c.diaries.fileLanguage}</p>}
      {hero}
      {view && <div className={s.section}>{languages}</div>}
      {group && <section className={s.section} aria-labelledby="diary-contents">
        <div className={s.sectionHead}><h2 id="diary-contents">{c.product.contents}</h2></div>
        <ul role="list" className={s.contentsGrid} data-diary-contents={group.key}>{contents.map((item) =>
          <li key={item.id} data-content={item.id}>
            <strong>{item.label}<span className={s.visuallyHidden}>: </span></strong><span><MarkKorean text={item.text} /></span>
          </li>)}</ul>
      </section>}
      {set && previews && <section className={s.section} aria-labelledby="diary-preview">
        <div className={s.sectionHead}><h2 id="diary-preview">{c.product.preview}</h2></div>
        <DiaryPreviews editions={previewEditions(locale, set, previews, words)} first={locale === 'en' ? 'en' : 'ko'} label={fill(c.product.previewLabel, { title })}
          action={c.product.previewAction} choice={c.product.previewEdition} labels={c.gallery} />
      </section>}
      {outside && view && <DiarySample locale={locale} />}
      {diary && <section className={s.section} aria-labelledby="diary-file">
        <div className={s.sectionHead}><h2 id="diary-file">{c.product.file}</h2></div>
        <ul className={s.usage}>
          <li>{fill(outside ? c.product.fileDeliveryOutside : c.product.fileDelivery, { format: words.format, colour: outside && view ? c.product.allColours : product.diary.colour ? `${words.separator}${words.colour(product.diary.colour)}` : '' })}</li>
          <li>{c.product.fileUse}</li>
        </ul>
      </section>}
      {view && view.related.length > 0 && <section className={s.section} aria-labelledby="diary-related">
        <div className={s.sectionHead}><h2 id="diary-related">{c.product.related}</h2></div>
        <p className={s.meta}>{c.product.relatedNote}</p>
        <ul className={s.relatedList}>{view.related.map((entry) => <li key={entry.key}>
          <Link href={localePath(locale, productPath(entry.slug))}>{entry.name}</Link><span className={s.meta}>{entry.price}</span></li>)}</ul>
      </section>}
      <ProductExtras own={own} locale={locale} /><ContentMark kinds={['product', 'series', 'edition', 'colour']} offers />
      <FreeFirst locale={locale} heading="freeFirst" />
    </div>
  </Prose>;
}
