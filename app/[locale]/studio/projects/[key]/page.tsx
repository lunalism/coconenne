import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentDesk } from '@/components/studio-content-page';
import { StudioShell } from '@/components/studio-shell';
import { studioItems } from '@/lib/admin/content-server';
import { studioPath, studioProjectPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { str } from '@/lib/content/content';
import { builtInProjects, defaultContent, isBuiltInProject } from '@/lib/content/defaults';

export const metadata = { title: '관리자 · 프로젝트' };

export default async function StudioProject({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) notFound();
  const { supabase, access } = await requireAdmin(studioProjectPath(key)), read = await studioItems(supabase, 'project'), item = read.ok ? read.data.find((row) => row.key === key) : undefined;
  if (read.ok && !item && !isBuiltInProject(key)) notFound();
  const own = isBuiltInProject(key) ? builtInProjects[key] : null, base = defaultContent('project', key), content = item?.open_content ?? item?.content;
  const page = own?.page ?? (content?.shared.page_on === true ? `/projects/${own?.slug ?? key}` : '/projects');
  return <StudioShell title={str(content?.ko.name) || str(base.ko.name) || key} path={studioProjectPath(key)} access={access} description={<Link href={studioPath('projects')}>프로젝트 목록으로</Link>}>
    <ContentDesk supabase={supabase} kind="project" itemKey={key} base={base} previewPath={page} publicPath="/projects" />
  </StudioShell>;
}
