import { notFound } from 'next/navigation';
import { JapanLegalArticle } from '@/components/japan-legal';
import { PolicyArticle } from '@/components/policy-article';
import { studioPolicyPath } from '@/lib/admin/paths';
import { policyStatus, type PolicyDocument } from '@/lib/admin/policies';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { parseContent } from '@/lib/policies/content';
import { documentView } from '@/lib/policies/view';

export const metadata = { title: '정책 미리보기', robots: { index: false, follow: false } };

/** The saved text of one version exactly as the visitor page prints it. Operators only; nothing here publishes. */
export default async function PolicyPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || id !== id.toLowerCase()) notFound();
  const { supabase } = await requireAdmin(studioPolicyPath(id));
  const [{ data, error }, seller] = await Promise.all([supabase.rpc('studio_policy', { p_id: id }), sellerInfo()]);
  const doc = data as PolicyDocument | null, content = parseContent(doc?.content);
  if (error || !doc || !content) notFound();
  if (doc.slug === 'legal') return <JapanLegalArticle draft={!doc.in_force} seller={seller.known ? seller.values : null} pending={seller.known ? seller.pending : []} view={documentView({ ...doc, content }, policyStatus(doc))} />;
  return <div lang={doc.locale} data-policy-preview><PolicyArticle slug={doc.slug} locale={doc.locale} seller={seller.known ? seller.values : null} pending={seller.known ? seller.pending : []} view={documentView({ ...doc, content }, policyStatus(doc))} /></div>;
}
