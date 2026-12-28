import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JapanLegalArticle } from '@/components/japan-legal';
import { operatorPreview } from '@/lib/auth/session';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { currentLocale } from '@/lib/i18n/server';
import { japanLegalText, japanLegalTitle } from '@/lib/policies/japan';
import { legalPage } from '@/lib/policies/legal-server';
import { draftsShown } from '@/lib/site/environment';

export const metadata: Metadata = { title: japanLegalTitle, robots: { index: false, follow: false } };

/**
 * 特定商取引法に基づく表記, Japanese only and apart from the twelve policies. Written, published and shown in Studio → 설정 → 일본 법정표시
 * (migration 30). Until it is shown there, only a signed-in operator or a review copy that shows drafts sees the starting text;
 * everybody else gets the ordinary 404 and nothing links to it.
 */
export default async function JapanLegal() {
  if (await currentLocale() !== 'ja') notFound();
  const published = await legalPage();
  if (!published && !(draftsShown() || await operatorPreview())) notFound();
  const info = await sellerInfo();
  return <JapanLegalArticle draft={!published} seller={info.known ? info.values : null} pending={info.known ? info.pending : []}
    view={published ?? { source: 'built-in', version: '–', status: 'draft', effective: null, modified: '2026-12-28', content: japanLegalText, identity: null, history: [], upcoming: null }} />;
}
