import Link from 'next/link';
import { GoodsImport } from '@/components/studio-goods-import';
import { StudioShell } from '@/components/studio-shell';
import { unread } from '@/lib/admin/content-server';
import { studioImportPath, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { str } from '@/lib/content/content';
import { goodsLanguages } from '@/lib/content/fields';
import { diaryNames, goodsDesk, latestOf, nameOf } from '@/lib/goods/studio';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · PDF 등록' };

export default async function StudioGoodsImport() {
  const { supabase, access } = await requireAdmin(studioImportPath), desk = await goodsDesk(supabase);
  const files = desk.ok ? Object.fromEntries(desk.rows.pdf.flatMap((row) => { const sha = str(latestOf(row).shared.source_sha256); return sha ? [[sha, row.key]] : []; })) : {};
  return <StudioShell title="PDF 등록" path={studioImportPath} access={access} description={<Link href={studioPath('goods')}>검수와 공개 목록으로</Link>}>
    {!desk.ok ? <p className={s.note} role="alert">{unread(desk.code)}</p> : <GoodsImport languages={goodsLanguages.map(({ value, label }) => ({ value, label }))} diaries={diaryNames} files={files} items={desk.rows.item.map((row) => row.key)} pdfs={desk.rows.pdf.map((row) => row.key)}
      series={desk.rows.collection.filter((row) => row.shown !== 'archived').map((row) => { const content = latestOf(row), explanation = str(content.shared.explanation); return { key: row.key, name: nameOf(row), titles: { ko: str(content.ko.title), en: str(content.en?.title), ja: str(content.ja?.title) }, explanation: explanation === 'ko' || explanation === 'en' || explanation === 'ja' ? explanation : null }; })} />}
  </StudioShell>;
}
