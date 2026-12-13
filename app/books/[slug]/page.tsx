import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { Ko } from '@/components/ko-text';
import { PreviewGallery } from '@/components/preview-gallery';
import { ActionLink, CoverImage, ErrorNote, Intro } from '@/components/storefront';
import { findIssue, freeWorkbook, issueSummary, printedSeriesTitle } from '@/lib/catalog';
import { errorMessage } from '@/lib/commerce/errors';
import { productPath } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { Purchase, purchaseFallback } from '@/components/purchase';
import { issuePreviews, issueUsage } from '@/lib/previews';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const issue = findIssue(slug);
  if (issue) return { title: issue.title, description: `${issue.shortTitle} · ${issue.theme} · A4 PDF ${issue.pages}쪽, ${issue.days}일 과정. ${issueSummary}`,
    alternates: { canonical: `/books/${slug}` } };
  return {};
}

/**
 * Facts come from the real catalog; sale readiness and the price only from
 * Supabase (public.catalog_sale), and the purchase notice only from an
 * owner-activated version. Without them no order form is rendered, and the
 * server action and public.place_order refuse the order anyway.
 */
export default async function IssuePage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  const issue = findIssue(slug);
  const { error } = await searchParams;
  if (!issue) {
    // Not a built-in issue. A product registered in Studio lives at /products/<slug>; send old-style links
    // there only if it is published (drafts stay invisible: 404, never a redirect that reveals them).
    const product = (await saleState()).items.get(slug);
    if (!product) notFound();
    permanentRedirect(productPath(slug));
  }
  const previews = issuePreviews(issue);

  // Korean wrapping (DEC-081): the storefront content is in .koProse; the order form (Purchase) is left as it is.
  return <><div className={s.koProse}><Intro label={`월간 교재 · ${issue.shortTitle}`} title={issue.title}><span lang={issue.themeLang}>{issue.theme}</span></Intro></div>
    <div className={s.split}><div className={s.visual}><CoverImage src={issue.cover} alt={issue.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <ErrorNote error={errorMessage(error)} />
        <div className={s.koProse}><div className={s.card}><h2>교재 구성</h2>
          <p>{issueSummary}</p>
          <div className={s.facts}>
            <p>A4 PDF · {issue.pages}쪽 (연습 {issue.practicePages}쪽)</p>
            <p>{issue.days}일 과정 · 하루 3쪽</p>
            <p>단어 {issue.words}개 · 일상 표현 {issue.expressions}개 · 응용 문장 {issue.sentences}개{issue.grammar ? ' · 오늘의 문법' : ''}</p>
            <p className={s.meta}>표지 제목 <span lang="ja">{printedSeriesTitle} {issue.month}月号</span></p>
          </div>
        </div></div>
        {/* Sale state streams in; the 404 above is decided before this boundary. Same-shape placeholder. */}
        <Suspense fallback={purchaseFallback}><Purchase slug={slug} title={issue.title} /></Suspense>
      </div>
    </div>
    <div className={s.koProse}>
    <section className={s.section} aria-labelledby="issue-preview"><div className={s.sectionHead}><h2 id="issue-preview">{issue.shortTitle} 미리 보기</h2></div>
      <p className={s.lede}><Ko text={`실제 교재의 학습 안내와 1일차 3쪽입니다. 날마다 이 3쪽 구성으로 ${issue.days}일을 이어 갑니다. 페이지를 누르면 크게 볼 수 있습니다.`} /></p>
      <PreviewGallery items={previews} label={`${issue.shortTitle} 미리 보기`} koText />
    </section>
    <section className={s.section} aria-labelledby="issue-usage"><div className={s.sectionHead}><h2 id="issue-usage">이렇게 사용하세요</h2></div>
      <ol className={s.usage}>{issueUsage.map((line) => <li key={line}><Ko text={line} /></li>)}</ol>
    </section>
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 무료 워크북으로</h2><ActionLink href="/free-workbook" light>무료 워크북 보기</ActionLink></div>
      <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} · ${freeWorkbook.pages}쪽`} /></p>
    </section>
    </div>
  </>;
}
