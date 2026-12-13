import Link from 'next/link';
import { IssueGrid, Intro, ProductGrid } from '@/components/storefront';
import { coverUrl, extraProducts } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import { freeWorkbook, issues, seriesTitle } from '@/lib/catalog';
import { Ko } from '@/components/ko-text';
import s from '@/app/site.module.css';

export const metadata = {
  alternates: { canonical: '/books' },
  title: `${seriesTitle} · 월간 교재`,
  description: `${seriesTitle} 1월호부터 12월호까지. 하루 3쪽씩 단어, 일상 표현, 응용 문장을 따라 쓰는 일본어 손글씨 월간 교재입니다.`,
};

/** Handwriting workbooks only: the 12 built-in issues, then other published handwriting products (database only, no code change). */
export default async function Books() {
  const sale = await saleState();
  const extras = extraProducts(sale.items, 'handwriting');
  const base = supabaseConfig()?.url;
  return <div className={s.koProse}><Intro label="월간 교재 12권" title={seriesTitle}>
      <Ko text="1월호부터 12월호까지, 하루 3쪽씩 따라 쓰는 일본어 손글씨 월간 교재입니다. 판매 준비가 끝난 교재부터 계좌이체로 주문할 수 있습니다." />
    </Intro>
    <IssueGrid items={issues} />
    {extras.length > 0 && <section className={s.section} aria-labelledby="more-products"><div className={s.sectionHead}><h2 id="more-products">다른 교재</h2></div>
      <ProductGrid items={extras} covers={new Map(extras.map((item) => [item.slug, coverUrl(item.coverPath, base)]))} />
    </section>}
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 써 보고 싶다면</h2></div>
      <p><span className={s.keep}><Link href="/free-workbook">{freeWorkbook.title}</Link> ·</span> <Ko text={`${freeWorkbook.label} (${freeWorkbook.pages}쪽)`} /></p>
    </section>
  </div>;
}
