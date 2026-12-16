import { StudioSeries } from '@/components/studio-series';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import { studioPath } from '@/lib/admin/paths';
import type { StudioDiary } from '@/lib/admin/series';
import { requireAdmin } from '@/lib/auth/session';
import { DIARY_SERIES } from '@/lib/commerce/diary-series';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 다이어리 시리즈·가격' };
const path = `${studioPath('products')}/series`;

type Row = StudioDiary & { product_categories: { code: string } | { code: string }[] | null };

/** Diary series membership and duration prices (DEC-069). Same gate as every studio page; every change re-checks in SQL. */
export default async function SeriesPage() {
  const { access, supabase } = await requireAdmin(path);
  const [categories, { data, error }] = await Promise.all([
    studioCategories(supabase),
    supabase.from('products').select('slug, title, status, price_krw, series, duration_months, dated, year_from, year_to, colour, product_categories(code)'),
  ]);
  const diaryCodes = new Set(categories.ok ? categories.rows.filter((item) => item.kind === 'diary').map((item) => item.code) : []);
  const products = ((data ?? []) as Row[]).filter(({ product_categories: embedded }) =>
    diaryCodes.has((Array.isArray(embedded) ? embedded[0]?.code : embedded?.code) ?? ''))
    .map(({ product_categories: _embedded, ...product }) => product);
  return <StudioShell title="다이어리 시리즈·가격" path={path} access={access}
    description="다이어리 판들을 한 시리즈로 묶어 고객이 기간·날짜 형식·색상을 고르게 하고, 기간별 가격을 한 번에 적용합니다. 각 판은 그대로 따로 판매되는 상품입니다.">
    {!categories.ok || error ? <p className={s.note} role="alert">상품 목록을 불러오지 못했습니다. 아무것도 바꾸지 않았습니다.</p>
      : <StudioSeries series={DIARY_SERIES} products={products} />}
  </StudioShell>;
}
