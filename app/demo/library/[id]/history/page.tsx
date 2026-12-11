import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Intro } from '@/components/storefront';
import { seoul } from '@/lib/catalog';
import { requireProfile } from '@/lib/demo/session';
import { attemptLabel, DemoError, store } from '@/lib/demo/store';
import s from '@/app/site.module.css';

export default async function History({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await params;
  const attempts = (() => {
    try { return store().history(id, profile); }
    catch (error) { if (error instanceof DemoError) notFound(); throw error; }
  })();
  return <><Intro label="내 서재" title="다운로드 내역">
    전체 파일 수신 확인 {attempts.filter((item) => item.state === 'receipt_verified').length}회 · 표시 시각 한국 표준시
  </Intro>
    <div className={s.stack}>
      {attempts.length ? <div className={s.scroll}><table className={s.table}>
        <thead><tr><th>시도 시각</th><th>상태</th><th>수신 확인 시각</th></tr></thead>
        <tbody>{attempts.map((item) => <tr key={item.id}><td>{seoul(item.created)}</td><td>{attemptLabel(item)}</td>
          <td>{item.received ? seoul(item.received) : '—'}</td></tr>)}</tbody>
      </table></div> : <p>다운로드 시도 내역이 없습니다.</p>}
      <Link href={`/demo/orders/${id}`}>주문으로 돌아가기</Link>
    </div>
  </>;
}
