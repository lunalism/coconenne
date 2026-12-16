import { notFound } from 'next/navigation';
import { BatchManager } from '@/components/studio-batch';
import { StudioShell } from '@/components/studio-shell';
import { studioCategories } from '@/lib/admin/categories';
import type { ItemState } from '@/lib/admin/batch';
import type { StudioDiary } from '@/lib/admin/series';
import { requireAdmin } from '@/lib/auth/session';
import { isUuid } from '@/lib/commerce/labels';
import s from '@/app/site.module.css';

export const metadata = { title: '관리자 · 등록 묶음' };

type Row = StudioDiary & { product_categories: { code: string } | { code: string }[] | null };

/**
 * One bulk-registration batch (DEC-070): what was registered, what is left (from the server's records), resuming
 * with files chosen again, then prices, series and publication as separate explicit actions. Same gate as every
 * studio page; every change re-checks in SQL.
 */
export default async function BatchPage({ params }: { params: Promise<{ batch: string }> }) {
  const { batch } = await params;
  if (!isUuid(batch) || batch !== batch.toLowerCase()) notFound();
  const path = `/studio/products/bulk/${batch}`;
  const { access, supabase } = await requireAdmin(path);
  const [{ data: record }, state, categories, products, notices, accounts] = await Promise.all([
    supabase.from('import_batches').select('id, label, state, holder, lease_until, created_at, updated_at').eq('id', batch)
      .maybeSingle<{ id: string; label: string; state: string; holder: string | null; lease_until: string | null; created_at: string; updated_at: string }>(),
    supabase.rpc('studio_import_state', { p_batch: batch }),
    studioCategories(supabase),
    supabase.from('products').select('slug, title, status, price_krw, series, duration_months, dated, year_from, year_to, colour, product_categories(code)'),
    supabase.from('consent_documents').select('kind, status').eq('status', 'active'),
    supabase.rpc('studio_payment_accounts'),
  ]);
  if (!record) notFound();
  const diaryCodes = new Set(categories.ok ? categories.rows.filter((item) => item.kind === 'diary').map((item) => item.code) : []);
  const diaries = ((products.data ?? []) as Row[]).filter(({ product_categories: embedded }) =>
    diaryCodes.has((Array.isArray(embedded) ? embedded[0]?.code : embedded?.code) ?? '')).map(({ product_categories: _embedded, ...product }) => product);
  const active = new Set(((notices.data ?? []) as { kind: string }[]).map((row) => row.kind));
  const accountReady = Array.isArray(accounts.data) && (accounts.data as { status: string }[]).some((row) => row.status === 'active');
  const leased = !!record.holder && !!record.lease_until && Date.parse(record.lease_until) > Date.now();
  return <StudioShell title="등록 묶음" path={path} access={access}
    description="여러 상품 등록 한 번의 기록과 등록 뒤 관리입니다.">
    {state.error ? <p className={s.note} role="alert">묶음 상태를 불러오지 못했습니다. 아무것도 바꾸지 않았습니다.</p>
      : <BatchManager batch={{ id: record.id, label: record.label, state: record.state, leased, createdAt: record.created_at }}
        items={(state.data ?? []) as ItemState[]} diaries={diaries}
        readiness={{ purchaseNotice: active.has('purchase'), downloadNotice: active.has('download'), account: accountReady }} />}
  </StudioShell>;
}
