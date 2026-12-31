import Link from 'next/link';
import { GoodsBoard, NewGoodsForms, PictureShare, type BoardLine } from '@/components/studio-goods';
import { sizeText } from '@/lib/admin/size';
import { StudioShell } from '@/components/studio-shell';
import { itemStatus, type StudioItem } from '@/lib/admin/content';
import { studioMedia, unread } from '@/lib/admin/content-server';
import { studioGoodsPath, studioImportPath, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { list, str, type GoodsKind } from '@/lib/content/content';
import { goodsLanguages } from '@/lib/content/fields';
import { languageName, pdfRef } from '@/lib/goods/keys';
import { picturesWaiting } from '@/lib/goods/share';
import { diaryNames, goodsDesk, latestOf, nameOf } from '@/lib/goods/studio';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 상품 등록' };

/** Studio → 상품 등록: goods sold on an outside store that need no line of code. Nothing here is public before “공개”. */
export default async function StudioGoods() {
  const path = studioPath('goods'), { supabase, access } = await requireAdmin(path), [desk, media] = await Promise.all([goodsDesk(supabase), studioMedia(supabase)]);
  const frame = (body: React.ReactNode) => <StudioShell title="상품 등록" path={path} access={access} description="Gumroad에서 파는 새 교재와 새 PDF 언어판을 등록합니다. PDF 원본은 서버에 올리지 않고, 고른 내지 그림과 상품 정보만 저장합니다.">{body}</StudioShell>;
  if (!desk.ok) return frame(<p className={s.note} role="alert">{desk.code === 'CN_CONTENT_INVALID' ? '상품 등록에 필요한 데이터베이스 준비(마이그레이션 37)가 아직 적용되지 않았습니다.' : unread(desk.code)}</p>);
  const { rows, missingText, categories } = desk, live = (row: StudioItem) => row.shown !== 'archived';
  const line = (kind: GoodsKind, row: StudioItem, name: string, needs: string[] = [], indent = false): BoardLine => ({ kind, key: row.key, name, needs, indent, href: studioGoodsPath(kind, row.key), status: itemStatus(row).label, open: row.open?.state === 'draft' ? { id: row.open.id, revision: row.open.revision } : null, missing: row.open ? missingText(row) : '',
    note: kind === 'pdf' ? pdfNote(row) : row.key });
  const pdfNote = (row: StudioItem) => { const { shared } = latestOf(row), price = shared.price_minor; return [`${str(shared.pages) || '?'}쪽`, `내지 ${list(shared.page_media).length}장`, typeof price === 'number' ? (price ? `$${(price / 100).toFixed(2)}` : '무료') : '가격 없음'].join(' · '); };
  const editions = (parent: string) => rows.pdf.filter((row) => live(row) && pdfRef(row.key)?.parent === parent), language = (row: StudioItem) => `${languageName(pdfRef(row.key)!.language, 'ko')} PDF`;
  const books = (own: StudioItem[], series?: StudioItem) => own.sort((a, b) => Number(latestOf(a).shared.volume ?? 1000) - Number(latestOf(b).shared.volume ?? 1000) || a.key.localeCompare(b.key)).flatMap((row) => [line('item', row, nameOf(row), series ? [`collection/${series.key}`] : []), ...editions(row.key).map((pdf) => line('pdf', pdf, `${nameOf(row)} · ${language(pdf)}`, [`item/${row.key}`], true))]);
  const items = rows.item.filter(live), within = (row: StudioItem) => str(latestOf(row).shared.collection), known = new Set(rows.collection.map((row) => row.key));
  const groups = [...rows.collection.filter(live).map((row) => ({ title: nameOf(row), lines: [line('collection', row, `${nameOf(row)} (시리즈 정보)`), ...books(items.filter((item) => within(item) === row.key), row)] })),
    { title: '시리즈가 없는 상품', lines: books(items.filter((item) => !known.has(within(item)))) },
    { title: '기존 다이어리에 더한 PDF 언어', lines: diaryNames.flatMap(({ key, name }) => editions(key).map((pdf) => line('pdf', pdf, `${name} · ${language(pdf)}`))) },
    { title: '상품 분류', lines: rows.category.filter(live).map((row) => line('category', row, nameOf(row))) }].filter((group) => group.lines.length > 0);
  const archived = [...rows.collection, ...rows.item, ...rows.pdf, ...rows.category].filter((row) => !live(row)), used = media.ok ? media.data.reduce((sum, file) => sum + file.bytes, 0) : 0;
  const waiting = await picturesWaiting();
  return frame(<div className={s.stack}>
    <PictureShare waiting={waiting} />
    <p><Link href={studioImportPath}>PDF 한꺼번에 등록하기</Link></p>
    {groups.length ? <GoodsBoard groups={groups} /> : <section className={s.card}><h2>등록한 상품</h2><p>아직 없습니다. 아래에서 시리즈를 만든 뒤 PDF를 등록하세요. 지금 판매 중인 월간 교재와 다이어리는 ‘상품’과 ‘판매 링크’에서 그대로 관리합니다.</p></section>}
    <NewGoodsForms categories={categories} languages={goodsLanguages.map(({ value, label }) => ({ value, label }))} series={rows.collection.map((row) => ({ value: row.key, label: nameOf(row) }))} />
    <section className={s.card}><h2>저장 공간</h2><p>{media.ok ? `올린 그림과 영상 ${media.data.length}개, 원래 크기만 더하면 ${sizeText(used)}입니다. 작은 크기까지 합치면 이보다 조금 더 씁니다.` : '저장 공간을 읽지 못했습니다.'} PDF 원본은 들어 있지 않습니다.</p></section>
    {archived.length > 0 && <section className={s.card}><h2>보관한 항목</h2><ul>{archived.map((row) => <li key={`${row.kind}/${row.key}`}><Link href={studioGoodsPath(row.kind as GoodsKind, row.key)} prefetch={false}>{nameOf(row)} ({row.key})</Link></li>)}</ul></section>}
  </div>);
}
