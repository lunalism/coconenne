import Image from 'next/image';
import Link from 'next/link';
import { DiaryGuide } from '@/components/diary-guide';
import { Ko } from '@/components/ko-text';
import { IssuePrice } from '@/components/issue-price';
import { ProductCover } from '@/components/product-cover';
import { DiaryCardCover } from '@/components/diary-card-cover';
import { CoverImage, cardLabel } from '@/components/storefront';
import { HomeDual, HomeFlow, HomeFontStrip, HomeFrame, HomeHero, HomeJournal, HomeLibraryCall, HomePanel, SectionHead } from '@/components/home/sections';
import { freeWorkbook, issuesFromThisMonth, won } from '@/lib/catalog';
import { diaryCovers, diaryFormat, diarySummary, seriesNote } from '@/lib/commerce/diary';
import { catalogCards } from '@/lib/commerce/diary-series';
import { coverUrl, extraProducts, productPath } from '@/lib/commerce/readiness';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';
import { stories } from '@/lib/i18n/home';
import { fill, messages } from '@/lib/i18n/messages';
import { supabaseConfig } from '@/lib/supabase/config';
import f from '@/app/concept-f.module.css';

/**
 * The Korean storefront homepage: the approved concept F page, unchanged in content and markup (i18n Phase 1
 * only moved its copy into lib/i18n/messages/ko.ts and its blocks into components/home/sections.tsx).
 * Japanese handwriting workbooks explained in Korean (edition bimoji-ko), the free workbook and the diaries.
 */
export async function KoreanHome() {
  const t = messages.ko.home;
  // The current month's issue and the next two (Asia/Seoul).
  const catalog = issuesFromThisMonth();
  const featured = catalog[0];
  const freeReady = freeWorkbookUrl() !== null;
  // Published diaries from the catalog (DEC-067); nothing is shown as purchasable unless the database says so.
  const sale = await saleState();
  // One card per edition of a known series (DEC-073), the same rule as /diaries.
  const diaries = sale.known ? catalogCards(extraProducts(sale.items, 'diary'), won, (item) => diarySummary(item.diary)).slice(0, 3) : [];
  const base = supabaseConfig()?.url;

  // Korean wrapping (DEC-081): word-boundary breaks via .koProse (display: contents, so the layout is unchanged).
  return <HomeFrame korean>
    <HomeHero title={t.heroTitle} lead={t.heroLead} />
    <HomeDual>
      <HomePanel tone="sample" eyebrow="처음이라면" title="무료로 먼저 써보기"
        text={<>{freeWorkbook.title} · {freeWorkbook.pages}쪽 · {freeReady ? '로그인 없이 무료로 받을 수 있습니다.' : '무료 배포 준비 중입니다.'}</>}
        art={<CoverImage className={f.panelCover} src={freeWorkbook.cover} alt={freeWorkbook.coverAlt} sizes="200px" priority />}
        action={<Link className={f.button} href="/free-workbook">무료 워크북 살펴보기</Link>} />
      <HomePanel tone="workbook" eyebrow="계절을 담은 교재" title="좋아하는 한 권 만나기"
        text={<>{featured.title}의 표지와 구성을 살펴보세요.</>}
        art={<CoverImage className={f.panelCover} src={featured.cover} alt={featured.coverAlt} sizes="200px" priority />}
        action={<Link className={`${f.button} ${f.light}`} href={`/books/${featured.slug}`}>{featured.shortTitle} 살펴보기</Link>} />
    </HomeDual>
    <HomeFlow items={t.flow} />
    <section className={f.wrap} id="books" data-cta-clear>
      <SectionHead eyebrow="손글씨 교재" title="어떤 달을 써볼까요?" aside={<Link className={f.textLink} href="/books">12권 모두 보기</Link>} />
      <div className={f.products}>{catalog.map((issue) => <article className={f.product} key={issue.slug}>
        <Link href={`/books/${issue.slug}`}>
          <div className={f.productArt}><CoverImage className={f.productCover} src={issue.cover} alt="" sizes="200px" /></div>
          <h3>{issue.shortTitle}</h3>
        </Link>
        <p lang={issue.themeLang}>{issue.theme}</p>
        <div className={f.buyRow}>
          <span className={f.small}>PDF · {issue.pages}쪽 · <IssuePrice slug={issue.slug} /></span>
          <Link className={f.button} href={`/books/${issue.slug}`} aria-label={`${issue.shortTitle} 자세히 보기`}>자세히 보기</Link>
        </div>
      </article>)}</div>
    </section>
    <section className={`${f.wrap} ${f.diarySection}`} id="diaries" aria-labelledby="home-diaries" data-cta-clear>
      <SectionHead eyebrow={t.diaries.eyebrow} title={t.diaries.title} titleId="home-diaries"
        aside={<Link className={f.textLink} href="/diaries">{t.diaries.link}</Link>} />
      <div className={f.diaryIntro}>
        <div className={f.diaryCovers} role="group" aria-label={t.diaries.coversLabel}>{diaryCovers.map((cover) =>
          <Image key={cover.src} className={f.diaryCover} src={cover.src} alt={cover.alt} width={900} height={1200} sizes="(max-width: 650px) 30vw, 160px" />)}</div>
        <div>
          <p className={f.diaryLead}>{t.diaries.lead}</p>
          <DiaryGuide className={f.diaryGuide} durationHref={(months) => `/diaries?duration=${months}`} />
          <p className={f.small}><Ko text={seriesNote} /></p>
        </div>
      </div>
      {diaries.length > 0 ? <div className={f.products}>{diaries.map((card) => <article className={f.product} key={card.key}>
          <Link href={productPath(card.slug)}>
            <div className={f.productArt}>{card.series
              ? <DiaryCardCover src={coverUrl(card.coverPath, base)} preview={card.preview ? coverUrl(card.preview.coverPath, base) : null} />
              : <ProductCover src={coverUrl(card.coverPath, base)} alt="" />}</div>
            <h3><Ko text={card.title} /></h3>
          </Link>
          {card.summary && <p><Ko text={card.summary} /></p>}
          <div className={f.buyRow}>
            <span className={f.small}><Ko text={`${diaryFormat} · ${card.price}`} /></span>
            <Link className={f.button} href={productPath(card.slug)} aria-label={card.series ? cardLabel(card) : fill(t.diaries.detailsOf, { title: card.title })}>{card.series ? t.diaries.chooseColour : t.diaries.details}</Link>
          </div>
        </article>)}</div>
        : !sale.known ? <p className={f.preparing} role="status">{t.diaries.unknownBefore}<Link href="/diaries">{t.diaries.unknownLink}</Link>{t.diaries.unknownAfter}</p>
        : <p className={f.preparing} role="status">{t.diaries.preparingBefore}<Link href="/diaries">{t.diaries.preparingLink}</Link>{t.diaries.preparingAfter}</p>}
    </section>
    <HomeLibraryCall title={t.library.title} text={t.library.text}
      action={<Link className={`${f.button} ${f.light}`} href="/library">{t.library.button}</Link>} />
    <HomeJournal title={t.journal.title} note={t.journal.note} stories={stories.ko} />
    <HomeFontStrip eyebrow={t.font.eyebrow} text={t.font.text}
      action={<Link className={`${f.button} ${f.light}`} href="/fonts/fumiune" data-cta-clear-bottom>{t.font.button}</Link>}
      specimen={<>글자에 머무는 시간.<br /><span lang="ja">言葉に、余韻を。</span><br />
        <small>{t.font.specimenNote}</small></>} />
  </HomeFrame>;
}
