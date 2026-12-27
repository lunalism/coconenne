import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Intro } from '@/components/storefront';
import { requireCustomer } from '@/lib/auth/session';
import { seoul } from '@/lib/catalog';
import { attemptStateLabel, isUuid } from '@/lib/commerce/labels';
import type { AttemptRow } from '@/lib/commerce/types';
import s from '@/app/site.module.css';
import { switchedOn } from '@/lib/site/switches';

export default async function History({ params }: { params: Promise<{ id: string }> }) {
  if (!switchedOn('library')) notFound();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireCustomer(`/library/${id}/history`);
  const { data: order, error } = await supabase.from('orders')
    .select('id, download_attempts(id, order_id, state, created_at, expires_at, received_at)')
    .eq('id', id).maybeSingle<{ id: string; download_attempts: AttemptRow[] }>();
  if (error) throw new Error(`History query failed: ${error.message}`);
  if (!order) notFound();
  const attempts = [...order.download_attempts].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return <><Intro label="내 서재" title="다운로드 내역">
    전체 파일 수신 확인 {attempts.filter((item) => item.state === 'receipt_verified').length}회 · 표시 시각 한국 표준시
  </Intro>
    <div className={s.stack}>
      {attempts.length ? <div className={s.scroll}><table className={s.table}>
        <thead><tr><th scope="col">시도 시각</th><th scope="col">상태</th><th scope="col">수신 확인 시각</th></tr></thead>
        <tbody>{attempts.map((item) => <tr key={item.id}><td>{seoul(item.created_at)}</td><td>{attemptStateLabel(item)}</td>
          <td>{item.received_at ? seoul(item.received_at) : '—'}</td></tr>)}</tbody>
      </table></div> : <p>다운로드 시도 내역이 없습니다.</p>}
      <Link href={`/orders/${id}`}>주문으로 돌아가기</Link>
    </div>
  </>;
}
