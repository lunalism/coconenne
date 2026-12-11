import Link from 'next/link';
import { Intro, ProductGrid } from '@/components/storefront';
import { freeWorkbook } from '@/lib/catalog';
import { coverUrl, diaryFilterOptions, extraProducts, matchesDiary, parseDiaryFilter, type DiaryFilter } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import s from '@/app/site.module.css';

export const metadata = {
  title: '다이어리 PDF',
  description: '인쇄하거나 태블릿에 펼쳐 쓰는 coconenne 다이어리 PDF입니다.',
  alternates: { canonical: '/diaries' },
};

const filterHref = (filter: DiaryFilter) => {
  const params = new URLSearchParams();
  if (filter.format) params.set('format', filter.format);
  if (filter.year !== null) params.set('year', String(filter.year));
  if (filter.colour) params.set('colour', filter.colour);
  const query = params.toString();
  return query ? `/diaries?${query}` : '/diaries';
};

/** Filters built only from the diaries actually listed: format, year covered, colour. Plain links (no script). */
function DiaryFilters({ all, filter }: { all: Parameters<typeof diaryFilterOptions>[0]; filter: DiaryFilter }) {
  const options = diaryFilterOptions(all);
  const chip = (label: string, next: DiaryFilter, current: boolean) =>
    <li key={label}><Link href={filterHref(next)} aria-current={current ? 'true' : undefined} scroll={false}>{label}</Link></li>;
  if (options.formats.length + options.years.length + options.colours.length === 0) return null;
  return <nav aria-label="다이어리 고르기">
    {options.formats.length > 0 && <ul className={s.filterChips} aria-label="날짜 형식"><span>날짜</span>
      {chip('전체', { ...filter, format: '' }, filter.format === '')}
      {options.formats.map((format) => chip(format === 'dated' ? '날짜 있음' : '날짜 없음', { ...filter, format }, filter.format === format))}</ul>}
    {options.years.length > 0 && <ul className={s.filterChips} aria-label="연도"><span>연도</span>
      {chip('전체', { ...filter, year: null }, filter.year === null)}
      {options.years.map((year) => chip(`${year}년`, { ...filter, year }, filter.year === year))}</ul>}
    {options.colours.length > 0 && <ul className={s.filterChips} aria-label="색상"><span>색상</span>
      {chip('전체', { ...filter, colour: '' }, filter.colour === '')}
      {options.colours.map((colour) => chip(colour, { ...filter, colour }, filter.colour.toLowerCase() === colour.toLowerCase()))}</ul>}
  </nav>;
}

/** Diary PDFs: published products of the diary category, from the database only (DEC-053, DEC-054). */
export default async function Diaries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sale = await saleState();
  const all = extraProducts(sale.items, 'diary');
  const filter = parseDiaryFilter(await searchParams);
  const items = all.filter((item) => matchesDiary(item, filter));
  const base = supabaseConfig()?.url;
  return <><Intro label="다이어리 PDF" title="다이어리">
      인쇄하거나 태블릿에 펼쳐 쓰는 PDF 다이어리입니다. 판매 준비가 끝난 다이어리부터 계좌이체로 주문할 수 있습니다.
    </Intro>
    {!sale.known ? <p className={s.note} role="status">지금은 다이어리 정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.</p>
      : all.length === 0 ? <div className={s.card}><h2>준비 중</h2><p>아직 공개한 다이어리가 없습니다.</p></div>
      : <>
        <DiaryFilters all={all} filter={filter} />
        {items.length === 0 ? <p className={s.note} role="status">고른 조건에 맞는 다이어리가 없습니다. <Link href="/diaries">전체 보기</Link></p>
          : <ProductGrid items={items} covers={new Map(items.map((item) => [item.slug, coverUrl(item.coverPath, base)]))} />}
      </>}
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 써 보고 싶다면</h2></div>
      <p><Link href="/free-workbook">{freeWorkbook.title}</Link> · {freeWorkbook.label} ({freeWorkbook.pages}쪽)</p>
    </section>
  </>;
}
