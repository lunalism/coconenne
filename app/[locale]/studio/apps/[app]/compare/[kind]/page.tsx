import { notFound } from 'next/navigation';
import { PolicyCompare } from '@/components/studio-policies';
import { StudioShell } from '@/components/studio-shell';
import { appSlots, kindName } from '@/lib/admin/apps';
import { studioApps, studioAppText } from '@/lib/admin/apps-server';
import { studioAppPath, studioBase } from '@/lib/admin/paths';
import { policyStatus, policyStatusLabel } from '@/lib/admin/policies';
import { isAppKind, isAppSlug } from '@/lib/apps';
import { requireAdmin } from '@/lib/auth/session';
import { policyLanguage, type PolicyLocale } from '@/lib/policies/types';

export const metadata = { title: '관리자 · 앱 문서 비교' };

/** The newest Korean text and one translation of one document: what is being written, else what applies. */
export default async function StudioAppCompare({ params, searchParams }: { params: Promise<{ app: string; kind: string }>; searchParams: Promise<{ with?: string }> }) {
  const { app: slug, kind } = await params, locale = (await searchParams).with === 'ja' ? 'ja' : 'en';
  if (!isAppSlug(slug) || !isAppKind(kind)) notFound();
  const page = studioAppPath(slug), { supabase, access } = await requireAdmin(page), app = (await studioApps(supabase)).apps?.find((item) => item.slug === slug);
  if (!app) notFound();
  const slots = appSlots(app.documents);
  const read = async (locale: PolicyLocale) => { const slot = slots.find((item) => item.kind === kind && item.locale === locale), row = slot?.open ?? slot?.waiting ?? slot?.live, text = await studioAppText(supabase, row?.id);
    return row && text ? { text, label: `${policyStatusLabel[policyStatus(row)]}${row.version ? ` · 버전 ${row.version}` : ''}` } : null; };
  const [ko, other] = await Promise.all([read('ko'), read(locale)]);
  return <StudioShell title={`${app.info.name} · ${kindName[kind]} · 한국어·${policyLanguage[locale]} 비교`} path={page} access={access}><PolicyCompare slug={`${slug}-${kind}`} ko={ko} locale={locale} other={other} base={studioBase} back={{ href: page, label: `${app.info.name} 관리로` }} /></StudioShell>;
}
