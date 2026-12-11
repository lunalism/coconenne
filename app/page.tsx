import Link from 'next/link';
import { CoverImage, priceLabel } from '@/components/storefront';
import { freeWorkbook, issuesFromThisMonth } from '@/lib/catalog';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';
import f from './concept-f.module.css';

export const dynamic = 'force-dynamic';

const stories = [
  { glyph: 'き', label: '글자의 모양', title: '인쇄체와 손글씨의 ‘き’는 왜 다를까요?' },
  { glyph: '秋', label: '계절의 일본어', title: '가을을 담은 일본어 한 문장' },
  { glyph: '紙', label: '연습의 시간', title: '종이와 태블릿, 어떻게 시작할까요?' },
];

export default async function Home() {
  // The current month's issue and the next two (Asia/Seoul).
  const catalog = issuesFromThisMonth();
  const featured = catalog[0];
  const { prices } = await saleState();
  const freeReady = freeWorkbookUrl() !== null;

  return <div className={f.home} data-concept="f">
    <section className={f.balance} id="about">
      <h1>쓰는 즐거움.<br />한 장에서, 한 권으로.</h1>
      <p>계절의 일본어를 따라 쓰는 시간.<br />먼저 써보거나, 마음에 드는 교재부터 펼쳐보세요.</p>
    </section>
    <section className={f.dual}>
      <article className={`${f.panel} ${f.sample}`}>
        <span className={f.eyebrow}>처음이라면</span>
        <h2>무료로 먼저 써보기</h2>
        <p>{freeWorkbook.title} · {freeWorkbook.pages}쪽 · {freeReady ? '로그인 없이 무료로 받을 수 있습니다.' : '무료 배포 준비 중입니다.'}</p>
        <div className={f.panelArt}><CoverImage className={f.panelCover} src={freeWorkbook.cover} alt={freeWorkbook.coverAlt} sizes="200px" priority /></div>
        <Link className={f.button} href="/free-workbook">무료 워크북 살펴보기</Link>
      </article>
      <article className={`${f.panel} ${f.workbook}`}>
        <span className={f.eyebrow}>계절을 담은 교재</span>
        <h2>좋아하는 한 권 만나기</h2>
        <p>{featured.title}의 표지와 구성을 살펴보세요.</p>
        <div className={f.panelArt}><CoverImage className={f.panelCover} src={featured.cover} alt={featured.coverAlt} sizes="200px" priority /></div>
        <Link className={`${f.button} ${f.light}`} href={`/books/${featured.slug}`}>{featured.shortTitle} 살펴보기</Link>
      </article>
    </section>
    <div className={f.flow}>
      <span><b>종이에</b> 인쇄해서 연습</span><span><b>태블릿에</b> 펼쳐서 연습</span><span><b>내 서재에</b> 구매한 교재 보관</span>
    </div>
    <section className={f.wrap} id="books">
      <div className={f.sectionHead}><h2>어떤 달을 써볼까요?</h2><Link className={f.textLink} href="/books">12권 모두 보기</Link></div>
      <div className={f.products}>{catalog.map((issue) => <article className={f.product} key={issue.slug}>
        <Link href={`/books/${issue.slug}`}>
          <div className={f.productArt}><CoverImage className={f.productCover} src={issue.cover} alt="" sizes="200px" /></div>
          <h3>{issue.shortTitle}</h3>
        </Link>
        <p lang={issue.themeLang}>{issue.theme}</p>
        <div className={f.buyRow}>
          <span className={f.small}>PDF · {issue.pages}쪽 · {priceLabel(prices.get(issue.slug))}</span>
          <Link className={f.button} href={`/books/${issue.slug}`} aria-label={`${issue.shortTitle} 자세히 보기`}>자세히 보기</Link>
        </div>
      </article>)}</div>
    </section>
    <section className={f.libraryCall}>
      <div><h2>구매한 교재는 내 서재에.</h2><p>교재를 다시 받고 전체 파일 수신 횟수와 이력을 확인하세요.</p></div>
      <Link className={`${f.button} ${f.light}`} href="/library">내 서재 화면 보기</Link>
    </section>
    <section className={f.wrap} id="journal">
      <div className={f.sectionHead}><h2>글씨 옆의 작은 이야기</h2><span className={f.small}>콘텐츠 구성 예시</span></div>
      <div className={f.journal}>{stories.map((story) => <article key={story.glyph} className={f.story}>
        <div className={f.glyph} lang="ja" aria-hidden="true" data-specimen>{story.glyph}</div>
        <span className={f.small}>{story.label}</span><h3>{story.title}</h3>
      </article>)}</div>
    </section>
    <section className={f.fontStrip}>
      <div>
        <span className={f.eyebrow}>IN THE MAKING · 개발 중</span><h2>FUMIUNE</h2>
        <p>한국어·영어·일본어를 하나의 서체로.<br />글자를 만드는 이야기도 천천히 전하겠습니다.</p>
        <Link className={`${f.button} ${f.light}`} href="/fonts/fumiune">개발 이야기</Link>
      </div>
      <div className={f.specimen} data-specimen>
        글자에 머무는 시간.<br /><span lang="ja">言葉に、余韻を。</span><br />
        <small>시스템 글꼴로 표시한 배치 예시입니다.</small>
      </div>
    </section>
  </div>;
}
