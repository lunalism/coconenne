import Link from 'next/link';
import { ProductRegistration } from '@/components/studio-bulk-products';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 상품 등록' };
const path = `${studioPath('products')}/new`;

/** Single product registration: category, fields, cover and PDF; the URL is allocated on the first save. */
export default async function NewProduct() {
  const { access, supabase } = await requireAdmin(path);
  const categories = await studioCategories(supabase);
  return <StudioShell title="상품 등록" path={path} access={access}
    description={<>새 상품은 ‘준비 중’으로 만들어지고 고객에게 보이지 않습니다. 여러 개를 한 번에 등록하려면 <Link href={`${studioPath('products')}/bulk`}>여러 상품 등록</Link>을 쓰세요.</>}>
    {categories.ok ? <ProductRegistration mode="single" categories={categories.rows} />
      : <p className={s.note} role="alert">분류 목록을 불러오지 못했습니다 ({categories.code}).</p>}
  </StudioShell>;
}
