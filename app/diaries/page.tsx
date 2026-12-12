import Image from 'next/image';
import Link from 'next/link';
import { DiaryGuide } from '@/components/diary-guide';
import { Intro, ProductGrid } from '@/components/storefront';
import { freeWorkbook } from '@/lib/catalog';
import { colourLabel, diaryCovers, durationLabel, seriesNote } from '@/lib/commerce/diary';
import { coverUrl, diaryFilterOptions, extraProducts, matchesDiary, parseDiaryFilter, type DiaryFilter } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { supabaseConfig } from '@/lib/supabase/config';
import s from '@/app/site.module.css';

export const metadata = {
  title: '디지털 다이어리',
  description: '6개월부터 5년까지, 날짜가 있는 판과 없는 판, 다섯 가지 색상의 coconenne 디지털 다이어리(PDF)입니다.',
  alternates: { canonical: '/diaries' },
};

const filterHref = (filter: DiaryFilter) => {
  const params = new URLSearchParams();
  if (filter.duration !== null) params.set('duration', String(filter.duration));
  if (filter.format) params.set('format', filter.format);
  if (filter.year !== null) params.set('year', String(filter.year));
  if (filter.colour) params.set('colour', filter.colour);
  const query = params.toString();
  return query ? `/diaries?${query}` : '/diaries';
};

/** Filters built only from the diaries actually listed: duration, format, year covered, colour. Plain links (no script). */
function DiaryFilters({ all, filter }: { all: Parameters<typeof diaryFilterOptions>[0]; filter: DiaryFilter }) {
  const options = diaryFilterOptions(all);
  const chip = (label: string, next: DiaryFilter, current: boolean) =>
    <li key={label}><Link href={filterHref(next)} aria-current={current ? 'true' : undefined} scroll={false}>{label}</Link></li>;
  const group = (name: string, choices: React.ReactNode[]) =>
    <ul className={s.filterChips} aria-label={name}><li className={s.filterLabel} aria-hidden="true">{name}</li>{choices}</ul>;
  if (options.durations.length + options.formats.length + options.years.length + options.colours.length === 0) return null;
  return <nav aria-label="다이어리 고르기">
    {options.durations.length > 0 && group('기간', [chip('전체', { ...filter, duration: null }, filter.duration === null),
      ...options.durations.map((months) => chip(durationLabel(months), { ...filter, duration: months }, filter.duration === months))])}
    {options.formats.length > 0 && group('날짜', [chip('전체', { ...filter, format: '' }, filter.format === ''),
      ...options.formats.map((format) => chip(format === 'dated' ? '날짜 있음' : '날짜 없음', { ...filter, format }, filter.format === format))])}
    {options.years.length > 0 && group('연도', [chip('전체', { ...filter, year: null }, filter.year === null),
      ...options.years.map((year) => chip(`${year}년`, { ...filter, year }, filter.year === year))])}
    {options.colours.length > 0 && group('색상', [chip('전체', { ...filter, colour: '' }, filter.colour === ''),
      ...options.colours.map((colour) => chip(colourLabel(colour), { ...filter, colour }, filter.colour.toLowerCase() === colour.toLowerCase()))])}
  </nav>;
}

/** Diary PDFs: published products of the diary category, from the database only (DEC-053, DEC-054, DEC-067). */
export default async function Diaries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sale = await saleState();
  const all = extraProducts(sale.items, 'diary');
  const filter = parseDiaryFilter(await searchParams);
  const items = all.filter((item) => matchesDiary(item, filter));
  const base = supabaseConfig()?.url;
  return <><Intro label="디지털 다이어리 · PDF" title="다이어리">
      6개월부터 5년까지, 날짜가 들어 있는 판과 직접 적는 판이 있습니다. 구매한 분의 기기에서 쓰고 개인 용도로 인쇄할 수 있습니다.
    </Intro>
    {!sale.known ? <p className={s.note} role="status">지금은 다이어리 정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.</p>
      : all.length === 0 ? <div className={`${s.card} ${s.diaryPreparing}`}>
          <div className={s.diaryCovers} aria-label="다이어리 표지 예시" role="group">{diaryCovers.map((cover) =>
            <Image key={cover.src} className={s.coverImage} src={cover.src} alt={cover.alt} width={900} height={1200} sizes="(max-width: 650px) 30vw, 150px" />)}</div>
          <div><h2>판매 준비 중</h2><p>아직 공개한 다이어리가 없습니다. 판매를 시작한 다이어리는 이 페이지에 기간·날짜 형식·색상과 함께 표시됩니다.</p></div>
        </div>
      : <>
        <DiaryFilters all={all} filter={filter} />
        {items.length === 0 ? <p className={s.note} role="status">고른 조건에 맞는 다이어리가 없습니다. <Link href="/diaries">전체 보기</Link></p>
          : <ProductGrid items={items} covers={new Map(items.map((item) => [item.slug, coverUrl(item.coverPath, base)]))} />}
      </>}
    <section className={s.section} aria-labelledby="diary-choose"><div className={s.sectionHead}><h2 id="diary-choose">고르는 법</h2></div>
      <DiaryGuide />
      <p className={s.meta}>{seriesNote}</p>
    </section>
    <section className={s.section}><div className={s.sectionHead}><h2>먼저 써 보고 싶다면</h2></div>
      <p><Link href="/free-workbook">{freeWorkbook.title}</Link> · {freeWorkbook.label} ({freeWorkbook.pages}쪽)</p>
    </section>
  </>;
}
