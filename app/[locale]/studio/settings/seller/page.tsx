import { saveSellerSettings } from '@/app/[locale]/studio/actions';
import { saveFiling } from '@/app/[locale]/studio/settings/legal/actions';
import { restoreAiSupport, saveAiSupport } from '@/app/[locale]/studio/settings/seller/ai-actions';
import { AiSupportView } from '@/components/studio-ai-support';
import { SellerNotices } from '@/components/studio-seller-notices';
import { savePending } from '@/app/[locale]/studio/settings/policies/actions';
import { ElsewhereDetails, FilingForm } from '@/components/studio-legal';
import { StudioShell } from '@/components/studio-shell';
import { SellerSettingsView, type SellerSettingsResult } from '@/components/studio-seller';
import { studioAssistantPath, studioBase, studioSellerPath } from '@/lib/admin/paths';
import { filingView } from '@/lib/admin/seller-notices';
import { sellerSurroundings } from '@/lib/admin/seller-notices-server';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { mcpSettingsFrom, type McpData } from '@/lib/mcp/studio';
import { siteEnvironment } from '@/lib/site/environment';
import { businessCheckHref, pendingSeller, publicSeller, sellerHistory } from '@/lib/commerce/seller';

export const metadata = { title: '관리자 · 판매자·고객지원' };

/**
 * Studio → 설정 → 판매자·고객지원 (migration 9). Same gate as every studio page (grant + registered aal2
 * session, decided in SQL); public.studio_seller_settings() re-checks it, and the settings table has no
 * Data API privilege. Saving goes through saveSellerSettings (requireAdmin + SQL re-check).
 */
export default async function StudioSeller({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioSellerPath);
  const [{ data, error }, { data: history }, shown, mcp, query] = await Promise.all([supabase.rpc('studio_seller_settings'), supabase.rpc('studio_seller_history', { p_limit: 20 }), supabase.rpc('seller_public'), supabase.rpc('studio_mcp'), searchParams]);
  const row = data as { values?: unknown; revision?: unknown; updated_at?: unknown } | null;
  const result: SellerSettingsResult = error || !row
    ? { ok: false, code: error?.code ?? 'unknown' }
    : { ok: true, values: publicSeller(row.values), revision: Number(row.revision) || 0, updated_at: typeof row.updated_at === 'string' ? row.updated_at : null, history: sellerHistory(history) };
  const around = await sellerSurroundings(supabase, result.ok ? result.values : null), lookup = mcp.error ? null : (mcp.data as McpData | null)?.settings[0];
  return <StudioShell title="판매자·고객지원" path={studioSellerPath} access={access} problem={errorMessage(query.error)}
    description="사이트 하단과 주문 화면에 공개되는 판매자 정보와 고객 문의 창구를 관리합니다.">
    {query.saved === 'pending' && <p role="status">표시 방법을 저장했습니다.</p>}
    {query.saved === 'filing' && <p role="status">신고 진행 상태를 저장했습니다. 방문자 화면은 바뀌지 않았습니다.</p>}
    <SellerNotices notices={around.notices} base={studioBase} />
    <SellerSettingsView hosting={around.hosting} ai={around.ai} live={siteEnvironment().service} result={result} action={saveSellerSettings} pending={shown.error ? undefined : pendingSeller((shown.data as { pending?: unknown } | null)?.pending)} savePending={savePending} />
    <AiSupportView lookup={{ on: mcp.error ? null : lookup ? mcpSettingsFrom(lookup.data)?.enabled ?? false : false, href: studioAssistantPath }} rows={around.aiRows} saved={query.saved === 'ai'} actions={{ save: saveAiSupport, restore: restoreAiSupport }} />
    <ElsewhereDetails base={studioBase} hosting={around.hosting} checkHref={result.ok ? businessCheckHref(result.values) : null} />
    {result.ok && <FilingForm filing={around.filing} view={filingView(around.filing, result.values)} action={saveFiling} />}
  </StudioShell>;
}
