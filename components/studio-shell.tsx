import Link from 'next/link';
import type { ReactNode } from 'react';
import { StudioFrame } from '@/components/studio-frame';
import { StudioDevice } from '@/components/studio-visit-device';
import { SignOut } from '@/components/sign-out';
import { settingsNavFor, studioNavFor, studioBase } from '@/lib/admin/paths';
import { studioMenu } from '@/lib/admin/studio-menu';
import { siteEnvironment } from '@/lib/site/environment';
import { hasOrders } from '@/lib/admin/site-server';
import type { StudioAccess } from '@/lib/auth/session';
import { salesMode, switchedOn } from '@/lib/site/switches';
import s from '@/app/site.module.css';

/** Which site these changes reach, in words and not by a colour alone. */
const placeOf = (): { word: string; tone: 'live' | 'test' | 'local' } => { const { stage, service } = siteEnvironment(); return service ? { word: '운영', tone: 'live' } : stage === 'local' ? { word: '로컬 시험', tone: 'local' } : { word: '시험', tone: 'test' }; };

/**
 * Dashboard frame for every authenticated Studio page (not the /studio/mfa step, which keeps the
 * login page's centred frame): a sidebar on wide screens, a compact disclosure menu on narrow ones,
 * a compact heading, the page's error line and the unapproved-factor warning.
 * It authorizes nothing: callers must already have passed requireAdmin(). The local synthetic
 * review copy passes base="/demo/studio" and no access.
 */
export async function StudioShell({ title, description, path, access, problem, base = studioBase, badge, bare = false, children }: {
  title: string; description?: ReactNode; path: string; access?: StudioAccess; problem?: string;
  base?: string; badge?: string; /** The page brings its own heading. */ bare?: boolean; children: ReactNode;
}) {
  const mode = salesMode(), shop = switchedOn('shop_studio'), all = studioNavFor(base, mode, shop);
  // Earlier orders have their own group, for as long as there are any (or while that cannot be told).
  const earlier = all.filter((item) => item.earlier), nav = all.filter((item) => !item.earlier);
  const showEarlier = earlier.length > 0 && (!access || await hasOrders());
  const current = all.find((item) => item.current(path));
  const list = (items: typeof all) => <ul>{items.map((item) => <li key={item.href}>
    <Link href={item.href} prefetch={false} aria-current={item.current(path) ? 'page' : undefined}>{item.name}</Link>
  </li>)}</ul>;
  const links = <>{list(nav)}{showEarlier && <div className={s.studioNavGroup} role="group" aria-label="기존 구매 관리"><p className={s.studioSideLabel}>기존 구매 관리</p>{list(earlier)}</div>}</>;
  const signOut = access ? <SignOut size="xs" /> : null;
  const main = <div className={s.studioMain}>
      {access && <StudioDevice />}
      {!bare && <header className={s.studioHead}>
        <h1>{title}{badge && <span className={s.badge}>{badge}</span>}</h1>
        {description && <p className={s.studioLede}>{description}</p>}
      </header>}
      {problem && <p className={s.note} role="alert">{problem}</p>}
      {!!access?.unapproved_factors && <p className={s.note} role="alert">
        이 계정에 이 화면에서 승인하지 않은 인증 요소가 {access.unapproved_factors}개 있습니다. 직접 등록하지 않았다면 즉시 운영 설정에서 제거하세요. 해당 요소로는 운영 화면에 들어올 수 없습니다.
      </p>}
      {path.startsWith(`${base}/settings/`) && <nav aria-label="설정 메뉴" className={s.settingsTabs}><ul>
        {settingsNavFor(base, mode, shop).map((item) => <li key={item.href}>
          <Link href={item.href} prefetch={false} aria-current={item.href === path || path.startsWith(`${item.href}/`) ? 'page' : undefined}>{item.name}</Link></li>)}
      </ul></nav>}
      {children}
    </div>;
  // The new Studio. The preserved own shop and its local review copy keep the frame below.
  if (base === studioBase && mode === 'external') return <StudioFrame menu={studioMenu(shop).filter((entry) => !entry.earlier || showEarlier)} path={path} title={title} place={placeOf()} end={signOut}>{main}</StudioFrame>;
  return <div className={s.studio}>
    <aside className={s.studioSide}>
      <p className={s.studioSideLabel}>운영{badge ? ` · ${badge}` : ''}</p>
      <nav aria-label="운영 메뉴" className={s.studioNav}>{links}</nav>
      {signOut && <div className={s.studioSideEnd}>{signOut}</div>}
    </aside>
    {/* key: a new page starts with the menu closed. */}
    <details className={s.studioMenu} key={path}>
      <summary>운영 메뉴<span className={s.menuCurrent}>{current?.name ?? title}</span></summary>
      <nav aria-label="운영 메뉴" className={s.studioNav}>{links}</nav>
      {signOut && <div className={s.studioSideEnd}>{signOut}</div>}
    </details>
    {main}
  </div>;
}
