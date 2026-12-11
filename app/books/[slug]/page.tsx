import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { placeOrder } from '@/app/orders/actions';
import { PendingButton } from '@/components/pending-button';
import { PreviewGallery } from '@/components/preview-gallery';
import { ActionLink, CoverImage, ErrorNote, Intro } from '@/components/storefront';
import { findIssue, freeWorkbook, issueSummary, printedSeriesTitle, won } from '@/lib/catalog';
import { activeConsent } from '@/lib/commerce/consent';
import { errorMessage } from '@/lib/commerce/errors';
import { saleState } from '@/lib/commerce/sale';
import { issuePreviews, issueUsage } from '@/lib/previews';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import s from '@/app/site.module.css';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const issue = findIssue((await params).slug);
  return issue ? { title: issue.title, description: `${issue.shortTitle} · ${issue.theme} · A4 PDF ${issue.pages}쪽, ${issue.days}일 과정. ${issueSummary}` } : {};
}


/** Price and purchase notice from Supabase; without both, no order form (the server action and SQL refuse anyway). */
async function Purchase({ slug }: { slug: string }) {
  const sale = await saleState();
  const price = sale.prices.get(slug);
  const supabase = price === undefined ? null : await createSupabaseServerClient();
  const consent = supabase ? await activeConsent(supabase, 'purchase') : null;
  return <>
    {price !== undefined && consent ? <>
          <p>판매 가격 {won(price)} · Google 계정 로그인 후 주문할 수 있습니다.</p>
          <form action={placeOrder.bind(null, slug)} className={s.stack}>
            <section className={s.note} aria-labelledby="purchase-consent"><h3 id="purchase-consent">{consent.title}</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{consent.body}</p><p className={s.meta}>안내 버전 {consent.id}</p></section>
            <input type="hidden" name="consentDocument" value={consent.id} />
            <label><input type="checkbox" name="agree" required /> 위 안내(버전 {consent.id})를 확인하고 주문합니다.</label>
            <div><PendingButton pendingLabel="주문 처리 중…">주문하기</PendingButton></div>
          </form>
        </> : <section className={s.note} aria-labelledby="sale-status"><h3 id="sale-status">판매 준비 중</h3>
          <p>{!sale.known ? '지금은 판매 정보를 확인할 수 없어 주문을 받지 않습니다.'
            : price === undefined ? '가격이 정해지지 않아 아직 주문을 받지 않습니다.'
            : '구매 안내가 확정되지 않아 아직 주문을 받지 않습니다.'}</p></section>}
  </>;
}

/**
 * Facts come from the real catalog; the sale price only from a published
 * Supabase product row, and the purchase notice only from an owner-activated
 * version. Without both, no order form is rendered, and the server action and
 * public.place_order refuse the order anyway.
 */
export default async function IssuePage({ params, searchParams }: Params & { searchParams: Promise<{ error?: string }> }) {
  const { slug } = await params;
  const issue = findIssue(slug);
  if (!issue) notFound();
  const { error } = await searchParams;
  const previews = issuePreviews(issue);

  return <><Intro label={`월간 교재 · ${issue.shortTitle}`} title={issue.title}><span lang={issue.themeLang}>{issue.theme}</span></Intro>
    <div className={s.split}><div className={s.visual}><CoverImage src={issue.cover} alt={issue.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <ErrorNote error={errorMessage(error)} />
        <div className={s.card}><h2>교재 구성</h2>
          <p>{issueSummary}</p>
          <div className={s.facts}>
            <p>A4 PDF · {issue.pages}쪽 (연습 {issue.practicePages}쪽)</p>
            <p>{issue.days}일 과정 · 하루 3쪽</p>
            <p>단어 {issue.words}개 · 일상 표현 {issue.expressions}개 · 응용 문장 {issue.sentences}개{issue.grammar ? ' · 오늘의 문법' : ''}</p>
            <p className={s.meta}>표지 제목 <span lang="ja">{printedSeriesTitle} {issue.month}月号</span></p>
          </div>
        </div>
        {/* Sale state streams in; the 404 above is decided before this boundary. Same-shape placeholder. */}
        <Suspense fallback={<section className={s.note} aria-hidden="true" data-loading="sale"><h3>판매 정보 확인 중</h3><p>잠시만 기다려 주세요.</p></section>}>
          <Purchase slug={slug} />
        </Suspense>
      </div>
    </div>
    <section className={s.section} aria-labelledby="issue-preview"><div className={s.sectionHead}><h2 id="issue-preview">{issue.shortTitle} 미리 보기</h2></div>
      <p className={s.lede}>실제 교재의 학습 안내와 1일차 3쪽입니다. 날마다 이 3쪽 구성으로 {issue.days}일을 이어 갑니다. 페이지를 누르면 크게 볼 수 있습니다.</p>
      <PreviewGallery items={previews} label={`${issue.shortTitle} 미리 보기`} />
    </section>
    <section className={s.section} aria-labelledby="issue-usage"><div className={s.sectionHead}><h2 id="issue-usage">이렇게 사용하세요</h2></div>
      <ol className={s.usage}>{issueUsage.map((line) => <li key={line}>{line}</li>)}</ol>
    </section>
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 무료 워크북으로</h2><ActionLink href="/free-workbook" light>무료 워크북 보기</ActionLink></div>
      <p><Link href="/free-workbook">{freeWorkbook.title}</Link> · {freeWorkbook.label} · {freeWorkbook.pages}쪽</p>
    </section>
  </>;
}
