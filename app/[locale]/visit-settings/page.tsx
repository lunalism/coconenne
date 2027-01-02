import { VisitDevice } from '@/components/studio-visit-device';
import { Intro } from '@/components/storefront';
import { trackingConfig } from '@/lib/analytics/server';

// The operator's devices without a sign-in: a phone, a browser used for checking the site (DEC-187). It changes this browser alone,
// reads no account and is linked from no customer page. Out of search by the layout, and never counted itself.
export const metadata = { title: '방문 통계 제외' };

export default function VisitSettings() {
  return <div lang="ko"><Intro label="운영자용" title="방문 통계 제외">이 브라우저의 방문을 홈페이지 통계에서 빼거나 다시 넣습니다.</Intro><VisitDevice collecting={trackingConfig() !== null} /></div>;
}
