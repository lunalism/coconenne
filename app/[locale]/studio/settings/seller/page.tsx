import { saveSellerSettings } from '@/app/[locale]/studio/actions';
import { StudioShell } from '@/components/studio-shell';
import { SellerSettingsView, type SellerSettingsResult } from '@/components/studio-seller';
import { studioSellerPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { publicSeller, sellerHistory } from '@/lib/commerce/seller';

export const metadata = { title: '관리자 · 판매자·고객지원' };

/**
 * Studio → 설정 → 판매자·고객지원 (migration 9). Same gate as every studio page (grant + registered aal2
 * session, decided in SQL); public.studio_seller_settings() re-checks it, and the settings table has no
 * Data API privilege. Saving goes through saveSellerSettings (requireAdmin + SQL re-check).
 */
export default async function StudioSeller() {
  const { supabase, access } = await requireAdmin(studioSellerPath);
  const [{ data, error }, { data: history }] = await Promise.all([supabase.rpc('studio_seller_settings'), supabase.rpc('studio_seller_history', { p_limit: 20 })]);
  const row = data as { values?: unknown; revision?: unknown; updated_at?: unknown } | null;
  const result: SellerSettingsResult = error || !row
    ? { ok: false, code: error?.code ?? 'unknown' }
    : { ok: true, values: publicSeller(row.values), revision: Number(row.revision) || 0, updated_at: typeof row.updated_at === 'string' ? row.updated_at : null, history: sellerHistory(history) };
  return <StudioShell title="판매자·고객지원" path={studioSellerPath} access={access}
    description="사이트 하단과 주문 화면에 공개되는 판매자 정보와 고객 문의 창구를 관리합니다.">
    <SellerSettingsView result={result} action={saveSellerSettings} />
  </StudioShell>;
}
