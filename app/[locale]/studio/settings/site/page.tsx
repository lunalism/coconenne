import { SiteView } from '@/components/studio-offers';
import { RefreshSite } from '@/components/studio-refresh';
import { StudioShell } from '@/components/studio-shell';
import { saveSite, setSiteSwitch } from '@/app/[locale]/studio/offer-actions';
import { studioSitePath } from '@/lib/admin/paths';
import { siteFacts } from '@/lib/admin/site-server';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { hostingProvider } from '@/lib/site/settings-server';
import { switchesFrom } from '@/lib/site/switches';

export const metadata = { title: '관리자 · 사이트 운영' };

/** Studio → 설정 → 사이트 운영 (migration 24): which parts of the site are open, and the hosting company it names. */
export default async function StudioSite({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { access } = await requireAdmin(studioSitePath);
  const [query, result, hosting] = await Promise.all([searchParams, siteFacts(), hostingProvider()]);
  return <StudioShell title="사이트 운영" path={studioSitePath} access={access} problem={errorMessage(query.error)} description="새 회원과 자체 주문을 막은 상태, 기존 구매자 현황, 호스팅 표시를 확인합니다.">
    <SiteView result={result} switches={switchesFrom()} hosting={hosting} saved={query.saved} setSwitch={setSiteSwitch} save={saveSite} />
    <RefreshSite />
  </StudioShell>;
}
