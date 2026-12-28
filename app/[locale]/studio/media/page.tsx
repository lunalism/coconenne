import { MediaLibrary } from '@/components/studio-media';
import { StudioShell } from '@/components/studio-shell';
import { studioMedia, unread } from '@/lib/admin/content-server';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 미디어' };
export default async function StudioMediaPage() {
  const path = studioPath('media'), { supabase, access } = await requireAdmin(path), read = await studioMedia(supabase);
  return <StudioShell title="미디어" path={path} access={access} description="사이트에 쓰는 그림과 영상입니다. 판매용 PDF와는 따로 보관합니다. 파일은 덮어쓰거나 지우지 않고, 쓰지 않는 것은 보관합니다.">
    {read.ok ? <MediaLibrary start={read.data} /> : <p className={s.note} role="alert">{unread(read.code)}</p>}</StudioShell>;
}
