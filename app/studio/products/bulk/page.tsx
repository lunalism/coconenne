import { BulkProducts } from '@/components/studio-bulk-products';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 여러 상품 등록' };
const path = `${studioPath('products')}/bulk`;

/** Bulk draft registration. Same gate as every studio page; every row re-checks in SQL. */
export default async function BulkProductsPage() {
  const { access, supabase } = await requireAdmin(path);
  const categories = await studioCategories(supabase);
  return <StudioShell title="여러 상품 등록" path={path} access={access}
    description="여러 상품을 ‘준비 중’으로 한 번에 등록합니다. 주소는 저장할 때 분류별 번호로 정해지고, 공개와 주문은 상품마다 따로 준비 상태를 확인한 뒤에만 가능합니다.">
    {categories.ok ? <BulkProducts categories={categories.rows} /> : <p className={s.note} role="alert">분류 목록을 불러오지 못했습니다 ({categories.code}).</p>}
  </StudioShell>;
}
