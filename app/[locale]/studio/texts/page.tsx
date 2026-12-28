import Link from 'next/link';
import { BulkTexts, type BulkTarget } from '@/components/studio-bulk-texts';
import { StudioShell } from '@/components/studio-shell';
import { itemStatus, type StudioItem } from '@/lib/admin/content';
import { studioItems, unread } from '@/lib/admin/content-server';
import { studioPath, studioTextPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { str } from '@/lib/content/content';
import { bookKeys, colourKeys, defaultContent, editionKeys, seriesKeys, seriesLabels } from '@/lib/content/defaults';
import { diaryWordsFor } from '@/lib/i18n/catalog/diary-words';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 상품 문구' };
type ProductRow = { slug: string; title: string; status: string; colour: string | null; duration_months: number | null; dated: boolean | null; year_from: number | null };

/** Studio → 상품 문구: what pages say about products. Prices and shop addresses stay in 판매 링크, files in 상품. */
export default async function StudioTexts() {
  const path = studioPath('texts'), { supabase, access } = await requireAdmin(path);
  const [products, series, editions, colours, rows] = await Promise.all([studioItems(supabase, 'product'), studioItems(supabase, 'series'), studioItems(supabase, 'edition'), studioItems(supabase, 'colour'),
    supabase.from('products').select('slug,title,status,colour,duration_months,dated,year_from').order('sort_order').order('slug')]);
  const bad = [products, series, editions, colours].find((read) => !read.ok), frame = (body: React.ReactNode) => <StudioShell title="상품 문구" path={path} access={access} description="상품 이름, 소개, 색상, 시리즈 문구를 고칩니다. 가격과 구매 주소는 ‘판매 링크’에서 고칩니다. 판매 파일은 바뀌지 않습니다.">{body}</StudioShell>;
  if (!products.ok || !series.ok || !editions.ok || !colours.ok) return frame(<p className={s.note} role="alert">{unread(bad && !bad.ok ? bad.code : 'unknown')}</p>);
  const of = (items: StudioItem[], key: string) => items.find((item) => item.key === key);
  const list = (kind: 'series' | 'edition' | 'colour' | 'product', entries: { key: string; name: string; note?: string }[], items: StudioItem[]) => <ul className={e.items}>{entries.map(({ key, name, note }) => <li key={key}><div><p><Link href={studioTextPath(kind, key)}>{name}</Link></p>{note && <p className={s.meta}>{note}</p>}</div><span className={s.meta}>{itemStatus(of(items, key)).label}</span></li>)}</ul>;
  const known = (rows.data ?? []) as ProductRow[], diaries = known.filter((row) => row.duration_months !== null);
  const title = (key: string, built: string) => str(of(products.data, key)?.content?.ko.title) || built;
  const targets: BulkTarget[] = diaries.map((row) => { const item = of(products.data, row.slug); return { key: row.slug, name: title(row.slug, row.title), months: row.duration_months!, kind: row.dated ? `${row.year_from ?? ''} 날짜형` : '만년형', colour: row.colour ? diaryWordsFor.ko.colour(row.colour) : '', version: item?.current?.version ?? 0, open: !!item?.open, content: item?.content ?? null }; });
  return frame(<div className={s.stack}>
    {rows.error && <p className={s.note} role="alert">상품 목록을 불러오지 못했습니다. 다이어리가 아래에 보이지 않습니다.</p>}
    <section className={s.card}><h2>시리즈</h2>{list('series', seriesKeys.map((key) => ({ key, name: seriesLabels[key] })), series.data)}</section>
    <section className={s.card}><h2>다이어리 구성별 소개</h2><p className={s.meta}>같은 구성의 다섯 가지 색상이 이 소개를 함께 씁니다.</p>{list('edition', editionKeys.map((key) => ({ key, name: key.replaceAll('-', ' ') , note: (defaultContent('edition', key).ko.summary as readonly string[] | undefined)?.join(' · ') })), editions.data)}</section>
    <section className={s.card}><h2>색상</h2>{list('colour', colourKeys.map((key) => ({ key, name: diaryWordsFor.ko.colour(key) })), colours.data)}</section>
    {targets.length > 0 && <BulkTexts targets={targets} />}
    <section className={s.card}><h2>교재</h2>{list('product', bookKeys.map((key) => ({ key, name: title(key, str(defaultContent('product', key).ko.title) || key) })), products.data)}</section>
    <section className={s.card}><h2>다이어리 ({diaries.length}개)</h2>{list('product', diaries.map((row) => ({ key: row.slug, name: title(row.slug, row.title), note: row.colour ? diaryWordsFor.ko.colour(row.colour) : '' })), products.data)}</section>
  </div>);
}
