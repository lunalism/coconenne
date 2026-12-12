import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { DiaryOptions } from '@/components/diary-options';
import { NavSection } from '@/components/nav-section';
import { ProductCover } from '@/components/product-cover';
import { Purchase, purchaseFallback } from '@/components/purchase';
import { ActionLink, ErrorNote, Intro } from '@/components/storefront';
import { freeWorkbook } from '@/lib/catalog';
import { diaryFormat } from '@/lib/commerce/diary';
import { diaryOptions, knownSeries, seriesMembers } from '@/lib/commerce/diary-series';
import { errorMessage } from '@/lib/commerce/errors';
import { catalogPathFor, coverUrl, diaryFacts, isIssueSlug, productPath } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

// Database products (DEC-053): /products/<slug>. Everything on the page comes from the product's row
// (public.catalog_sale), so a product registered in Studio needs no code change. Drafts and archived
// products are not in catalog_sale and give 404. The 12 monthly issues have built-in pages under /books.

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  if (isIssueSlug(slug)) return {};
  const product = (await saleState()).items.get(slug);
  return product ? { title: product.title, description: product.description ?? undefined, alternates: { canonical: productPath(slug) } } : {};
}

export default async function ProductPage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  if (isIssueSlug(slug)) permanentRedirect(productPath(slug)); // one canonical URL per product
  const sale = await saleState();
  const product = sale.items.get(slug);
  if (!product) notFound();
  const { error } = await searchParams;
  // A member of a known series (DEC-069) offers its siblings' options; each option is another published product.
  const groups = product.series ? diaryOptions(seriesMembers(sale.items.values(), product.series), product) : null;
  const seriesName = groups && product.series ? knownSeries[product.series].name : null;
  const cover = coverUrl(product.coverPath, supabaseConfig()?.url);
  const diary = product.category === 'diary';
  const facts = diary ? diaryFacts(product.diary)
    : product.issue.month ? [`${product.issue.year ? `${product.issue.year}년 ` : ''}${product.issue.month}월호`] : [];
  const details = <div className={s.stack}>
        {product.description && <div className={s.card}><h2>소개</h2><p className={s.prewrap}>{product.description}</p>
          <div className={s.facts}><p>{diary ? diaryFormat : 'PDF'} · 입금 확인 후 내 서재에서 받기</p>{facts.map((fact) => <p key={fact}>{fact}</p>)}</div></div>}
        {diary && <div className={s.card}><h2>이용 범위</h2><ul className={s.plainList}>
          {!product.description && <li>{diaryFormat}{facts.length ? ` · ${facts.join(' · ')}` : ''}</li>}
          <li>구매한 분의 기기에서 쓰고 개인 용도로 인쇄할 수 있습니다. 파일이나 인쇄물을 다른 사람과 공유하거나 재판매·재배포할 수 없습니다.</li>
        </ul></div>}
        <Suspense fallback={purchaseFallback}><Purchase slug={product.slug} title={product.title} /></Suspense>
      </div>;
  return <><NavSection href={catalogPathFor(product.category)} />
    <Intro label={seriesName ?? product.categoryName} title={product.title} />
    <div className={s.split}><div className={s.visual}><ProductCover src={cover} alt={`${product.title} 표지`} eager /></div>
      <div className={s.stack}>
        <ErrorNote error={errorMessage(error)} />
        {groups ? <DiaryOptions groups={groups} selected={product.slug}>{details}</DiaryOptions> : details}
      </div>
    </div>
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 무료 워크북으로</h2><ActionLink href="/free-workbook" light>무료 워크북 보기</ActionLink></div>
      <p><Link href="/free-workbook">{freeWorkbook.title}</Link> · {freeWorkbook.label} · {freeWorkbook.pages}쪽</p>
    </section>
  </>;
}
