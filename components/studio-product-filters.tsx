'use client';

// Studio → 상품 filters (DEC-072): common fields for every product; diary fields for a diary category; workbook fields
// (target and explanation language, issue month) for a workbook category. Changing the category swaps the fields at
// once, so a hidden field is never submitted. Applying navigates straight to the canonical URL (fixed key order, no
// empty values, first page). Counts next to options are computed on the server for the filters as loaded; after the
// category is changed here they are hidden until the filters are applied, so no count is ever shown for the wrong scope.
// On narrow screens the form sits behind one 필터 button; applied filters stay visible as removable chips.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { filterKeys, keyKind, type CategoryKind, type FilterKey, type ProductFilter } from '@/lib/admin/product-filters';
import s from '@/app/site.module.css';

export type FilterOption = { value: string; label: string; count: number };
export type FilterChip = { key: FilterKey; label: string; href: string };

const labels: Record<FilterKey, string> = {
  category: '분류', status: '상태', price: '가격', ready: '상품 준비', duration: '기간', format: '날짜 형식', year: '연도', colour: '색상',
  series: '시리즈', target: '학습 언어', explain: '설명 언어', month: '월호',
};
const allLabel: Record<FilterKey, string> = {
  category: '모든 분류', status: '모든 상태', price: '가격 전체', ready: '준비 전체', duration: '모든 기간', format: '모든 날짜 형식', year: '모든 연도',
  colour: '모든 색상', series: '시리즈 전체', target: '학습 언어 전체', explain: '설명 언어 전체', month: '모든 월호',
};

export function ProductFilters({ path, categories, filter, options, keep, matched, total, chips, clearHref }: {
  path: string;
  categories: readonly { code: string; name: string; kind: CategoryKind; status: string }[];
  filter: ProductFilter;
  options: Partial<Record<FilterKey, FilterOption[]>>;
  /** Period parameters to keep (already canonical). */
  keep: Record<string, string>;
  matched: number; total: number;
  chips: readonly FilterChip[]; clearHref: string;
}) {
  const router = useRouter();
  const id = useId();
  const [category, setCategory] = useState(filter.category);
  const [open, setOpen] = useState(false);
  const kind = categories.find((item) => item.code === category)?.kind;
  const changedCategory = category !== filter.category;
  // A kind-specific field shows for its own kind, or with no category when it is already in use.
  const shown = (key: FilterKey) => !keyKind[key] || keyKind[key] === kind || (!category && !changedCategory && filter[key] !== '');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const key of filterKeys) { const value = String(data.get(key) ?? ''); if (value) query.set(key, value); }
    for (const [key, value] of Object.entries(keep)) query.set(key, value);
    const text = query.toString();
    setOpen(false);
    router.push(text ? `${path}?${text}` : path, { scroll: false });
  };

  const select = (key: FilterKey) => {
    const list = key === 'category' ? categories.map((item) => ({ value: item.code, label: `${item.name}${item.status === 'archived' ? ' (보관)' : ''}`,
      count: options.category?.find((option) => option.value === item.code)?.count ?? 0 })) : options[key] ?? [];
    const counted = key === 'category' || !keyKind[key] || !changedCategory;
    return <label key={key} className={s.toolbarSelect}><span>{labels[key]}</span>
      <select name={key} defaultValue={key === 'category' ? undefined : filter[key]} value={key === 'category' ? category : undefined}
        onChange={key === 'category' ? (event) => setCategory(event.currentTarget.value) : undefined}>
        <option value="">{allLabel[key]}</option>
        {list.map((option) => <option key={option.value} value={option.value}>{option.label}{counted ? ` (${option.count})` : ''}</option>)}
        {/* A value in the URL that no product has any more stays selectable, so applying never changes it silently. */}
        {filter[key] && key !== 'category' && !list.some((option) => option.value === filter[key]) && <option value={filter[key]}>{filter[key]} (0)</option>}
      </select></label>;
  };

  return <div className={s.productFilters}>
    <div className={s.filterHead}>
      <button type="button" className={s.filterToggle} aria-expanded={open} aria-controls={`${id}-form`} onClick={() => setOpen((value) => !value)}>
        필터{chips.length ? ` · ${chips.length}개 적용` : ''}</button>
      <p className={s.productCount} role="status">조건에 맞는 상품 <strong>{matched}</strong>개 · 전체 {total}개</p>
    </div>
    <form id={`${id}-form`} className={s.toolbarFilters} data-open={open || undefined} onSubmit={submit} aria-label="상품 필터">
      {(['category', 'status', 'price', 'ready'] as const).map(select)}
      {filterKeys.filter((key) => keyKind[key] && shown(key)).map(select)}
      {!kind && <p className={s.meta}>분류를 고르면 다이어리(기간·날짜·연도·색상·시리즈) 또는 교재(학습 언어·설명 언어·월호) 조건이 나타납니다.</p>}
      <button type="submit" className={s.studioAction}>필터 적용</button>
    </form>
    {chips.length > 0 && <ul className={s.appliedChips} aria-label="적용한 필터">
      {chips.map((chip) => <li key={chip.key}>{chip.label}<Link href={chip.href} scroll={false} aria-label={`${chip.label} 조건 빼기`}><span aria-hidden="true">✕</span></Link></li>)}
      <li><Link href={clearHref} scroll={false}>모두 지우기</Link></li>
    </ul>}
  </div>;
}
