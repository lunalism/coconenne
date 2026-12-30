import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppView } from '@/components/studio-apps';
import { StudioShell } from '@/components/studio-shell';
import { appSlots, textProblems } from '@/lib/admin/apps';
import { studioApps, studioAppText } from '@/lib/admin/apps-server';
import { studioAppPath, studioBase, studioPath } from '@/lib/admin/paths';
import { isAppSlug } from '@/lib/apps';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { publishTogether, saveApp, showApp, startAppDocument } from '../actions';

export const metadata = { title: '관리자 · 앱 관리' };

export default async function StudioApp({ params, searchParams }: { params: Promise<{ app: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { app: slug } = await params;
  if (!isAppSlug(slug)) notFound();
  const path = studioAppPath(slug), { supabase, access } = await requireAdmin(path), [{ apps, code }, query] = await Promise.all([studioApps(supabase), searchParams]);
  if (!apps) throw new Error(`App query failed: ${code ?? 'unknown'}`);
  const app = apps.find((item) => item.slug === slug);
  if (!app) notFound();
  const now = new Date(), open = appSlots(app.documents, now).filter((slot) => slot.open), texts = new Map(await Promise.all(open.map(async (slot) => [`${slot.kind}-${slot.locale}`, await studioAppText(supabase, slot.open!.id)] as const)));
  const problems = Object.fromEntries(open.map((slot) => { const text = texts.get(`${slot.kind}-${slot.locale}`); return [slot.open!.id, text ? textProblems(text, slug, slot.locale === 'ko' ? null : texts.get(`${slot.kind}-ko`) ?? null) : ['글을 읽지 못했습니다.']]; }));
  return <StudioShell title={app.info.name} path={path} access={access} problem={errorMessage(query.error)} description={<Link href={studioPath('apps')}>앱 목록</Link>}>
    <AppView app={app} base={studioBase} now={now} saved={query.saved} problems={problems} actions={{ save: saveApp.bind(null, slug, app.revision), start: startAppDocument, together: publishTogether.bind(null, slug), show: showApp.bind(null, slug, !app.shown) }} />
  </StudioShell>;
}
