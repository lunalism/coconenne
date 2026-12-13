import type { Metadata } from 'next';
import { connection } from 'next/server';
import { FreePdfLink } from '@/components/free-pdf-link';
import { Ko } from '@/components/ko-text';
import { PreviewGallery } from '@/components/preview-gallery';
import { CoverImage, Intro } from '@/components/storefront';
import { freeWorkbook, megabytes } from '@/lib/catalog';
import { freeWorkbookUrl } from '@/lib/commerce/sale';
import { freePreviews, freeUsage } from '@/lib/previews';
import s from '@/app/site.module.css';

export const metadata: Metadata = {
  title: freeWorkbook.title,
  description: `${freeWorkbook.label} · A4 PDF ${freeWorkbook.pages}쪽. 기본 획부터 히라가나·가타카나, 한자 단어, 문장과 손편지까지 ${freeWorkbook.plan}으로 연습합니다.`,
};

const size = megabytes(freeWorkbook.file.bytes);

function DownloadButton({ url, placement }: { url: string; placement: 'top' | 'bottom' }) {
  return <FreePdfLink url={url} placement={placement}>무료 워크북 PDF 받기 ({size})</FreePdfLink>;
}

/**
 * The free workbook downloads straight from storage (never through a Vercel
 * Function). Until COCONENNE_FREE_WORKBOOK_URL points at the uploaded
 * distribution copy, the page says delivery is being prepared.
 */
export default async function FreeWorkbook() {
  await connection(); // read the delivery setting per request
  const url = freeWorkbookUrl();
  return <div className={s.koProse}><Intro label="무료 워크북" title={freeWorkbook.title}>
      {freeWorkbook.label}. <Ko text={url ? '로그인 없이 무료로 받을 수 있습니다.' : '로그인 없이 무료로 받을 수 있도록 배포를 준비하고 있습니다.'} />
    </Intro>
    <div className={s.split}><div className={s.visual}><CoverImage src={freeWorkbook.cover} alt={freeWorkbook.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <section className={s.card}><h2>워크북 구성</h2>
          <div className={s.facts}>
            <p>A4 PDF · {freeWorkbook.pages}쪽 · {size}</p>
            <p>{freeWorkbook.plan} · 견본 → 따라쓰기 → 혼자 쓰기</p>
            <p className={s.meta}>표지 제목 <span lang="ja">{freeWorkbook.printedTitle}</span></p>
          </div>
          <ul className={s.topics}>{freeWorkbook.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        </section>
        {url ? <section className={s.card}><h2>무료로 받기</h2>
          <p className={s.meta}><Ko text="로그인 없이 바로 받을 수 있습니다." /></p>
          <div className={s.inline} style={{ marginTop: 16 }}><DownloadButton url={url} placement="top" /></div>
        </section> : <section className={s.note} aria-labelledby="free-status"><h3 id="free-status">배포 준비 중</h3>
          <p><Ko text="파일 배포를 준비하고 있습니다. 준비가 끝나면 이 페이지에서 바로 받을 수 있습니다." /></p></section>}
      </div>
    </div>
    <section className={s.section} aria-labelledby="free-preview"><div className={s.sectionHead}><h2 id="free-preview">워크북 미리 보기</h2></div>
      <p className={s.lede}><Ko text={`실제 워크북에서 고른 ${freePreviews.length}쪽입니다. 페이지를 누르면 크게 볼 수 있습니다.`} /></p>
      <PreviewGallery items={freePreviews} label="무료 워크북 미리 보기" koText />
    </section>
    <section className={s.section} aria-labelledby="free-usage"><div className={s.sectionHead}><h2 id="free-usage">이렇게 사용하세요</h2></div>
      <ol className={s.usage}>{freeUsage.map((line) => <li key={line}><Ko text={line} /></li>)}</ol>
    </section>
    <section className={s.ctaBand} aria-labelledby="free-cta"><div><h2 id="free-cta">오늘 한 장부터 시작해 보세요</h2>
      <p><Ko text={url ? `A4 PDF ${freeWorkbook.pages}쪽 · ${size} · 로그인 없이 무료` : '배포 준비 중입니다. 준비가 끝나면 여기에서 바로 받을 수 있습니다.'} /></p></div>
      {url && <DownloadButton url={url} placement="bottom" />}
    </section>
  </div>;
}
