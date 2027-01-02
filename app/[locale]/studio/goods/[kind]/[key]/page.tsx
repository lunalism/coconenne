import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentDesk } from '@/components/studio-content-page';
import { NewEdition } from '@/components/studio-goods';
import { StudioShell } from '@/components/studio-shell';
import { itemStatus, kindNames } from '@/lib/admin/content';
import { unread } from '@/lib/admin/content-server';
import { studioGoodsPath, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { blankContent, isGoodsKind, str } from '@/lib/content/content';
import { goodsLanguages } from '@/lib/content/fields';
import { diaryPreviewGroups } from '@/lib/diary-previews';
import { completeness } from '@/lib/goods/check';
import { builtInCategories, isDiaryEdition, languageName, pdfRef } from '@/lib/goods/keys';
import { lineName, unseenBy } from '@/lib/goods/board';
import { diaryNames, goodsDesk, latestOf, nameOf } from '@/lib/goods/studio';
import g from '@/app/studio-goods.module.css';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 검수와 공개' };
const states = { done: '완료', missing: '남음', none: '해당 없음' };

export default async function StudioGoodsEntry({ params }: { params: Promise<{ kind: string; key: string }> }) {
  const { kind, key } = await params;
  if (!isGoodsKind(kind) || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) notFound();
  const { supabase, access } = await requireAdmin(studioGoodsPath(kind, key)), desk = await goodsDesk(supabase);
  if (!desk.ok) return <StudioShell title="검수와 공개" path={studioGoodsPath(kind, key)} access={access}><p className={s.note} role="alert">{unread(desk.code)}</p></StudioShell>;
  const { rows, categories, missingText } = desk, row = rows[kind].find((one) => one.key === key);
  if (!row) notFound();
  const ref = kind === 'pdf' ? pdfRef(key) : null, parent = kind === 'pdf' ? rows.item.find((one) => one.key === ref?.parent) : kind === 'item' ? row : undefined, content = latestOf(row), diary = ref && isDiaryEdition(ref.parent) ? diaryNames.find((one) => one.key === ref.parent) : undefined;
  const series = parent ? rows.collection.find((one) => one.key === str(latestOf(parent).shared.collection)) : undefined, editions = parent ? rows.pdf.filter((one) => pdfRef(one.key)?.parent === parent.key && one.shown !== 'archived') : [];
  // The page a visitor would see: in the language whose homepage shows it.
  const spoken = str((parent ? latestOf(parent) : content).shared.explanation) || (series ? str(latestOf(series).shared.explanation) : ''), prefix = spoken === 'en' || spoken === 'ja' ? `/${spoken}` : '';
  const shelfKey = kind === 'category' ? key : str((series ? latestOf(series) : parent ? latestOf(parent) : content).shared.category), shelf = str(rows.category.find((one) => one.key === shelfKey)?.content?.shared.shelf) || builtInCategories[shelfKey]?.shelf || str(content.shared.shelf) || 'books';
  let page = `${prefix}/${shelf}`;
  if (parent) page = `${prefix}/products/${parent.key}`;
  else if (diary) {
    const group = diaryPreviewGroups.find((one) => one.key === diary.key)!, { data } = await supabase.from('products').select('slug').eq('duration_months', group.months).eq('dated', group.dated).eq('colour', group.sample).eq('status', 'published').limit(1);
    page = `${ref!.language === 'ja' ? '/ja' : ref!.language === 'en' ? '/en' : ''}${data?.[0] ? `/products/${(data[0] as { slug: string }).slug}` : '/diaries'}`;
  }
  const title = kind === 'pdf' ? `${diary?.name ?? (parent ? nameOf(parent) : ref?.parent)} · ${languageName(ref!.language, 'ko')} PDF` : nameOf(row), todo = missingText(row);
  const lines = desk.groups.flatMap((group) => group.lines), why = unseenBy(lines), unseen = (one: { kind: string; key: string }) => { const line = lines.find((entry) => lineName(entry) === `${one.kind}/${one.key}`); return line ? why(line) : ''; };
  const linked = kind === 'item' ? editions.filter((one) => one.shown === 'shown' && (one.current || one.open?.state === 'scheduled')).map((one) => ({ key: one.key, revision: one.revision, name: `${languageName(pdfRef(one.key)!.language, 'ko')} PDF` })) : [];
  return <StudioShell title={title} path={studioGoodsPath(kind, key)} access={access} description={<><Link href={studioPath('goods')}>검수와 공개 목록으로</Link>{kind === 'pdf' && parent && <> · <Link href={studioGoodsPath('item', parent.key)}>상품 정보</Link></>}{series && kind !== 'collection' && <> · <Link href={studioGoodsPath('collection', series.key)}>시리즈 {nameOf(series)}</Link></>}</>}>
    <div className={s.stack}><p className={s.note} data-goods-todo>{todo ? `공개 전에 남은 일: ${todo}` : `${kindNames[kind]} 정보가 모두 채워졌습니다.`}{kind === 'item' && !editions.length ? ' 상품은 PDF 판본을 하나 이상 공개해야 방문자에게 보입니다.' : ''}</p>
      {parent && <section className={s.card}><h2>정보 완성도</h2><ul className={g.checks}>{completeness(latestOf(parent), series ? latestOf(series) : null, editions.map((one) => ({ language: pdfRef(one.key)!.language, content: latestOf(one) }))).map((line) => <li key={line.name} data-state={line.state}><span>{line.name}{line.note && <small className={s.meta}> · {line.note}</small>}</span><b>{states[line.state]}</b></li>)}</ul></section>}
      {kind === 'item' && <section className={s.card}><h2>PDF 판본</h2>{editions.length > 0 && <ul>{editions.map((one) => <li key={one.key}><Link href={studioGoodsPath('pdf', one.key)} prefetch={false}>{languageName(pdfRef(one.key)!.language, 'ko')}</Link> · {itemStatus(one).label}{unseen(one) && <small className={s.meta}> · {unseen(one)}</small>}</li>)}</ul>}<NewEdition parent={key} languages={goodsLanguages.map(({ value, label }) => ({ value, label }))} taken={rows.pdf.filter((one) => pdfRef(one.key)?.parent === key).map((one) => pdfRef(one.key)!.language)} /></section>}
      <ContentDesk supabase={supabase} kind={kind} itemKey={key} base={blankContent} unseen={unseen(row)} linked={linked} previewPath={page} publicPath={page} choices={{ category: categories, collection: rows.collection.filter((one) => one.shown !== 'archived').map((one) => ({ value: one.key, label: nameOf(one) })) }} /></div>
  </StudioShell>;
}
