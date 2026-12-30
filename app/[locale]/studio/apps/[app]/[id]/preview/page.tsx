import { notFound } from 'next/navigation';
import { AppDocument } from '@/components/app-document';
import type { AppDocumentRow } from '@/lib/admin/apps';
import { studioAppPath } from '@/lib/admin/paths';
import { policyStatus } from '@/lib/admin/policies';
import { appKinds, isAppSlug } from '@/lib/apps';
import { documentView } from '@/lib/apps/view';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import { parseContent } from '@/lib/policies/content';

export const metadata = { title: '앱 문서 미리보기', robots: { index: false, follow: false } };

/** The saved text of one version exactly as the visitor page prints it. Operators only; nothing here publishes. */
export default async function AppDocumentPreview({ params }: { params: Promise<{ app: string; id: string }> }) {
  const { app, id } = await params;
  if (!isAppSlug(app) || !isUuid(id) || id !== id.toLowerCase()) notFound();
  const { supabase } = await requireAdmin(studioAppPath(app, id)), { data, error } = await supabase.rpc('studio_app_document', { p_id: id });
  const doc = data as AppDocumentRow | null, content = parseContent(doc?.content);
  if (error || !doc || !content || doc.app !== app) notFound();
  return <div lang={doc.locale} data-policy-preview><AppDocument locale={doc.locale} links={new Set(appKinds)} view={documentView({ ...doc, content }, policyStatus(doc))} /></div>;
}
