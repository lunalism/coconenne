import Link from 'next/link';
import { ContentDesk } from '@/components/studio-content-page';
import { StudioShell } from '@/components/studio-shell';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { defaultContent } from '@/lib/content/defaults';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 홈페이지' };

/** Studio → 홈페이지: texts and sections of the home page; notice, footer and links of every page. */
export default async function StudioHomePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const path = studioPath('home'), { supabase, access } = await requireAdmin(path), kind = (await searchParams).tab === 'site' ? 'site' : 'home';
  return <StudioShell title="홈페이지" path={path} access={access} description="메인 화면의 문구와 영역 순서를 고칩니다. 저장은 초안으로만 남고, ‘공개하기’를 눌러야 방문자에게 보입니다.">
    <nav aria-label="홈페이지 메뉴" className={s.settingsTabs}><ul><li><Link href={path} aria-current={kind === 'home' ? 'page' : undefined}>메인 화면</Link></li><li><Link href={`${path}?tab=site`} aria-current={kind === 'site' ? 'page' : undefined}>공지와 푸터</Link></li></ul></nav>
    <ContentDesk key={kind} supabase={supabase} kind={kind} itemKey="main" base={defaultContent(kind, 'main')} previewPath="/" publicPath="/" />
  </StudioShell>;
}
