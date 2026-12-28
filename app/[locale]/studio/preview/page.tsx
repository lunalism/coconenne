import { cookies } from 'next/headers';
import { startPreview } from '@/app/[locale]/studio/content-actions';
import { PreviewFrame } from '@/components/studio-preview';
import { StudioShell } from '@/components/studio-shell';
import { studioPath, studioPreviewPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { draftCookie } from '@/lib/cache/routes';

export const metadata = { title: '관리자 · 초안 미리보기' };
/** The site's own pages with the drafts in them, in a frame of the chosen width. Only this browser, only for an hour. */
export default async function StudioPreview({ searchParams }: { searchParams: Promise<{ path?: string }> }) {
  const { access } = await requireAdmin(studioPreviewPath), asked = (await searchParams).path ?? '/', path = /^\/(?!studio|api)[a-z0-9/_-]*$/i.test(asked) && !asked.startsWith('//') ? asked : '/', on = (await cookies()).has(draftCookie);
  return <StudioShell title="초안 미리보기" path={studioPath('home')} access={access} description="저장한 초안을 실제 화면 그대로 봅니다. 방문자에게는 보이지 않습니다.">
    {on ? <PreviewFrame path={path} /> : <form action={startPreview.bind(null, path)}><p>미리보기가 끝났습니다.</p><button type="submit" style={{ minHeight: 44, padding: '0 18px', font: 'inherit' }}>미리보기 켜기</button></form>}
  </StudioShell>;
}
