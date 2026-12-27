import { notFound } from 'next/navigation';
import { PolicyCompare } from '@/components/studio-policies';
import { StudioShell } from '@/components/studio-shell';
import { studioBase, studioPoliciesPath } from '@/lib/admin/paths';
import { policySlots, policyStatus, policyStatusLabel, type PolicyDocument, type PolicyRow } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { policySlugs } from '@/lib/policies';
import { parseContent, policyNames } from '@/lib/policies/content';

export const metadata = { title: '관리자 · 정책 비교' };

/** The newest Korean and English text of one policy: what is being written, else what applies. */
export default async function StudioPolicyCompare({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, found = policySlugs.find((item) => item === slug);
  if (!found) notFound();
  const { supabase, access } = await requireAdmin(studioPoliciesPath);
  const { data, error } = await supabase.rpc('studio_policies');
  if (error) throw new Error(`Policy query failed: ${error.code ?? 'unknown'}`);
  const slots = policySlots(data as PolicyRow[]);
  const read = async (locale: 'ko' | 'en') => {
    const slot = slots.find((item) => item.slug === found && item.locale === locale), row = slot?.open ?? slot?.waiting ?? slot?.live;
    const text = row && parseContent(((await supabase.rpc('studio_policy', { p_id: row.id })).data as PolicyDocument | null)?.content);
    return row && text ? { text, label: `${policyStatusLabel[policyStatus(row)]}${row.version ? ` · 버전 ${row.version}` : ''}` } : null;
  };
  const [ko, en] = await Promise.all([read('ko'), read('en')]);
  return <StudioShell title={`${policyNames[found]} · 한국어·영어 비교`} path={`${studioPoliciesPath}/compare`} access={access}><PolicyCompare slug={found} ko={ko} en={en} base={studioBase} /></StudioShell>;
}
