import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppDocument } from '@/components/app-document';
import { PendingButton } from '@/components/pending-button';
import { PolicyEditor } from '@/components/studio-policy-editor';
import { PolicyScheduleCancel } from '@/components/studio-policy-schedule';
import { StudioShell } from '@/components/studio-shell';
import { appSlots, kindName, type AppDocumentRow } from '@/lib/admin/apps';
import { studioApps, studioAppText } from '@/lib/admin/apps-server';
import { exactKst } from '@/lib/admin/list';
import { studioAppPath } from '@/lib/admin/paths';
import { noticeLabel, policyStatus, policyStatusLabel } from '@/lib/admin/policies';
import { appKinds, isAppSlug } from '@/lib/apps';
import { documentView } from '@/lib/apps/view';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import { parseContent } from '@/lib/policies/content';
import { policyLanguage } from '@/lib/policies/types';
import { moveAppDocument, publishAppDocument, saveAppDocument, startAppDocument } from '../../actions';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 앱 문서' };

export default async function StudioAppDocument({ params }: { params: Promise<{ app: string; id: string }> }) {
  const { app, id } = await params;
  if (!isAppSlug(app) || !isUuid(id) || id !== id.toLowerCase()) notFound();
  const path = studioAppPath(app, id), page = studioAppPath(app), { supabase, access } = await requireAdmin(path);
  const [{ data, error }, { apps }] = await Promise.all([supabase.rpc('studio_app_document', { p_id: id }), studioApps(supabase)]);
  if (error?.message?.includes('CN_POLICY_NOT_FOUND')) notFound();
  const doc = data as AppDocumentRow | null, content = parseContent(doc?.content), rows = apps?.find((item) => item.slug === app)?.documents ?? [];
  if (error || !doc || !content) throw new Error(`App document query failed: ${error?.code ?? 'content'}`);
  if (doc.app !== app) notFound();
  const now = new Date(), status = policyStatus(doc, now), slot = appSlots(rows, now).find((item) => item.kind === doc.kind && item.locale === doc.locale), last = [slot?.live, slot?.origin].find((row) => row && row.id !== id);
  const label = doc.origin_url ? '이전 주소의 시행본' : policyStatusLabel[status];
  return <StudioShell title={`${doc.info.name} · ${kindName[doc.kind]} · ${policyLanguage[doc.locale]}`} path={path} access={access} description={<>{label}{doc.version ? ` · 버전 ${doc.version}` : ''} · <Link href={page}>{doc.info.name} 관리</Link></>}>
    {doc.state === 'draft' || doc.state === 'review' ? <PolicyEditor key={id} app doc={{ ...doc, content }} before={await studioAppText(supabase, last?.id)} seller={null} listHref={page} previewHref={`${path}/preview`} compareHref={`${page}/compare/${doc.kind}${doc.locale === 'ja' ? '?with=ja' : ''}`}
      sources={rows.filter((row) => row.kind === doc.kind && row.locale === 'ko' && row.state !== 'archived' && !row.origin_url).map((row) => ({ id: row.id, label: row.version ? `버전 ${row.version} · ${row.effective_on} 시행` : '작성 중인 한국어' }))}
      actions={{ save: saveAppDocument, move: moveAppDocument, publish: publishAppDocument }} />
      : <div className={s.studioBody} data-policy-readonly={status}>
        <dl className={s.orderFacts}><div><dt>시행일</dt><dd>{doc.effective_on ?? '—'}</dd></div><div><dt>공개 시각</dt><dd>{doc.publish_at ? exactKst(doc.publish_at) : '—'}</dd></div><div><dt>개정 종류</dt><dd>{noticeLabel[doc.notice]}</dd></div><div><dt>바뀐 내용</dt><dd>{doc.change_note ?? '—'}</dd></div>
          {doc.origin_url && <div><dt>처음 공개한 주소</dt><dd>{doc.origin_url}</dd></div>}</dl>
        {status === 'scheduled' ? <PolicyScheduleCancel id={id} revision={doc.revision} cancel={moveAppDocument} /> : slot?.open ? <p className={s.meta}>이미 작성 중이거나 예약된 버전이 있습니다. 그 버전을 공개하거나 보관한 뒤 이 글로 다시 시작할 수 있습니다.</p>
          : <form action={startAppDocument}><input type="hidden" name="app" value={app} /><input type="hidden" name="kind" value={doc.kind} /><input type="hidden" name="locale" value={doc.locale} /><input type="hidden" name="from" value={id} /><PendingButton size="sm" variant="default" pendingLabel="만드는 중…">이 글로 새 초안 만들기</PendingButton></form>}
        <div className={s.card} lang={doc.locale}><AppDocument locale={doc.locale} links={new Set(appKinds)} view={documentView({ ...doc, content }, status)} /></div></div>}
  </StudioShell>;
}
