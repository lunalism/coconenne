import Link from 'next/link';
import { IssueGrid, Intro } from '@/components/storefront';
import { freeWorkbook, issues, seriesTitle } from '@/lib/catalog';
import { saleState } from '@/lib/commerce/sale';
import s from '@/app/site.module.css';

export const metadata = {
  title: `${seriesTitle} · 월간 교재`,
  description: `${seriesTitle} 1월호부터 12월호까지. 하루 3쪽씩 단어, 일상 표현, 응용 문장을 따라 쓰는 일본어 손글씨 월간 교재입니다.`,
};

export default async function Books() {
  const { prices } = await saleState();
  return <><Intro label="월간 교재 12권" title={seriesTitle}>
      1월호부터 12월호까지, 하루 3쪽씩 따라 쓰는 일본어 손글씨 월간 교재입니다. 가격이 정해지면 판매를 시작합니다.
    </Intro>
    <IssueGrid items={issues} prices={prices} />
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 써 보고 싶다면</h2></div>
      <p><Link href="/free-workbook">{freeWorkbook.title}</Link> · {freeWorkbook.label} ({freeWorkbook.pages}쪽)</p>
    </section>
  </>;
}
