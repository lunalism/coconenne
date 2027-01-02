import { restoreSearch, saveEngine, saveSearch } from '@/app/[locale]/studio/search-actions';
import { SearchView, type SearchFacts } from '@/components/studio-search';
import { StudioShell } from '@/components/studio-shell';
import { studioSearchPath } from '@/lib/admin/paths';
import { studioCatalog } from '@/lib/admin/catalog-server';
import { searchReasons } from '@/lib/admin/search-reasons';
import { requireAdmin } from '@/lib/auth/session';
import { beforeMigration } from '@/lib/cache/read';
import { errorMessage } from '@/lib/commerce/errors';
import { indexingLock, indexingMode, indexingOn } from '@/lib/seo/indexing';
import { canonicalOrigin } from '@/lib/seo/policy';
import { robotsFile, robotsText } from '@/lib/seo/robots';
import { searchSettingsFrom, type EngineRow, type SearchRow } from '@/lib/seo/settings';
import { sitemapPages } from '@/lib/seo/sitemap-data';

export const metadata = { title: '관리자 · 검색·AI 노출' };

/**
 * Studio → 설정 → 검색·AI 노출 (migration 36). The state shown is worked out on the spot by the same functions that answer
 * visitors and crawlers; what the operator writes down about search services is kept apart from it.
 */
export default async function StudioSearch({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioSearchPath), query = await searchParams;
  const [answer, pages, catalog] = await Promise.all([supabase.rpc('studio_search'), sitemapPages(), studioCatalog(supabase)]);
  const paths = pages.status === 'ok' ? [...pages.byLocale.values()].flat().map((page) => page.loc.slice(canonicalOrigin.length) || '/') : null;
  const stored = answer.error ? null : answer.data as { settings: SearchRow[]; engines: EngineRow[] };
  const now = stored ? searchSettingsFrom(stored.settings[0]?.data) : null;
  const mode = now ? indexingMode(now) : 'disabled', on = indexingOn(mode);
  const facts: SearchFacts = {
    lock: indexingLock(), on, simulated: mode === 'simulated', robots: now ? robotsText(robotsFile(mode, now)) : null,
    pages: pages.status === 'ok' ? { ko: pages.byLocale.get('ko')?.length ?? 0, en: pages.byLocale.get('en')?.length ?? 0, ja: pages.byLocale.get('ja')?.length ?? 0 } : null,
    left: pages.status === 'ok' ? pages.left : null,
    paths, origin: canonicalOrigin, reasons: pages.status === 'ok' ? searchReasons(catalog.rows, new Set(paths), pages.stands) : null, unread: catalog.failed,
  };
  return <StudioShell title="검색·AI 노출" path={studioSearchPath} access={access} problem={errorMessage(query.error)}
    description="검색엔진과 AI 서비스가 이 사이트를 읽는 범위를 정합니다. 저장하면 다시 배포하지 않아도 바로 적용됩니다.">
    <SearchView stored={stored} now={now} missing={answer.error ? (beforeMigration(answer.error) ? 'migration' : 'failed') : null} facts={facts} saved={query.saved}
      actions={{ save: saveSearch, restore: restoreSearch, engine: saveEngine }} />
  </StudioShell>;
}
