import { setLanguagePublication } from '@/app/[locale]/studio/actions';
import { StudioShell } from '@/components/studio-shell';
import { LanguagesView } from '@/components/studio-languages';
import { languageErrorCode, languageRows, type LanguagesResult } from '@/lib/admin/languages';
import { studioLanguagesPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';

export const metadata = { title: '관리자 · 언어 관리' };

/**
 * Studio → 설정 → 언어 관리 (migration 17, DEC-086). Same gate as every studio page (grant + registered aal2
 * session, decided in SQL); public.studio_storefront_locales() re-checks it and the table has no Data API privilege.
 * Changes go through setLanguagePublication (requireAdmin + SQL re-check + audit). The Studio itself stays Korean.
 */
export default async function StudioLanguages() {
  const { supabase, access } = await requireAdmin(studioLanguagesPath);
  const { data, error } = await supabase.rpc('studio_storefront_locales');
  let result: LanguagesResult;
  try {
    result = error ? { ok: false, code: languageErrorCode(error) } : { ok: true, rows: languageRows(data) };
  } catch {
    result = { ok: false, code: 'malformed' };
  }
  return <StudioShell title="언어 관리" path={studioLanguagesPath} access={access}
    description="스토어의 언어별 공개 여부를 관리합니다. 한국어는 기본 언어로 항상 공개됩니다.">
    <LanguagesView result={result} action={setLanguagePublication} />
  </StudioShell>;
}
