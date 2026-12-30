import { AppList } from '@/components/studio-apps';
import { StudioShell } from '@/components/studio-shell';
import { studioApps } from '@/lib/admin/apps-server';
import { studioBase, studioPath } from '@/lib/admin/paths';
import { builtInApps } from '@/lib/apps';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { importApp, saveApp } from './actions';

export const metadata = { title: '관리자 · 앱' };

export default async function StudioApps({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const path = studioPath('apps'), { supabase, access } = await requireAdmin(path), [{ apps, code }, { error }] = await Promise.all([studioApps(supabase), searchParams]);
  const waiting = Object.values(builtInApps).filter(({ slug }) => !apps?.some((app) => app.slug === slug && app.documents.length > 0)).map(({ slug, info }) => ({ slug, name: info.name }));
  return <StudioShell title="앱" path={path} access={access} problem={errorMessage(error)} description="앱의 기본 정보와 지원·정책 문서를 쓰고 공개합니다."><AppList apps={apps} code={code} base={studioBase} waiting={waiting} create={saveApp.bind(null, '', 0)} bring={importApp} /></StudioShell>;
}
