import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentDesk } from '@/components/studio-content-page';
import { CatalogReturn } from '@/components/studio-return';
import { StudioShell } from '@/components/studio-shell';
import { kindNames } from '@/lib/admin/content';
import { studioPath, studioTextPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { str, type Content } from '@/lib/content/content';
import { bookKeys, defaultContent, freeKeys, isBuiltIn, productBase, seriesLabels, type SeriesKey } from '@/lib/content/defaults';
import { diaryWordsFor } from '@/lib/i18n/catalog/diary-words';

export const metadata = { title: '관리자 · 상품 문구' };
const kinds = ['series', 'edition', 'colour', 'product'] as const;

export default async function StudioText({ params }: { params: Promise<{ kind: string; key: string }> }) {
  const { kind: asked, key } = await params, kind = kinds.find((item) => item === asked);
  if (!kind || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(key)) notFound();
  const { supabase, access } = await requireAdmin(studioTextPath(kind, key));
  let base: Content = defaultContent(kind, key), path = kind === 'series' && key !== 'coconenne-diary' ? '/books' : '/diaries';
  if (kind !== 'product' && !isBuiltIn(kind, key)) notFound();
  if (kind === 'product') {
    if (bookKeys.includes(key)) path = key === freeKeys.bimoji ? '/free-workbook' : key === freeKeys.korean ? '/free-workbook/korean-handwriting' : `/books/${key}`;
    else {
      const { data } = await supabase.from('products').select('title,description').eq('slug', key).maybeSingle();
      if (!data) notFound();
      base = productBase(data as { title: string; description: string | null }); path = `/products/${key}`;
    }
  }
  const name = kind === 'series' ? seriesLabels[key as SeriesKey] : kind === 'colour' ? diaryWordsFor.ko.colour(key) : kind === 'edition' ? key.replaceAll('-', ' ') : str(base.ko.title) || key;
  return <StudioShell title={`${kindNames[kind]} · ${name}`} path={studioTextPath(kind, key)} access={access} description={<><CatalogReturn only>전체 상품 목록으로</CatalogReturn><Link href={studioPath('texts')}>상품 문구 목록으로</Link></>}>
    <ContentDesk supabase={supabase} kind={kind} itemKey={key} base={base} previewPath={path} publicPath={kind === 'product' && !path.startsWith('/products') ? (path.startsWith('/books') ? '/books' : path) : kind === 'product' ? '/diaries' : path} />
  </StudioShell>;
}
