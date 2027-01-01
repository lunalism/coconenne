import Link from 'next/link';
import { Suspense } from 'react';
import { GoodsBoard, NewGoodsForms } from '@/components/studio-goods';
import { PictureShare } from '@/components/studio-share';
import { sizeText } from '@/lib/admin/size';
import { StudioShell } from '@/components/studio-shell';
import type { StudioItem } from '@/lib/admin/content';
import { studioMedia, unread } from '@/lib/admin/content-server';
import { studioGoodsPath, studioImportPath, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import type { GoodsKind } from '@/lib/content/content';
import { goodsLanguages } from '@/lib/content/fields';
import { shareState } from '@/lib/goods/share';
import { goodsDesk, nameOf } from '@/lib/goods/studio';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 상품 등록' };

/** Asked after the list is on the screen, so a slow answer does not hold it back. */
const Pictures = async () => <PictureShare first={await shareState()} />;

/** Studio → 상품 등록: goods sold on an outside store that need no line of code. Nothing here is public before “공개”. */
export default async function StudioGoods() {
  const path = studioPath('goods'), { supabase, access } = await requireAdmin(path), [desk, media] = await Promise.all([goodsDesk(supabase), studioMedia(supabase)]);
  const frame = (body: React.ReactNode) => <StudioShell title="상품 등록" path={path} access={access} description="Gumroad에서 파는 새 교재와 새 PDF 언어판을 등록합니다. PDF 원본은 서버에 올리지 않고, 고른 내지 그림과 상품 정보만 저장합니다.">{body}</StudioShell>;
  if (!desk.ok) return frame(<p className={s.note} role="alert">{desk.code === 'CN_CONTENT_INVALID' ? '상품 등록에 필요한 데이터베이스 준비(마이그레이션 37)가 아직 적용되지 않았습니다.' : unread(desk.code)}</p>);
  const { rows, categories, groups } = desk, live = (row: StudioItem) => row.shown !== 'archived';
  const archived = [...rows.collection, ...rows.item, ...rows.pdf, ...rows.category].filter((row) => !live(row)), used = media.ok ? media.data.reduce((sum, file) => sum + file.bytes, 0) : 0;
  return frame(<div className={s.stack}>
    <Suspense fallback={<p className={s.meta} data-picture-share="busy">공개 그림 상태를 확인하고 있습니다…</p>}><Pictures /></Suspense>
    <p><Link href={studioImportPath}>PDF 한꺼번에 등록하기</Link></p>
    {groups.length ? <GoodsBoard groups={groups} /> : <section className={s.card}><h2>등록한 상품</h2><p>아직 없습니다. 아래에서 시리즈를 만든 뒤 PDF를 등록하세요. 지금 판매 중인 월간 교재와 다이어리는 ‘상품’과 ‘판매 링크’에서 그대로 관리합니다.</p></section>}
    <NewGoodsForms categories={categories} languages={goodsLanguages.map(({ value, label }) => ({ value, label }))} series={rows.collection.map((row) => ({ value: row.key, label: nameOf(row) }))} />
    <section className={s.card}><h2>저장 공간</h2><p>{media.ok ? `올린 그림과 영상 ${media.data.length}개, 원래 크기만 더하면 ${sizeText(used)}입니다. 작은 크기까지 합치면 이보다 조금 더 씁니다.` : '저장 공간을 읽지 못했습니다.'} PDF 원본은 들어 있지 않습니다.</p></section>
    {archived.length > 0 && <section className={s.card}><h2>보관한 항목</h2><ul>{archived.map((row) => <li key={`${row.kind}/${row.key}`}><Link href={studioGoodsPath(row.kind as GoodsKind, row.key)} prefetch={false}>{nameOf(row)} ({row.key})</Link></li>)}</ul></section>}
  </div>);
}
