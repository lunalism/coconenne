import { notFound } from 'next/navigation';
import { confirmPayment, setProductPrice, setProductStatus, verifyAsset } from '@/app/studio/actions';
import { updateProduct } from '@/app/studio/products/actions';
import { Suspense } from 'react';
import { StudioShell } from '@/components/studio-shell';
import { StudioSkeleton } from '@/components/studio-skeleton';
import {
  AuditView, DownloadsView, href, OrdersView, parseProductFilter, ProductsView, SummaryView, type ProductDetail,
  type AttemptListRow, type AuditListRow, type List, type Metrics, type OrderListRow,
} from '@/components/studio-views';
import { auditKinds } from '@/lib/admin/audit';
import { expiryStatus } from '@/lib/admin/expiry';
import type { StudioMetrics } from '@/lib/admin/metrics';
import { productListQuery, studioOrderPath, studioPath, studioSections } from '@/lib/admin/paths';
import { lastPage, pageRows, parsePage, parseSort } from '@/lib/admin/list';
import { parseRange, rangeQuery } from '@/lib/admin/range';
import { analyticsStatus, visitorAnalytics } from '@/lib/analytics/server';
import { AnalyticsStatusView, VisitorCountries, VisitorsView } from '@/components/studio-visitors';
import { requireAdmin } from '@/lib/auth/session';
import { studioCategories } from '@/lib/admin/categories';
import { siteOrigin, supabaseConfig } from '@/lib/supabase/config';
import { errorMessage } from '@/lib/commerce/errors';
import { attemptStateLabel } from '@/lib/commerce/labels';
import { orderStatus } from '@/lib/labels';

// Verifying a large private PDF streams it through SHA-256 inside this route's
// server action; keep it well inside Vercel's duration limit (Hobby max 300 s).
export const maxDuration = 300;

const descriptions: Record<string, string> = {
  '': '지금 처리할 일과 선택 기간의 입금 확인·주문·다운로드.',
  orders: '입금 확인은 실제 입금 내역과 대조한 뒤에만 진행하세요. 입금 알림이 없는 미입금 주문은 주문 후 24시간이 지나면 자동으로 취소됩니다. 고객의 “입금했습니다”는 운영자에게 텔레그램으로 알리며, 고객에게 보내는 알림은 아직 연결되지 않았습니다.',
  products: '분류별 상품, 공개에 필요한 가격·파일·검증·안내와 상품별 성과.',
  downloads: '유료 교재 다운로드 시도와 전체 파일 수신 확인을 구분합니다.',
  analytics: 'Umami 방문 분석의 설정 상태와 대시보드 링크입니다. 방문 수치는 추정치이며 거래 기록과 섞지 마세요.',
  audit: '운영·주문·인증 기록 (읽기 전용).',
};

type Query = { error?: string; saved?: string; edit?: string; tab?: string; created?: string; category?: string; format?: string; year?: string; colour?: string; kind?: string; range?: string; from?: string; to?: string; product?: string; status?: string; open?: string; page?: string; sort?: string };
type Tone = AttemptListRow['tone'];
const code = (error: { code?: string; message?: string } | null) =>
  /CN_[A-Z_]+/.exec(error?.message ?? '')?.[0] ?? error?.code ?? 'unknown';

/**
 * Runs a paged query (exact count, offset/limit in the database). A page past the end is re-read as the
 * last page, so a stale link never shows an empty list while rows exist.
 */
async function paged<T>(page: number, run: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message?: string } | null; count: number | null }>) {
  let current = page;
  let result = await run(pageRows(current).from, pageRows(current).to);
  if (!result.error && (result.data ?? []).length === 0 && (result.count ?? 0) > 0 && current > 1) {
    current = lastPage(result.count ?? 0);
    result = await run(pageRows(current).from, pageRows(current).to);
  }
  return { ...result, page: current };
}
/** Edit drawer state from the query (DEC-056): only a well-formed slug and a known tab; errors show inside the drawer. */
const drawerProps = (query: Query) => {
  const state = productListQuery(query as Record<string, string | undefined>);
  return { edit: state.get('edit') ?? '', tab: state.get('tab') ?? 'basic', saved: typeof query.saved === 'string' ? query.saved : undefined,
    problem: state.get('edit') ? errorMessage(query.error) : undefined };
};
const attemptTone = (state: string, expiresAt: string, now = Date.now()): Tone =>
  state === 'receipt_verified' ? 'ok' : state === 'failed' || state === 'ambiguous' || Date.parse(expiresAt) <= now ? 'danger' : 'info';

export default async function Studio({ params, searchParams }: { params: Promise<{ section?: string[] }>; searchParams: Promise<Query> }) {
  const { section = [] } = await params;
  const active = studioSections.find((tab) => tab.key === (section[0] ?? ''));
  if (!active || section.length > 1) notFound();
  // Server-side gate: grant + aal2 session registered by this app (public.is_admin, in SQL).
  // Every query below runs as the operator, under row-level security, and studio_metrics re-checks is_admin().
  const { supabase, access } = await requireAdmin(studioPath(active.key));
  const query = await searchParams;
  // Authorization above decides the status (307 to login, 403, or the second-factor step) before anything
  // streams. The data below streams behind a layout-matched skeleton; the sidebar and heading stay put.
  return <StudioShell title={active.name} path={studioPath(active.key)} access={access} problem={active.key === 'products' && query.edit ? undefined : errorMessage(query.error)} description={descriptions[active.key]}>
    <Suspense fallback={<StudioSkeleton section={active.key} />}>
      <StudioData section={active.key} supabase={supabase} query={query} />
    </Suspense>
  </StudioShell>;
}

/** Everything that reads data for a Studio section; runs as the operator under row-level security. */
async function StudioData({ section: key, supabase, query }: { section: string; supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase']; query: Query }) {
  const active = { key };
  const range = parseRange(query);
  const page = parsePage(query.page);
  const base = studioPath('');

  // Product filter: only a slug that exists (the list itself is operator-only under RLS).
  const productList = await supabase.from('products').select('id, slug, title').order('slug')
    .overrideTypes<{ id: string; slug: string; title: string }[], { merge: false }>();
  const products = productList.data ?? [];
  const productRow = products.find((product) => product.slug === query.product);
  const product = productRow?.slug ?? '';
  const filterProduct = ['orders', 'downloads'].includes(active.key) ? product : '';

  let metrics: Metrics = { ok: false, code: 'not_loaded' };
  if (active.key !== 'audit' && active.key !== 'analytics') {
    const { data, error } = await supabase.rpc('studio_metrics', { p_from: range.from, p_to: range.to, p_product: filterProduct || null });
    metrics = error ? { ok: false, code: code(error) } : { ok: true, metrics: data as StudioMetrics };
  }

  let body: React.ReactNode = null;
  // Visitor analytics (Umami), only here, after requireAdmin above. Hobby ('dashboard' mode, the default): no API,
  // so no figures or country card; 방문 분석 shows configuration and a link to the owner's Umami dashboard.
  // 'api' mode (a reader key configured; kept for a later paid or self-hosted setup) reads server-side.
  const analytics = analyticsStatus();
  if (active.key === '') {
    const visitors = analytics.mode === 'api' ? await visitorAnalytics(range.from, range.to, range.start, range.end) : null;
    body = <SummaryView base={base} range={range} result={metrics}
      visitors={visitors && <VisitorCountries result={visitors} href={href(studioPath('analytics'), rangeQuery(range))} />} />;
  }
  if (active.key === 'analytics') {
    body = analytics.mode === 'api'
      ? <VisitorsView path={studioPath('analytics')} range={range} result={await visitorAnalytics(range.from, range.to, range.start, range.end)} />
      : <AnalyticsStatusView status={analytics} />;
  }

  if (active.key === 'orders') {
    const status = query.status && query.status in orderStatus ? query.status : '';
    // open=1: every order currently in a queue state, regardless of the date range.
    const open = query.open === '1' && (status === 'awaiting_payment' || status === 'refund_requested');
    const sort = parseSort('orders', query.sort, open ? 'created_asc' : undefined);
    const expiry = expiryStatus(supabase);
    const { data, error, count, page: shown } = await paged(page, (from, to) => {
      let request = supabase.from('orders').select('id, order_number, title_snapshot, status, price_krw, created_at, paid_at, refund_requested_at, refund_reason, transfer_reported_at, payment_due_at, cancelled_at, cancel_reason, consent_records(kind, document_id), order_payments(bank_name, depositor_name), notification_outbox(kind, state)', { count: 'exact' });
      if (!open) request = request.gte('created_at', range.start).lt('created_at', range.end);
      if (productRow) request = request.eq('product_id', productRow.id);
      if (status) request = request.eq('status', status);
      return request.order(sort.column, { ascending: sort.ascending }).order('id', { ascending: sort.ascending }).range(from, to)
        .overrideTypes<(Omit<OrderListRow, 'purchase_notice' | 'payment' | 'notice'> & { consent_records: { kind: string; document_id: string }[] | null;
          order_payments: OrderListRow['payment'] | NonNullable<OrderListRow['payment']>[];
          notification_outbox: { kind: string; state: NonNullable<OrderListRow['notice']>['state'] }[] | null })[], { merge: false }>();
    });
    const list: List<OrderListRow> = error ? { ok: false, code: code(error) } : {
      ok: true, total: count ?? 0, page: shown,
      rows: (data ?? []).map(({ consent_records: records, order_payments: payment, notification_outbox: outbox, ...row }) => ({ ...row,
        purchase_notice: records?.find((record) => record.kind === 'purchase')?.document_id ?? null,
        payment: (Array.isArray(payment) ? payment[0] : payment) ?? null,
        notice: outbox?.find((item) => item.kind === 'transfer_reported') ?? null })),
    };
    body = <OrdersView base={base} range={range} result={metrics} products={products} product={product} status={status} open={open} sort={sort.key}
      list={list} confirm={(id) => confirmPayment.bind(null, id)} orderHref={studioOrderPath} expiry={await expiry} />;
  }

  if (active.key === 'products') {
    // Storefront fields (operators read every product under RLS) and active payment accounts for the checklist.
    const [{ data: rows }, { data: accountRows, error: accountError }, categories] = await Promise.all([
      supabase.from('products').select('slug, description, cover_path, sort_order, duration_months, dated, year_from, month_from, year_to, month_to, colour, issue_year, issue_month, product_categories(code)'),
      supabase.rpc('studio_payment_accounts'),
      studioCategories(supabase),
    ]);
    type Row = Omit<ProductDetail, 'category'> & { slug: string; product_categories: { code: string } | { code: string }[] | null };
    const details = new Map(((rows ?? []) as Row[]).map(({ slug, product_categories: embedded, ...detail }) =>
      [slug, { ...detail, category: (Array.isArray(embedded) ? embedded[0]?.code : embedded?.code) ?? '' }]));
    const categoryRows = categories.ok ? categories.rows : [];
    const filter = parseProductFilter(query, categoryRows.map((item) => item.code));
    let origin = '';
    try { origin = siteOrigin() ?? ''; } catch { origin = ''; }
    const accounts = accountError ? null : ((accountRows ?? []) as { status: string }[]).filter((row) => row.status === 'active').length;
    body = <ProductsView base={base} range={range} result={metrics} details={details} accounts={accounts} uploads categories={categoryRows} filter={filter} origin={origin}
      created={typeof query.created === 'string' ? query.created.slice(0, 63) : undefined}
      verify={(assetId) => verifyAsset.bind(null, assetId)} setStatus={(slug, next) => setProductStatus.bind(null, slug, next)}
      setPrice={(slug) => setProductPrice.bind(null, slug)} update={(slug) => updateProduct.bind(null, slug)}
      {...drawerProps(query)} coverBase={supabaseConfig()?.url} />;
  }

  if (active.key === 'downloads') {
    const sort = parseSort('downloads', query.sort);
    const { data, error, count, page: shown } = await paged(page, (from, to) => {
      let request = supabase.from('download_attempts')
        .select('id, state, created_at, expires_at, received_at, orders!inner(order_number, title_snapshot, product_id)', { count: 'exact' })
        .gte('created_at', range.start).lt('created_at', range.end);
      if (productRow) request = request.eq('orders.product_id', productRow.id);
      return request.order(sort.column, { ascending: sort.ascending }).order('id', { ascending: sort.ascending }).range(from, to)
        .overrideTypes<{ id: string; state: 'issued' | 'transferring' | 'receipt_verified' | 'failed' | 'ambiguous'; created_at: string; expires_at: string; received_at: string | null;
          orders: { order_number: string; title_snapshot: string } }[], { merge: false }>();
    });
    const list: List<AttemptListRow> = error ? { ok: false, code: code(error) } : {
      ok: true, total: count ?? 0, page: shown,
      rows: (data ?? []).map((row) => ({ id: row.id, order_number: row.orders.order_number, title: row.orders.title_snapshot,
        outcome: attemptStateLabel(row), tone: attemptTone(row.state, row.expires_at), created_at: row.created_at, received_at: row.received_at })),
    };
    body = <DownloadsView base={base} range={range} result={metrics} products={products} product={product} sort={sort.key} list={list} />;
  }

  if (active.key === 'audit') {
    const kind = auditKinds.includes(query.kind ?? '') ? query.kind! : '';
    const sort = parseSort('audit', query.sort);
    const { data, error, count, page: shown } = await paged(page, (from, to) => {
      let request = supabase.from('audit_events').select('id, occurred_at, kind, actor, order_id, detail, orders(order_number)', { count: 'exact' })
        .gte('occurred_at', range.start).lt('occurred_at', range.end);
      if (kind) request = request.eq('kind', kind);
      return request.order(sort.column, { ascending: sort.ascending }).range(from, to)
        .overrideTypes<{ id: number; occurred_at: string; kind: string; actor: string | null; order_id: string | null; detail: Record<string, unknown>; orders: { order_number: string } | null }[], { merge: false }>();
    });
    const list: List<AuditListRow> = error ? { ok: false, code: code(error) } : {
      ok: true, total: count ?? 0, page: shown,
      rows: (data ?? []).map((row) => ({ id: row.id, occurred_at: row.occurred_at, kind: row.kind, actor: row.actor,
        order: row.orders?.order_number ?? (row.order_id ? `${row.order_id.slice(0, 8)}…` : null), detail: row.detail })),
    };
    body = <AuditView base={base} range={range} kind={kind} sort={sort.key} list={list} />;
  }

  return body;
}
