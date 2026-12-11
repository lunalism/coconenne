import Link from 'next/link';
import { books, type Book, won } from '@/lib/catalog';
import { demoArchivedSlugs } from '@/lib/demo/visibility';
import f from './concept-f.module.css';

export const dynamic = 'force-dynamic';

const editions = {
  spring: { style: f.spring, glyph: '春', title: '春を、書く。' },
  autumn: { style: f.autumn, glyph: '秋', title: '余韻を、書く。' },
  summer: { style: f.summer, glyph: '夏', title: '夏を、書く。' },
};

const stories = [
  { glyph: 'き', label: '글자의 모양', title: '인쇄체와 손글씨의 ‘き’는 왜 다를까요?' },
  { glyph: '秋', label: '계절의 일본어', title: '가을을 담은 일본어 한 문장' },
  { glyph: '紙', label: '연습의 시간', title: '종이와 태블릿, 어떻게 시작할까요?' },
];

function EditionCover({ book }: { book: Book }) {
  const edition = editions[book.slug];
  return <div className={`${f.cover} ${edition.style}`} aria-hidden="true">
    <span className={f.coverBrand}>coconenne / BIMŌJI</span>
    <span className={f.coverSeason}>{edition.glyph} <small>· {book.season}</small></span>
    <span className={f.coverTitle} lang="ja">{edition.title}</span>
    <span className={f.coverSub}>일본어 손글씨 연습</span>
    <div className={f.landscape} />
    <span className={f.coverFoot}>SEASONAL WRITING JOURNAL</span>
  </div>;
}

export default async function Home() {
  const archived = await demoArchivedSlugs();
  const catalog = [books[0], books[2], books[1]].filter((book) => !archived.has(book.slug));
  const featured = catalog.find((book) => book.slug === 'autumn') ?? catalog[0];

  return <div className={f.home} data-concept="f">
    <section className={f.balance} id="about">
      <h1>쓰는 즐거움.<br />한 장에서, 한 권으로.</h1>
      <p>계절의 일본어를 따라 쓰는 시간.<br />먼저 써보거나, 마음에 드는 교재부터 펼쳐보세요.</p>
    </section>
    <section className={f.dual}>
      <article className={`${f.panel} ${f.sample}`}>
        <span className={f.eyebrow}>처음이라면</span>
        <h2>한 장 먼저 써보기</h2>
        <p>무료 체험으로 연습 방식을 확인하세요.</p>
        <div className={f.panelArt} aria-hidden="true">
          <div className={f.trialSheet}>
            <span className={f.small}>나의 첫 연습 페이지</span>
            <div className={f.writingGrid} lang="ja">あ　い　う<br /><span>あ　い　う</span></div>
          </div>
        </div>
        <Link className={f.button} href="/samples">무료 체험본 살펴보기</Link>
      </article>
      <article className={`${f.panel} ${f.workbook}`}>
        <span className={f.eyebrow}>계절을 담은 교재</span>
        <h2>좋아하는 한 권 만나기</h2>
        <p>{featured ? `${featured.season} 교재의 표지와 내지를 살펴보세요.` : '공개 예정인 교재를 준비하고 있습니다.'}</p>
        <div className={f.panelArt}>{featured && <EditionCover book={featured} />}</div>
        <Link className={`${f.button} ${f.light}`} href={featured ? `/books/${featured.slug}` : '/books'}>
          {featured ? `${featured.season} 교재 내지 미리보기` : '교재 안내'}
        </Link>
      </article>
    </section>
    <div className={f.flow}>
      <span><b>종이에</b> 인쇄해서 연습</span><span><b>태블릿에</b> 펼쳐서 연습</span><span><b>내 서재에</b> 구매한 교재 보관</span>
    </div>
    <section className={f.wrap} id="books">
      <div className={f.sectionHead}><h2>어떤 계절을 써볼까요?</h2><Link className={f.textLink} href="/books">교재 안내</Link></div>
      {catalog.length ? <div className={f.products}>{catalog.map((book) => <article className={f.product} key={book.slug}>
        <Link href={`/books/${book.slug}`}>
          <div className={f.productArt}><EditionCover book={book} /></div>
          <h3>{book.title}</h3>
        </Link>
        <p>{book.description}</p>
        <div className={f.buyRow}>
          <span className={f.small}>PDF · 예시 {won(book.price)}</span>
          <Link className={f.button} href={`/books/${book.slug}`} aria-label={`${book.title} 내지 미리보기`}>내지 미리보기</Link>
        </div>
      </article>)}</div> : <p>현재 공개된 데모 교재가 없습니다.</p>}
    </section>
    <section className={f.libraryCall}>
      <div><h2>구매한 교재는 내 서재에.</h2><p>교재를 다시 받고 전체 파일 수신 횟수와 이력을 확인하세요.</p></div>
      <Link className={`${f.button} ${f.light}`} href="/library">내 서재 화면 보기</Link>
    </section>
    <section className={f.wrap} id="journal">
      <div className={f.sectionHead}><h2>글씨 옆의 작은 이야기</h2><span className={f.small}>콘텐츠 구성 예시</span></div>
      <div className={f.journal}>{stories.map((story) => <article key={story.glyph} className={f.story}>
        <div className={f.glyph} lang="ja" aria-hidden="true">{story.glyph}</div>
        <span className={f.small}>{story.label}</span><h3>{story.title}</h3>
      </article>)}</div>
    </section>
    <section className={f.fontStrip}>
      <div>
        <span className={f.eyebrow}>IN THE MAKING · 개발 중</span><h2>FUMIUNE</h2>
        <p>한국어·영어·일본어를 하나의 서체로.<br />글자를 만드는 이야기도 천천히 전하겠습니다.</p>
        <Link className={`${f.button} ${f.light}`} href="/fonts/fumiune">개발 이야기</Link>
      </div>
      <div className={f.specimen}>
        글자에 머무는 시간.<br /><span lang="ja">言葉に、余韻を。</span><br />
        <small>시스템 글꼴로 표시한 배치 예시입니다.</small>
      </div>
    </section>
  </div>;
}
