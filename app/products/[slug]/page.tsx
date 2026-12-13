import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { ColourSwatches, DiaryChoice, PurchaseGuard } from '@/components/diary-options';
import { DiaryPurchase } from '@/components/diary-purchase';
import { Ko } from '@/components/ko-text';
import { PreviewGallery } from '@/components/preview-gallery';
import { NavSection } from '@/components/nav-section';
import { ProductCover } from '@/components/product-cover';
import { Purchase, purchaseFallback } from '@/components/purchase';
import { ActionLink, ErrorNote, Intro } from '@/components/storefront';
import { freeWorkbook, won } from '@/lib/catalog';
import { colourLabel, diaryFormat } from '@/lib/commerce/diary';
import { DIARY_SERIES, diaryOptions, knownSeries, seriesMembers } from '@/lib/commerce/diary-series';
import { errorMessage } from '@/lib/commerce/errors';
import { catalogPathFor, coverUrl, diaryFacts, isIssueSlug, productPath } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { diaryIntro } from '@/lib/diary-intros';
import { diaryPreviewGroup, diaryPreviewSet } from '@/lib/diary-previews';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

// Database products (DEC-053): /products/<slug>. Everything on the page comes from the product's row
// (public.catalog_sale), so a product registered in Studio needs no code change. Drafts and archived
// products are not in catalog_sale and give 404. The 12 monthly issues have built-in pages under /books.

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  if (isIssueSlug(slug)) return {};
  const sale = await saleState();
  const product = sale.items.get(slug);
  // A grouped diary (DEC-073) is titled by its shared product name and selected colour; others by their own title.
  const view = product?.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product) : null;
  return product ? { title: view ? `${view.name} · ${view.colour}` : product.title, description: product.description ?? undefined, alternates: { canonical: productPath(slug) } } : {};
}

export default async function ProductPage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  if (isIssueSlug(slug)) permanentRedirect(productPath(slug)); // one canonical URL per product
  const sale = await saleState();
  const product = sale.items.get(slug);
  if (!product) notFound();
  const { error } = await searchParams;
  // A member of a known series (DEC-073) offers the colours of exactly its edition; other editions are separate
  // products, listed below as related products, never as purchase options.
  const view = product.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product, won) : null;
  const seriesName = view && product.series ? knownSeries[product.series].name : null;
  const cover = coverUrl(product.coverPath, supabaseConfig()?.url);
  const diary = product.category === 'diary';
  const facts = diary ? diaryFacts(product.diary)
    : product.issue.month ? [`${product.issue.year ? `${product.issue.year}년 ` : ''}${product.issue.month}월호`] : [];
  // Diaries (DEC-075): price and “구매하기” here; the order form is on the separate checkout page of this SKU.
  // Previews only for a series member whose edition matches an inspected PDF exactly (lib/diary-previews.ts).
  const group = diary && product.series === DIARY_SERIES ? diaryPreviewGroup(product.diary) : null;
  const previews = group ? diaryPreviewSet(group, product.diary.colour) : null;
  const purchase = <Suspense fallback={purchaseFallback}>
    {diary ? <DiaryPurchase slug={product.slug} /> : <Purchase slug={product.slug} title={product.title} />}</Suspense>;
  // Reviewed editorial introduction (DEC-077) only for an edition matched exactly to an inspected PDF group; the
  // database description stays as stored and is shown for every other product.
  const editorial = group ? diaryIntro(group) : null;
  const intro = editorial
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
        <div className={s.facts}><p>{diary ? diaryFormat : 'PDF'} · 입금 확인 후 내 서재에서 받기</p>{facts.map((fact) => <p key={fact}>{fact}</p>)}</div></div>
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
          <div className={s.heroColour}><ColourSwatches colours={view.colours} /></div>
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
  const page = <><NavSection href={catalogPathFor(product.category)} />
    {/* Grouped diaries (DEC-073): the heading is the shared product name, as on its card and in the colour card;
        the selected colour is shown on its own line. The database title, SKU, checkout target and order snapshot
        are unchanged (the checkout page still names the exact SKU). Standalone or ambiguous products keep their title. */}
    <Intro label={seriesName ?? product.categoryName} title={view ? view.name : product.title} koTitle={diary}>
      {view && <span data-selected-colour>선택한 색상 <strong className={s.keep}>{view.colour}</strong></span>}
    </Intro>
    {hero}
    {previews && <section className={s.section} aria-labelledby="diary-contents">
      <div className={s.sectionHead}><h2 id="diary-contents">안에 담긴 구성</h2></div>
      {/* Two columns where the section is wide enough, one otherwise (DEC-080). Every item is one cell and the DOM order
          (fixed by item id in the manifest) is the reading order, row by row. Label in bold, then each sentence on its
          own line (DEC-079). */}
      <ul role="list" className={s.contentsGrid} data-diary-contents={previews.group.key}>{previews.group.contents.map((item) =>
        <li key={item.id} data-content={item.id}>
          <strong>{item.label}<span className={s.visuallyHidden}>: </span></strong>
          {item.text.split(/(?<=[.])\s+/).map((sentence) => <span key={sentence}><Ko text={sentence} />{' '}</span>)}
        </li>)}</ul>
    </section>}
    {previews && <section className={s.section} aria-labelledby="diary-preview">
      <div className={s.sectionHead}><h2 id="diary-preview">내지 미리보기</h2></div>
      {/* Facts first; the action sentence is its own line (DEC-079), so it is never split across the end of
          a long paragraph. It wraps naturally only where the column is too narrow for it. */}
      <div className={s.previewLede} data-preview-colours>
        <p><Ko text={`실제 PDF(${previews.group.total}쪽)에서 고른 ${previews.items.length}쪽입니다. ${previews.allExact
          ? `모든 쪽이 고른 색상(${previews.selectedLabel})의 내지입니다.`
          : previews.selectedLabel
            ? `‘${previews.items.find((item) => item.exactColour)?.title}’ 쪽은 고른 색상(${previews.selectedLabel})의 내지이고, 나머지 쪽은 ${previews.sampleLabel} 색상 견본입니다. 색상마다 바탕과 강조색만 다르고 구성과 문구는 같습니다.`
            : `모든 쪽이 ${previews.sampleLabel} 색상 견본입니다. 색상마다 바탕과 강조색만 다르고 구성과 문구는 같습니다.`}`} /></p>
        <p data-preview-action><Ko text="페이지를 누르면 크게 볼 수 있습니다." /></p>
      </div>
      <PreviewGallery items={previews.items} label={`${view?.name ?? product.title} 내지 미리보기`} koText />
    </section>}
    {diary && <section className={s.section} aria-labelledby="diary-file">
      <div className={s.sectionHead}><h2 id="diary-file">파일과 이용 안내</h2></div>
      <ul className={s.usage}>
        <li><Ko text={`${diaryFormat}${product.diary.colour ? ` · ${colourLabel(product.diary.colour)}` : ''}. 계좌이체 입금이 확인되면 내 서재에서 PDF 파일을 받습니다. 배송 정보는 필요하지 않습니다.`} /></li>
        <li><Ko text="구매한 분의 기기에서 쓰고 개인 용도로 인쇄할 수 있습니다. 파일이나 인쇄물을 다른 사람과 공유하거나 재판매·재배포할 수 없습니다." /></li>
      </ul>
    </section>}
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
