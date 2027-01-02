import { GoodsRegister, type Waiting } from '@/components/studio-register';
import { StudioShell } from '@/components/studio-shell';
import { itemStatus, type StudioMedia } from '@/lib/admin/content';
import { unread } from '@/lib/admin/content-server';
import { studioRegisterPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { str } from '@/lib/content/content';
import { heldOf } from '@/lib/goods/held';
import { isDiaryEdition, languageName, pdfRef } from '@/lib/goods/keys';
import { diaryNames, goodsDesk, latestOf, nameOf } from '@/lib/goods/studio';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 상품 등록' };
const code = (value: string) => (value === 'ko' || value === 'en' || value === 'ja' ? value : null);

/** Studio → 상품 등록: the one way to register. One product, many, a folder, a copy of an old one, or nothing but words. Drafts only. */
export default async function StudioRegister({ searchParams }: { searchParams: Promise<{ edit?: string; copy?: string }> }) {
  const query = await searchParams, asked = typeof query.edit === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(query.edit) ? query.edit : '', copied = typeof query.copy === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(query.copy) ? query.copy : '';
  const { supabase, access } = await requireAdmin(asked ? `${studioRegisterPath}?edit=${asked}` : studioRegisterPath), [desk, media] = await Promise.all([goodsDesk(supabase), supabase.rpc('studio_media')]);
  const frame = (body: React.ReactNode) => <StudioShell title="상품 등록" path={studioRegisterPath} access={access} bare>{body}</StudioShell>;
  if (!desk.ok) return frame(<p className={s.note} role="alert">{unread(desk.code)}</p>);
  const { rows, categories } = desk, alive = (row: { shown: string }) => row.shown !== 'archived', by = new Map(rows.item.map((row) => [row.key, row])), name = (parent: string) => { const item = by.get(parent); return item ? nameOf(item) : diaryNames.find((one) => one.key === parent)?.name ?? parent; };
  /** A product with its files, or a file of a diary: one line each. */
  const lines: Waiting[] = [...rows.pdf.filter(alive).map((row) => { const { parent, language } = pdfRef(row.key)!, item = by.get(parent); return { key: row.key, name: name(parent), edition: `${languageName(language, 'ko')} PDF`, status: itemStatus(row).label, draft: row.open?.state === 'draft' || item?.open?.state === 'draft', updated: [row.updated_at, item?.updated_at ?? ''].sort().at(-1)!, copy: !isDiaryEdition(parent) }; }),
    ...rows.item.filter((row) => alive(row) && !rows.pdf.some((file) => alive(file) && pdfRef(file.key)?.parent === row.key)).map((row) => ({ key: row.key, name: nameOf(row), edition: 'PDF 없음', status: itemStatus(row).label, draft: row.open?.state === 'draft', updated: row.updated_at, copy: true }))].sort((a, b) => b.updated.localeCompare(a.updated));
  const wanted = asked || copied, parent = pdfRef(wanted)?.parent ?? wanted, file = rows.pdf.find((row) => row.key === wanted) ?? rows.pdf.find((row) => alive(row) && pdfRef(row.key)?.parent === parent), item = by.get(parent);
  const open = wanted && (item || file) ? { copy: !!copied, key: parent, language: file ? pdfRef(file.key)!.language : str(item && latestOf(item).shared.explanation) || 'ko', item: item ? heldOf(item) : null, pdf: file ? heldOf(file) : null } : null;
  return frame(<GoodsRegister media={media.error ? null : media.data as StudioMedia[]} open={open} missing={!!wanted && !open} waiting={lines} categories={categories} diaries={diaryNames} items={rows.item.map((row) => row.key)} pdfs={rows.pdf.map((row) => row.key)}
    files={Object.fromEntries(rows.pdf.flatMap((row) => { const sha = str(latestOf(row).shared.source_sha256); return sha ? [[sha, row.key]] : []; }))}
    series={rows.collection.filter(alive).map((row) => { const content = latestOf(row); return { key: row.key, name: nameOf(row), explanation: code(str(content.shared.explanation)), titles: { ko: str(content.ko.title) || undefined, en: str(content.en?.title) || undefined, ja: str(content.ja?.title) || undefined }, content }; })} />);
}
