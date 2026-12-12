import Link from 'next/link';
import { BulkProducts } from '@/components/studio-bulk-products';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 여러 상품 등록' };
const path = `${studioPath('products')}/bulk`;
type Batch = { id: string; label: string; state: string; created_at: string };

/** Bulk draft registration in three stages (DEC-070). Same gate as every studio page; every row re-checks in SQL. */
export default async function BulkProductsPage({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  const { access, supabase } = await requireAdmin(path);
  const { batch } = await searchParams;
  const [categories, recent] = await Promise.all([
    studioCategories(supabase),
    supabase.from('import_batches').select('id, label, state, created_at').order('created_at', { ascending: false }).limit(10),
  ]);
  const batches = recent.error ? [] : (recent.data ?? []) as Batch[];
  const reloaded = typeof batch === 'string' && isUuid(batch) && batch === batch.toLowerCase() ? batch : null;
  const when = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' });
  return <StudioShell title="여러 상품 등록" path={path} access={access}
    description="여러 상품을 ‘준비 중’ 초안으로 한 번에 등록합니다. 가격·시리즈·공개는 등록 뒤 묶음 화면에서 따로 합니다.">
    {batches.length > 0 && <details className={s.fileDetails}>
      <summary>최근 등록 묶음 {batches.length}개</summary>
      <ul className={s.checklist} aria-label="최근 등록 묶음">{batches.map((item) => <li key={item.id}>
        <Link href={`${path}/${item.id}`}>{item.label}</Link> · {when(item.created_at)} · {item.state === 'finished' ? '끝남' : item.state === 'stopped' ? '멈춤' : '진행 기록 있음'}</li>)}</ul>
      <p className={s.meta}>같은 묶음을 다시 시도하면 이미 만든 상품을 다시 만들지 않습니다. 새로 CSV를 불러와 등록하면 새 묶음이며, 이미 등록한 상품과 제목이나 파일 이름이 같아도 자동으로 합치거나 고치지 않습니다.</p>
    </details>}
    {categories.ok ? <BulkProducts categories={categories.rows} reopened={reloaded} /> : <p className={s.note} role="alert">분류 목록을 불러오지 못했습니다 ({categories.code}).</p>}
  </StudioShell>;
}
