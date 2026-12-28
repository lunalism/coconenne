import { notFound } from 'next/navigation';
import { PolicyCompare } from '@/components/studio-policies';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath } from '@/lib/admin/paths';
import { policySlots, policyStatus, policyStatusLabel, type PolicyDocument, type PolicyRow } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { policySlugs, type PolicyLocale } from '@/lib/policies';
import { policyLanguage } from '@/lib/policies/types';
import { parseContent, policyNames } from '@/lib/policies/content';

export const metadata = { title: '관리자 · 정책 비교' };

/** The newest Korean text and one translation of one policy: what is being written, else what applies. */
export default async function StudioPolicyCompare({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ with?: string }> }) {
  const { slug } = await params, locale = (await searchParams).with === 'ja' ? 'ja' : 'en', found = policySlugs.find((item) => item === slug);
  if (!found) notFound();
  const { supabase, access } = await requireAdmin(studioPoliciesPath);
  const { data, error } = await supabase.rpc('studio_policies');
  if (error) throw new Error(`Policy query failed: ${error.code ?? 'unknown'}`);
  const slots = policySlots(data as PolicyRow[]);
  const read = async (locale: PolicyLocale) => {
    const slot = slots.find((item) => item.slug === found && item.locale === locale), row = slot?.open ?? slot?.waiting ?? slot?.live;
    const text = row && parseContent(((await supabase.rpc('studio_policy', { p_id: row.id })).data as PolicyDocument | null)?.content);
    return row && text ? { text, label: `${policyStatusLabel[policyStatus(row)]}${row.version ? ` · 버전 ${row.version}` : ''}` } : null;
  };
  const [ko, other] = await Promise.all([read('ko'), read(locale)]);
  return <StudioShell title={`${policyNames[found]} · 한국어·${policyLanguage[locale]} 비교`} path={`${studioPoliciesPath}/compare`} access={access}><PolicyCompare slug={found} ko={ko} locale={locale} other={other} base={studioBase} /></StudioShell>;
}
