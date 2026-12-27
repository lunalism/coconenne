import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PolicyEditor } from '@/components/studio-policy-editor';
import { PolicyArticle } from '@/components/policy-article';
import { PolicyScheduleCancel } from '@/components/studio-policy-schedule';
import { StudioShell } from '@/components/studio-shell';
import { exactKst } from '@/lib/admin/list';
import { studioPoliciesPath, studioPolicyPath } from '@/lib/admin/paths';
import { noticeLabel, policyStatus, policyStatusLabel, type PolicyDocument, type PolicyRow } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import { publicSeller } from '@/lib/commerce/seller';
import { parseContent, policyNames } from '@/lib/policies/content';
import { documentView } from '@/lib/policies/view';
import { movePolicy, publishPolicy, savePolicy } from '../actions';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 정책 문서' };

export default async function StudioPolicy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || id !== id.toLowerCase()) notFound();
  const path = studioPolicyPath(id);
  const { supabase, access } = await requireAdmin(path);
  const [{ data, error }, { data: list }, { data: settings }] = await Promise.all([supabase.rpc('studio_policy', { p_id: id }), supabase.rpc('studio_policies'), supabase.rpc('studio_seller_settings')]);
  if (error?.message?.includes('CN_POLICY_NOT_FOUND')) notFound();
  const doc = data as PolicyDocument | null, content = parseContent(doc?.content);
  if (error || !doc || !content || doc.locale === 'ja') throw new Error(`Policy query failed: ${error?.code ?? 'content'}`);
  const rows = (list ?? []) as PolicyRow[], now = new Date(), status = policyStatus(doc, now);
  const seller = settings ? publicSeller((settings as { values?: unknown }).values) : null;
  const live = rows.find((row) => row.slug === doc.slug && row.locale === doc.locale && row.in_force && row.id !== id);
  const before = live ? parseContent(((await supabase.rpc('studio_policy', { p_id: live.id })).data as PolicyDocument | null)?.content) : null;
  const language = doc.locale === 'ko' ? '한국어' : 'English';
  const editable = doc.state === 'draft' || doc.state === 'review';
  return <StudioShell title={`${policyNames[doc.slug]} · ${language}`} path={path} access={access} description={<>{policyStatusLabel[status]}{doc.version ? ` · 버전 ${doc.version}` : ''} · <Link href={studioPoliciesPath}>정책 목록</Link></>}>
    {editable ? <PolicyEditor key={id} doc={{ ...doc, content }} before={before} seller={seller} listHref={studioPoliciesPath} previewHref={`${path}/preview`} compareHref={`${studioPoliciesPath}/compare/${doc.slug}`}
      sources={rows.filter((row) => row.slug === doc.slug && row.locale === 'ko' && row.version).map((row) => ({ id: row.id, label: `버전 ${row.version} · ${row.effective_on} 시행` }))}
      actions={{ save: savePolicy, move: movePolicy, publish: publishPolicy }} />
      : <div className={s.studioBody} data-policy-readonly={status}>
        <dl className={s.orderFacts}>
          <div><dt>시행일</dt><dd>{doc.effective_on ?? '—'}</dd></div><div><dt>공개 시각</dt><dd>{doc.publish_at ? exactKst(doc.publish_at) : '—'}</dd></div>
          <div><dt>개정 종류</dt><dd>{noticeLabel[doc.notice]}</dd></div><div><dt>바뀐 내용</dt><dd>{doc.change_note ?? '—'}</dd></div></dl>
        {status === 'scheduled' && <PolicyScheduleCancel id={id} revision={doc.revision} cancel={movePolicy} />}
        <div className={s.card}><PolicyArticle slug={doc.slug} locale={doc.locale} seller={seller} view={documentView({ ...doc, content }, status)} /></div></div>}
  </StudioShell>;
}
