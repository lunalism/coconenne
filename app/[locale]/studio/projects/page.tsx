import { newProject } from '@/app/[locale]/studio/content-actions';
import { ProjectsBoard, type BoardRow } from '@/components/studio-projects';
import { StudioShell } from '@/components/studio-shell';
import { filled, itemStatus } from '@/lib/admin/content';
import { studioItems, unread } from '@/lib/admin/content-server';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { str } from '@/lib/content/content';
import { builtInProjects, defaultContent, isBuiltInProject } from '@/lib/content/defaults';
import { fieldsOf, projectStates } from '@/lib/content/fields';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 프로젝트' };

export default async function StudioProjects({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const path = studioPath('projects'), { supabase, access } = await requireAdmin(path), [{ error }, read] = await Promise.all([searchParams, studioItems(supabase, 'project')]);
  const stored = new Map(read.ok ? read.data.map((item) => [item.key, item]) : []), keys = [...new Set([...Object.keys(builtInProjects), ...stored.keys()])];
  const rows: BoardRow[] = keys.map((key, place) => {
    const item = stored.get(key), v = filled(fieldsOf('project'), defaultContent('project', key), item?.open_content ?? item?.content), own = isBuiltInProject(key) ? builtInProjects[key] : null, placed = typeof item?.sort === 'number';
    return { key, name: str(v.ko.name) || key, state: projectStates.find((state) => state.value === v.shared.status)?.label ?? '', status: itemStatus(item), archived: item?.shown === 'archived', revision: item?.revision ?? 0, at: item?.sort ?? 100000 + place,
      onHome: own && !placed ? own.onHome : item?.on_home === true, onList: own && !placed ? true : item?.on_list !== false };
  }).sort((a, b) => a.at - b.at);
  return <StudioShell title="프로젝트" path={path} access={access} problem={errorMessage(error)} description="새 프로젝트는 초안으로 시작하며 공개하기 전에는 어디에도 보이지 않습니다. GitHub 저장소를 자동으로 가져오지 않습니다.">
    {!read.ok ? <p className={s.note} role="alert">{unread(read.code)}</p> : <>
      <ProjectsBoard rows={rows} />
      <section className={s.card}><h2>새 프로젝트</h2><form action={newProject} className={s.stack}>
        <label>프로젝트 이름<br /><input name="name" required maxLength={60} style={{ font: 'inherit', fontSize: 16, padding: 8, width: '100%' }} /></label>
        <label>주소에 쓸 영문 이름 (소문자, 숫자, -)<br /><input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,59}" autoCapitalize="none" autoCorrect="off" placeholder="my-project" style={{ font: 'inherit', fontSize: 16, padding: 8, width: '100%' }} /></label>
        <p className={s.meta}>주소는 나중에 바꿀 수 없습니다. 예: coconenne.net/projects/my-project</p><button type="submit" style={{ minHeight: 44, padding: '0 18px', font: 'inherit' }}>초안 만들기</button></form></section></>}
  </StudioShell>;
}
