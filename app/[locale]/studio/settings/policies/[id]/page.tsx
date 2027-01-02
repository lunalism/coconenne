import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PolicyEditor } from '@/components/studio-policy-editor';
import { PolicyArticle } from '@/components/policy-article';
import { PolicyScheduleCancel } from '@/components/studio-policy-schedule';
import { PendingButton } from '@/components/pending-button';
import { StudioShell } from '@/components/studio-shell';
import { exactKst } from '@/lib/admin/list';
import { studioLegalPath, studioPoliciesPath, studioPolicyPath } from '@/lib/admin/paths';
import { noticeLabel, policyStatus, policyStatusLabel, translationReview, type PolicyDocument, type PolicyRow } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import { publicSeller } from '@/lib/commerce/seller';
import { parseContent, policyNames } from '@/lib/policies/content';
import { policyLanguage } from '@/lib/policies/types';
import { documentView } from '@/lib/policies/view';
import { startLegal } from '../../legal/actions';
import { movePolicy, publishPolicy, savePolicy, startPolicy } from '../actions';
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
  if (error || !doc || !content) throw new Error(`Policy query failed: ${error?.code ?? 'content'}`);
  const rows = (list ?? []) as PolicyRow[], now = new Date(), status = policyStatus(doc, now);
  const seller = settings ? publicSeller((settings as { values?: unknown }).values) : null;
  const live = rows.find((row) => row.slug === doc.slug && row.locale === doc.locale && row.in_force && row.id !== id);
  const before = live ? parseContent(((await supabase.rpc('studio_policy', { p_id: live.id })).data as PolicyDocument | null)?.content) : null;
  const language = policyLanguage[doc.locale], legal = doc.slug === 'legal', listPath = legal ? studioLegalPath : studioPoliciesPath;
  const editable = doc.state === 'draft' || doc.state === 'review';
  // An earlier version comes back as the start of a new draft; the published one is never changed.
  const writing = rows.some((row) => row.slug === doc.slug && row.locale === doc.locale && ['draft', 'review', 'scheduled'].includes(row.state) && row.id !== id);
  const korean = rows.filter((row) => row.slug === doc.slug && row.locale === 'ko' && (row.version || row.state === 'draft' || row.state === 'review')), draft = korean.find((row) => !row.version);
  // A Korean draft saved after this text was compared with it was not read by anybody: the mark is taken back until the operator sets it again.
  const again = !legal && doc.locale !== 'ko' && translationReview(doc, korean.find((row) => row.id === doc.source_id) ?? null, rows).state === 'changed';
  return <StudioShell title={`${policyNames[doc.slug]} · ${language}`} path={path} access={access} description={<>{policyStatusLabel[status]}{doc.version ? ` · 버전 ${doc.version}` : ''} · <Link href={listPath}>{legal ? '일본 법정표시' : '정책 목록'}</Link></>}>
    {editable ? <PolicyEditor key={id} doc={{ ...doc, content, source_id: again ? null : doc.source_id }} compareAgain={again} before={before} seller={seller} listHref={listPath} previewHref={`${path}/preview`} compareHref={legal ? null : `${studioPoliciesPath}/compare/${doc.slug}?with=${doc.locale}&b=${id}`}
      sources={[...(draft ? [draft] : []), ...korean.filter((row) => row.version)].map((row) => (row.version ? { id: row.id, label: `버전 ${row.version} · ${row.effective_on} 시행` } : { id: row.id, label: `작성 중인 초안 · ${exactKst(row.updated_at)} 저장`, seen: row.updated_at }))}
      actions={{ save: savePolicy, move: movePolicy, publish: publishPolicy }} />
      : <div className={s.studioBody} data-policy-readonly={status}>
        <dl className={s.orderFacts}>
          <div><dt>시행일</dt><dd>{doc.effective_on ?? '—'}</dd></div><div><dt>공개 시각</dt><dd>{doc.publish_at ? exactKst(doc.publish_at) : '—'}</dd></div>
          <div><dt>개정 종류</dt><dd>{noticeLabel[doc.notice]}</dd></div><div><dt>바뀐 내용</dt><dd>{doc.change_note ?? '—'}</dd></div></dl>
        {status === 'scheduled' ? <PolicyScheduleCancel id={id} revision={doc.revision} cancel={movePolicy} />
          : writing ? <p className={s.meta}>이미 작성 중이거나 예약된 버전이 있습니다. 그 버전을 공개하거나 보관한 뒤 이 글로 다시 시작할 수 있습니다.</p>
          : <form action={legal ? startLegal : startPolicy}><input type="hidden" name="slug" value={doc.slug} /><input type="hidden" name="locale" value={doc.locale} /><input type="hidden" name="from" value={id} />
            <PendingButton size="sm" variant="default" pendingLabel="만드는 중…">이 글로 새 초안 만들기</PendingButton></form>}
        <div className={s.card}><PolicyArticle slug={doc.slug} locale={doc.locale} seller={seller} view={documentView({ ...doc, content }, status)} /></div></div>}
  </StudioShell>;
}
