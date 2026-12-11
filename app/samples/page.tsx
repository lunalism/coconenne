import { Button } from '@mantine/core';
import { connection } from 'next/server';
import { CoverImage, Intro } from '@/components/storefront';
import { freeWorkbook, megabytes } from '@/lib/catalog';
import { freeWorkbookUrl } from '@/lib/commerce/sale';
import s from '@/app/site.module.css';

export const metadata = { title: '무료 손글씨 교정 워크북' };

/**
 * The free workbook downloads straight from storage (never through a Vercel
 * Function). Until COCONENNE_FREE_WORKBOOK_URL points at the uploaded
 * distribution copy, the page says delivery is being prepared.
 */
export default async function FreeWorkbook() {
  await connection(); // read the delivery setting per request
  const url = freeWorkbookUrl();
  return <><Intro label="무료 워크북" title={freeWorkbook.title}>
      {freeWorkbook.label}. {url ? '로그인 없이 무료로 받을 수 있습니다.' : '로그인 없이 무료로 받을 수 있도록 배포를 준비하고 있습니다.'}
    </Intro>
    <div className={s.split}><div className={s.visual}><CoverImage src={freeWorkbook.cover} alt={freeWorkbook.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <section className={s.card}><h2>워크북 구성</h2>
          <div className={s.facts}>
            <p>A4 PDF · {freeWorkbook.pages}쪽 · {megabytes(freeWorkbook.file.bytes)}</p>
            <p>{freeWorkbook.plan} · 견본 → 따라쓰기 → 혼자 쓰기</p>
          </div>
          <ul className={s.topics}>{freeWorkbook.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        </section>
        {url ? <section className={s.card}><h2>무료로 받기</h2>
          <p className={s.meta}>로그인 없이 받을 수 있습니다. 파일은 저장소에서 바로 내려받습니다.</p>
          <div className={s.inline} style={{ marginTop: 16 }}><Button component="a" href={url} rel="noopener">무료 워크북 PDF 받기 ({megabytes(freeWorkbook.file.bytes)})</Button></div>
        </section> : <section className={s.note} aria-labelledby="free-status"><h3 id="free-status">배포 준비 중</h3>
          <p>파일을 제공할 저장소를 준비하고 있습니다. 준비가 끝나면 이 페이지에서 바로 받을 수 있습니다.</p></section>}
      </div>
    </div>
  </>;
}
