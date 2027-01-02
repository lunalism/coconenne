import { JapanLegalArticle } from '@/components/japan-legal';
import { LegalView } from '@/components/studio-legal';
import { StudioShell } from '@/components/studio-shell';
import { auditLabel, auditWho } from '@/lib/admin/audit';
import { languageStates } from '@/lib/admin/languages';
import { studioBase, studioLegalPath } from '@/lib/admin/paths';
import { policyText } from '@/lib/admin/policy-desk-server';
import type { LegalState } from '@/lib/admin/policy-release';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { publicSeller } from '@/lib/commerce/seller';
import { identityChanges, parseContent } from '@/lib/policies/content';
import { japanLegalText } from '@/lib/policies/japan';
import { saveLegalDisplay, startLegal } from './actions';

export const metadata = { title: '관리자 · 일본 법정표시' };

export default async function StudioLegal({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access, viewer } = await requireAdmin(studioLegalPath);
  const [{ data, error }, query, details, languages, log] = await Promise.all([supabase.rpc('studio_legal'), searchParams, supabase.rpc('studio_seller_settings'), supabase.rpc('studio_storefront_locales'),
    supabase.from('audit_events').select('id, occurred_at, kind, actor').or('kind.in.(legal_display_updated,legal_published_with_release),detail->>policy.eq.legal').order('id', { ascending: false }).limit(10).overrideTypes<{ id: number; occurred_at: string; kind: string; actor: string | null }[], { merge: false }>()]);
  const state = error ? null : data as LegalState, seller = details.error || !details.data ? null : publicSeller((details.data as { values?: unknown }).values), row = state?.rows.find(({ id }) => id === state.in_force);
  const live = row ? await policyText(supabase, row.id) : null, draft = state?.open ? parseContent(state.open.content) : null, shown = draft ?? live ?? japanLegalText;
  const facts = { seller, language: languageStates(languages.data, !!languages.error).ja, live, draft, identity: seller && row?.identity ? identityChanges(seller, row.identity.values) : [],
    events: log.error ? null : log.data.map((one) => ({ id: one.id, at: one.occurred_at, label: auditLabel(one.kind), by: auditWho(one.actor, viewer.id) })),
    preview: state && <JapanLegalArticle draft={!live || !!draft} seller={seller} view={{ source: 'built-in', version: '–', status: 'draft', effective: null, modified: '2027-01-02', content: shown, identity: null, history: [], upcoming: null }} /> };
  return <StudioShell title="일본 법정표시" path={studioLegalPath} access={access} problem={errorMessage(query.error)} description="일본어 화면의 특정상거래법 표시를 쓰고, 공개하고, 숨깁니다.">
    <LegalView base={studioBase} now={new Date()} saved={query.saved} state={state} code={error?.code} start={startLegal} display={saveLegalDisplay} facts={facts} />
  </StudioShell>;
}
