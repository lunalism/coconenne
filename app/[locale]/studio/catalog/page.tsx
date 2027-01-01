import { CatalogList } from '@/components/studio-catalog';
import { StudioShell } from '@/components/studio-shell';
import { readFilter } from '@/lib/admin/catalog';
import { studioCatalog } from '@/lib/admin/catalog-server';
import { studioCatalogPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';

export const metadata = { title: '관리자 · 전체 상품' };

export default async function StudioCatalog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await requireAdmin(studioCatalogPath), { rows, failed } = await studioCatalog(supabase);
  return <StudioShell title="전체 상품" path={studioCatalogPath} access={access} bare><CatalogList rows={rows} failed={failed} first={readFilter(await searchParams)} /></StudioShell>;
}
