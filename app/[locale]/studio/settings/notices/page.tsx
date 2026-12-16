import { activateNotice, deleteNoticeDraft, saveNoticeDraft } from '@/app/[locale]/studio/actions';
import { StudioShell } from '@/components/studio-shell';
import { NoticesView, type NoticesResult } from '@/components/studio-notices';
import { studioNoticesPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { parseNoticeDocs } from '@/lib/commerce/notices';

export const metadata = { title: '관리자 · 구매·다운로드 안내' };

/**
 * Studio → 설정 → 구매·다운로드 안내 (migration 10). Same gate as every studio page (grant + registered aal2
 * session, decided in SQL); public.studio_consent_documents() and every writer re-check it. The counts only say
 * what an activation would open; they are read with the operator's own session (RLS: operators read all rows).
 */
export default async function StudioNotices() {
  const { supabase, access } = await requireAdmin(studioNoticesPath);
  const [docs, published, paid] = await Promise.all([
    supabase.rpc('studio_consent_documents'),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'published'),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'paid'),
  ]);
  const result: NoticesResult = docs.error
    ? { ok: false, code: docs.error.code ?? 'unknown' }
    : { ok: true, docs: parseNoticeDocs(docs.data), published: published.error ? null : published.count ?? 0, paid: paid.error ? null : paid.count ?? 0 };
  return <StudioShell title="구매·다운로드 안내" path={studioNoticesPath} access={access}
    description="주문 직전과 파일 받기 직전에 고객이 확인하는 안내의 버전을 관리합니다. 초안 저장과 활성화는 별개입니다.">
    <NoticesView result={result} actions={{ save: saveNoticeDraft, remove: deleteNoticeDraft, activate: activateNotice }} />
  </StudioShell>;
}
