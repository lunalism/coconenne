import { deleteCategory, saveCategory, setCategoryStatus } from '@/app/[locale]/studio/products/actions';
import { CategoriesView } from '@/components/studio-categories';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import { studioCategoriesPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 상품 분류' };

const savedText: Record<string, string> = {
  created: '분류를 추가했습니다. 이 분류의 첫 상품 주소는 저장할 때 정해집니다.',
  updated: '분류 정보를 저장했습니다. 이미 정해진 상품 주소는 바뀌지 않습니다.',
  archived: '분류를 보관했습니다. 새 상품을 만들 수 없고, 기존 상품과 주소는 그대로입니다.',
  active: '분류를 다시 사용합니다.',
  deleted: '쓰인 적 없는 분류를 삭제했습니다.',
};

/** Studio → 설정 → 상품 분류 (DEC-053). Same gate as every studio page; SQL re-checks every change. */
export default async function StudioCategories({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { supabase, access } = await requireAdmin(studioCategoriesPath);
  const query = await searchParams;
  const result = await studioCategories(supabase);
  return <StudioShell title="상품 분류" path={studioCategoriesPath} access={access} problem={errorMessage(query.error)}
    description="상품 목록과 새 상품 주소에 쓰이는 분류를 관리합니다.">
    <CategoriesView result={result} saved={savedText[query.saved ?? '']} actions={{
      save: (id) => saveCategory.bind(null, id),
      setStatus: (id, status) => setCategoryStatus.bind(null, id, status),
      remove: (id) => deleteCategory.bind(null, id),
    }} />
  </StudioShell>;
}
