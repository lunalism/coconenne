import { saleState } from '@/lib/commerce/sale';
import { notFound, redirect } from 'next/navigation';
import { confirmPayment, setProductPrice, setProductStatus, verifyAsset } from '@/app/[locale]/studio/actions';
import { updateProduct } from '@/app/[locale]/studio/products/actions';
import { Suspense } from 'react';
import { StudioShell } from '@/components/studio-shell';
import { StudioSkeleton } from '@/components/studio-skeleton';
import {
  AuditView, DownloadsView, href, OrdersView, ProductsView, SummaryView, type ProductDetail,
  type ActivityList, type AttemptListRow, type AuditListRow, type List, type Metrics, type OrderListRow,
} from '@/components/studio-views';
import { auditKey, auditKinds, auditResultQuery, isAuditGroup, isAuditResult, kindsOf } from '@/lib/admin/audit';
import { pdfRef } from '@/lib/goods/keys';
import { expiryStatus } from '@/lib/admin/expiry';
import type { StudioMetrics } from '@/lib/admin/metrics';
import { studioBase, studioOrderPath, studioPath, studioSections } from '@/lib/admin/paths';
import { StudioRecord } from '@/components/studio-offers';
import { Dashboard, type Task } from '@/components/studio-dashboard';
import { studioCatalog } from '@/lib/admin/catalog-server';
import { offerSummary, type OffersData } from '@/lib/admin/offers';
import type { PolicyRow } from '@/lib/admin/policies';
import { policyFacts, storedPolicyFacts } from '@/lib/admin/policy-facts';
import { siteFacts } from '@/lib/admin/site-server';
import { sellerGaps, sellerFields } from '@/lib/commerce/seller';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { redirectSettles } from '@/lib/site/environment';
import { salesMode, switchedOn } from '@/lib/site/switches';
import { canonicalQuery, isEditSlug, listUrl, parseFilter, type ProductFilter } from '@/lib/admin/product-filters';
import type { CategoryRow } from '@/lib/admin/products';
import { lastPage, PAGE_SIZE, pageRows, parsePage, parseSort } from '@/lib/admin/list';
import { parseDownloadFilter, type Activity, type AttemptRpcRow, type CustomerTotals } from '@/lib/admin/downloads';
import { addDays, parseRange, rangeQuery, seoulStart, seoulToday } from '@/lib/admin/range';
import { analyticsStatus, visitorAnalytics } from '@/lib/analytics/server';
import { sitemapPages } from '@/lib/seo/sitemap-data';
import { AnalyticsCollection, AnalyticsStatusView, VisitorCountries, VisitorsView } from '@/components/studio-visitors';
import { requireAdmin } from '@/lib/auth/session';
import { studioCategories } from '@/lib/admin/categories';
import { siteOrigin, supabaseConfig } from '@/lib/supabase/config';
import { errorMessage } from '@/lib/commerce/errors';
import { attemptStateLabel } from '@/lib/commerce/labels';
import { orderStatus } from '@/lib/labels';
import { processEvents } from '@/app/[locale]/studio/payment-actions';
import { PaymentsView, SalesView } from '@/components/studio-payments';
import { paymentFilters, type CardPayments, type PaymentFilter, type Sales } from '@/lib/admin/payments';
import { RefundStats, RefundsView } from '@/components/studio-refunds';
import type { RefundMetrics } from '@/lib/admin/metrics';
import { parseRefundDates, type RefundList } from '@/lib/admin/refunds';
import { parseRefundFilter } from '@/lib/commerce/refunds';

// Verifying a large private PDF streams it through SHA-256 inside this route's
// server action; keep it well inside the host's duration limit (Vercel Hobby: 300 s). Hosts with a shorter limit
// cannot do it: the check is off while products are sold elsewhere (lib/site/switches.ts, file_checks).
export const maxDuration = 300;

const descriptions: Record<string, string> = {
  '': '지금 처리할 일과 선택 기간의 입금 확인·주문·다운로드.',
  orders: '입금 확인은 실제 입금 내역과 대조한 뒤에만 진행하세요. 입금 알림이 없는 미입금 주문은 주문 후 24시간이 지나면 자동으로 취소됩니다. 고객의 “입금했습니다”는 운영자에게 텔레그램으로 알리며, 고객에게 보내는 알림은 아직 연결되지 않았습니다.',
  products: '분류별 상품, 공개에 필요한 가격·파일·검증·안내와 상품별 성과.',
  downloads: '유료 교재 다운로드 시도와 전체 파일 수신 확인을 구분합니다.',
  analytics: 'Umami 방문 분석의 설정 상태와 대시보드 링크입니다. 방문 수치는 추정치이며 거래 기록과 섞지 마세요.',
  audit: '운영·주문·인증 기록 (읽기 전용).',
  payments: '카드·간편결제의 상태를 확인합니다. 결제 여부는 결제사가 알려준 기록으로만 판단합니다.',
  sales: '확인된 결제와 환불을 날짜별로 봅니다.',
  refunds: '고객의 환불 요청을 검토·승인·거절하고, 은행에서 직접 송금한 뒤 송금 완료를 기록합니다. 이 화면은 돈을 보내지 않으며, 승인은 송금 완료가 아닙니다.',
};

type Query = { group?: string; error?: string; saved?: string; edit?: string; tab?: string; created?: string; category?: string; format?: string; year?: string; colour?: string; kind?: string; range?: string; from?: string; to?: string; product?: string; status?: string; open?: string; page?: string; sort?: string;
  price?: string; ready?: string; duration?: string; series?: string; target?: string; explain?: string; month?: string;
  q?: string; result?: string; customer?: string; cpage?: string; state?: string; env?: string };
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
/** Drawer outcome (DEC-056): the last save's result shows inside the drawer of the product in the path. */
const drawerProps = (query: Query, edit: string) => ({ edit, tab: query.tab && ['images', 'pdf', 'publish'].includes(query.tab) ? query.tab : 'basic',
  saved: typeof query.saved === 'string' ? query.saved : undefined, problem: edit ? errorMessage(query.error) : undefined });
/** The query as it arrived, in order (a repeated key makes it non-canonical). */
const rawQuery = (query: Record<string, string | string[] | undefined>) => {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) out.append(key, item);
  return out;
};
/**
 * Canonical Studio → 상품 URL (DEC-072): /studio/products[/<slug>] with filters in fixed order, no empty or default
 * values, the drawer tab only when not 'basic', then the outcome flashes. A legacy ?edit=<slug> link becomes the
 * edit route. Returns null when the URL already is canonical.
 */
function canonicalProducts(query: Record<string, string | string[] | undefined>, slug: string, categories: readonly CategoryRow[], filter: ProductFilter) {
  const raw = rawQuery(query);
  const edit = slug || (isEditSlug(raw.get('edit')) ? raw.get('edit')! : '');
  const range = parseRange(Object.fromEntries(raw));
  const page = /^[1-9]\d{0,4}$/.test(raw.get('page') ?? '') ? Number(raw.get('page')) : 1;
  const next = canonicalQuery(filter, { range: range.invalid ? {} : rangeQuery(range), page, tab: edit ? raw.get('tab') ?? '' : '' });
  for (const key of ['created', 'saved', 'error']) { const value = raw.get(key); if (value && value.length <= 80) next.set(key, value); }
  const target = listUrl(next, edit);
  const current = `${studioPath('products')}${slug ? `/${slug}` : ''}${raw.size ? `?${raw}` : ''}`;
  void categories;
  return target === current ? null : target;
}
const attemptTone = (state: string, expiresAt: string, now = Date.now()): Tone =>
  state === 'receipt_verified' ? 'ok' : state === 'failed' || state === 'ambiguous' || Date.parse(expiresAt) <= now ? 'danger' : 'info';

/** Public pages that may be counted, by language; null when that cannot be read. */
const countedPages = async () => { const pages = await sitemapPages(); return pages.status === 'ok' ? [...pages.counted] : null; };

export default async function Studio({ params, searchParams }: { params: Promise<{ section?: string[] }>; searchParams: Promise<Query> }) {
  const { section = [] } = await params;
  const active = studioSections.find((tab) => tab.key === (section[0] ?? ''));
  // /studio/products/<slug> is the product list with that product's edit drawer open (DEC-072); nothing else nests.
  const slug = active?.key === 'products' && section.length === 2 ? section[1] : '';
  if (!active || (section.length > 1 && !slug) || section.length > 2 || (slug && !isEditSlug(slug))) notFound();
  // Server-side gate: grant + aal2 session registered by this app (public.is_admin, in SQL). It runs before anything
  // else, so the URL (a slug, a filter) reveals nothing to a caller who is not a verified operator.
  // Every query below runs as the operator, under row-level security, and studio_metrics re-checks is_admin().
  const { supabase, access, viewer } = await requireAdmin(slug ? `${studioPath('products')}/${slug}` : studioPath(active.key));
  // Sold elsewhere: the front page is about products, links and texts, not about this site's own payments.
  if (!active.key && salesMode() === 'external') return <StudioShell title="대시보드" path={studioBase} access={access}>
    <Suspense fallback={<StudioSkeleton section="" />}><ExternalHome supabase={supabase} /></Suspense></StudioShell>;
  const query = await searchParams;
  // Products: categories are read once here (filters need their kinds) and passed down; a non-canonical URL is replaced.
  let productContext: { categories: Awaited<ReturnType<typeof studioCategories>>; filter: ProductFilter; slug: string } | undefined;
  if (active.key === 'products') {
    const categories = await studioCategories(supabase);
    const filter = parseFilter(query as Record<string, string>, categories.ok ? categories.rows : []);
    const target = canonicalProducts(query as Record<string, string | string[] | undefined>, slug, categories.ok ? categories.rows : [], filter);
    if (target && redirectSettles(slug ? `${studioPath('products')}/${slug}` : studioPath('products'), target)) redirect(target);
    productContext = { categories, filter, slug };
  }
  // Authorization above decides the status (307 to login, 403, or the second-factor step) before anything
  // streams. The data below streams behind a layout-matched skeleton; the sidebar and heading stay put.
  // Not for 상품: opening or closing the edit drawer is a navigation, and a skeleton would take the list away meanwhile
  // (its scroll position and the link that focus returns to are lost). The old page stays until the new one is ready.
  const data = { section: active.key, supabase, query, products: productContext, me: viewer.id };
  return <StudioShell title={active.name} path={studioPath(active.key)} access={access} problem={active.key === 'products' && slug ? undefined : errorMessage(query.error)} description={descriptions[active.key]}>
    {active.key === 'products' ? await StudioData(data) : <Suspense fallback={<StudioSkeleton section={active.key} />}><StudioData {...data} /></Suspense>}
  </StudioShell>;
}

async function ExternalHome({ supabase }: { supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'] }) {
  const today = seoulToday(), from = addDays(today, -13), analytics = analyticsStatus().mode === 'api';
  const [offers, site, seller, stored, sale, { rows, failed }, visitors] = await Promise.all([supabase.rpc('studio_external_offers'), siteFacts(), sellerInfo(), supabase.rpc('studio_policies'), saleState(), studioCatalog(supabase), analytics ? visitorAnalytics(from, today, seoulStart(from), seoulStart(addDays(today, 1))) : null]);
  // Products with a sales record whose button is not open on the Korean pages.
  const shut = [...sale.outside].filter(([, { view }]) => view.state !== 'on_sale').length;
  const policies = stored.error ? policyFacts() : storedPolicyFacts(stored.data as PolicyRow[], studioBase), blank = seller.known ? sellerGaps(seller.values).map((key) => sellerFields[key].label) : null, sum = offers.error ? null : offerSummary(offers.data as OffersData);
  const closed = policies.filter((policy) => !policy.published), unknown = [...(offers.error ? ['판매 링크'] : []), ...(sale.known ? [] : ['판매 상태']), ...(seller.known ? [] : ['사업자 정보']), ...(stored.error ? ['정책'] : [])];
  const tasks: Task[] = [...(sum?.problem ? [{ icon: 'store', title: '열리지 않는 판매 링크', note: `${sum.problem}개`, href: studioPath('links') }] : []), ...(sum?.unchecked ? [{ icon: 'store', title: '확인 전 판매 링크', note: `${sum.unchecked}개`, href: studioPath('links') }] : []), ...(blank?.length ? [{ icon: 'case', title: '비어 있는 사업자 정보', note: blank.join(', '), href: `${studioBase}/settings/seller` }] : []),
    ...(shut && sale.known ? [{ icon: 'store', title: '구매 버튼이 닫힌 기존 상품', note: `${sale.outside.size}개 가운데 ${shut}개`, href: studioPath('links') }] : []), ...(closed.length ? [{ icon: 'doc', title: '공개 전 정책', note: `${policies.length}개 가운데 ${closed.length}개`, href: `${studioBase}/settings/policies` }] : []), ...(unknown.length ? [{ icon: 'doc', title: '확인하지 못한 항목', note: unknown.join(', '), href: studioBase }] : [])];
  return <Dashboard rows={rows} failed={failed} tasks={tasks} today={new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full', timeZone: 'Asia/Seoul' }).format(new Date())} visits={!visitors ? { state: 'off' } : visitors.ok ? { state: 'ok', total: visitors.data.visitors, daily: visitors.data.daily } : { state: 'error', code: visitors.code }}
    works={<StudioRecord shop={switchedOn('shop_studio')} base={studioBase} site={site} />} />;
}

/** Everything that reads data for a Studio section; runs as the operator under row-level security. */
async function StudioData({ section: key, supabase, query, products: productContext, me }: { section: string; me: string; supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase']; query: Query;
  products?: { categories: Awaited<ReturnType<typeof studioCategories>>; filter: ProductFilter; slug: string } }) {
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
  if (active.key !== 'audit' && active.key !== 'analytics' && active.key !== 'refunds' && active.key !== 'payments' && active.key !== 'sales') {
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
    // Refund queues and completed refunds (migration 16): a separate function, so the gross payment figures above keep
    // their meaning. Before the migration the card says it is unavailable.
    const { data: refundData, error: refundError } = await supabase.rpc('studio_refund_metrics', { p_from: range.from, p_to: range.to, p_product: null });
    body = <SummaryView base={base} range={range} result={metrics}
      refunds={<RefundStats base={base} now={new Date()} result={refundError ? { ok: false, code: code(refundError) } : { ok: true, metrics: refundData as RefundMetrics }} />}
      visitors={visitors && <VisitorCountries result={visitors} href={href(studioPath('analytics'), rangeQuery(range))} />} />;
  }
  if (active.key === 'analytics') {
    body = analytics.mode === 'api'
      ? <><VisitorsView path={studioPath('analytics')} range={range} result={await visitorAnalytics(range.from, range.to, range.start, range.end)} /><AnalyticsCollection status={analytics} pages={await countedPages()} checkedAt={new Date()} /></>
      : <AnalyticsStatusView status={analytics} pages={await countedPages()} checkedAt={new Date()} />;
  }

  if (active.key === 'orders') {
    const status = query.status && query.status in orderStatus ? query.status : '';
    // open=1: every order currently in a queue state, regardless of the date range.
    const open = query.open === '1' && (status === 'awaiting_payment' || status === 'refund_requested');
    const sort = parseSort('orders', query.sort, open ? 'created_asc' : undefined);
    const expiry = expiryStatus(supabase);
    const { data, error, count, page: shown } = await paged(page, (from, to) => {
      let request = supabase.from('orders').select('*, consent_records(kind, document_id), order_payments(bank_name, depositor_name), notification_outbox(kind, state)', { count: 'exact' });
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

  const environment = query.env === 'sandbox' ? 'sandbox' as const : 'live' as const;
  if (active.key === 'payments') {
    const filter: PaymentFilter = query.state && Object.hasOwn(paymentFilters, query.state) ? query.state as PaymentFilter : 'all', size = 50;
    const { data, error } = await supabase.rpc('studio_card_payments', { p_environment: environment, p_filter: filter, p_offset: (page - 1) * size, p_limit: size });
    body = <PaymentsView base={base} environment={environment} filter={filter} page={page} pageSize={size} saved={query.saved} orderHref={studioOrderPath} process={processEvents}
      csvHref={`/api/studio/payments?${new URLSearchParams({ env: environment, state: filter })}`} result={error ? { ok: false, code: code(error) } : { ok: true, data: data as CardPayments }} />;
  }
  if (active.key === 'sales') {
    const { data, error } = await supabase.rpc('studio_sales', { p_from: range.from, p_to: range.to, p_environment: environment });
    body = <SalesView base={base} range={range} environment={environment} result={error ? { ok: false, code: code(error) } : { ok: true, data: data as Sales }} />;
  }

  if (active.key === 'refunds') {
    const filter = parseRefundFilter(query as Record<string, unknown>);
    const { dates, invalid } = parseRefundDates(query.from, query.to);
    const size = 25;
    const { data, error } = await supabase.rpc('studio_refunds', { p_state: filter.state === 'open' ? null : filter.state, p_from: dates?.from ?? null,
      p_to: dates?.to ?? null, p_search: filter.search || null, p_offset: (filter.page - 1) * size, p_limit: size });
    const result: RefundList = error ? { ok: false, code: code(error) } : { ok: true, ...(data as Omit<Extract<RefundList, { ok: true }>, 'ok'>) };
    body = <RefundsView base={base} result={result} state={filter.state} search={filter.search} dates={dates} datesInvalid={invalid} page={filter.page} pageSize={size} />;
  }

  if (active.key === 'products' && productContext) {
    // Storefront fields and list metadata (operators read every product under RLS), active payment accounts for the
    // checklist and the language vocabulary. Categories were read once by the page.
    const [{ data: rows }, { data: accountRows, error: accountError }, { data: languageRows }] = await Promise.all([
      supabase.from('products').select('slug, description, cover_path, sort_order, duration_months, dated, year_from, month_from, year_to, month_to, colour, issue_year, issue_month, series, target_language, explanation_language, product_categories(code)'),
      supabase.rpc('studio_payment_accounts'),
      supabase.from('product_languages').select('code, name, sort_order').order('sort_order'),
    ]);
    type Row = Omit<ProductDetail, 'category'> & { slug: string; product_categories: { code: string } | { code: string }[] | null };
    const details = new Map(((rows ?? []) as Row[]).map(({ slug, product_categories: embedded, ...detail }) =>
      [slug, { ...detail, category: (Array.isArray(embedded) ? embedded[0]?.code : embedded?.code) ?? '' }]));
    const categoryRows = productContext.categories.ok ? productContext.categories.rows : [];
    let origin = '';
    try { origin = siteOrigin() ?? ''; } catch { origin = ''; }
    const accounts = accountError ? null : ((accountRows ?? []) as { status: string }[]).filter((row) => row.status === 'active').length;
    body = <ProductsView base={base} range={range} result={metrics} details={details} accounts={accounts} uploads categories={categoryRows} filter={productContext.filter} origin={origin}
      languages={(languageRows ?? []) as { code: string; name: string }[]} page={page}
      created={typeof query.created === 'string' ? query.created.slice(0, 63) : undefined}
      verify={(assetId) => verifyAsset.bind(null, assetId)} setStatus={(slug, next) => setProductStatus.bind(null, slug, next)}
      setPrice={(slug) => setProductPrice.bind(null, slug)} update={(slug) => updateProduct.bind(null, slug)}
      {...drawerProps(query, productContext.slug)} coverBase={supabaseConfig()?.url} />;
  }

  if (active.key === 'downloads') {
    // Who downloaded and how often (DEC-082, migration 15): attempts with the order's customer, and per-customer
    // totals over every matching attempt, from two operator-only SQL functions (no per-row queries). Before migration
    // 15 is applied the list falls back to the earlier query without identities, and the totals say why.
    const sort = parseSort('downloads', query.sort);
    const filter = parseDownloadFilter(query as Record<string, unknown>);
    const args = { p_from: range.from, p_to: range.to, p_product: filterProduct || null, p_result: filter.result || null,
      p_search: filter.search || null, p_customer: filter.customer || null };
    const readAttempts = (n: number) => supabase.rpc('studio_download_attempts', { ...args, p_ascending: sort.ascending,
      p_offset: pageRows(n).from, p_limit: PAGE_SIZE }).then(({ data, error }) => ({ data: data as { total: number; rows: AttemptRpcRow[] } | null, error }));
    const readCustomers = (n: number) => supabase.rpc('studio_download_customers', { ...args, p_customer: null,
      p_offset: pageRows(n).from, p_limit: PAGE_SIZE }).then(({ data, error }) => ({ data: data as CustomerTotals | null, error }));
    const readActivity = (n: number) => supabase.rpc('studio_download_activity', { ...args, p_ascending: !filter.newestFirst,
      p_offset: pageRows(n).from, p_limit: PAGE_SIZE }).then(({ data, error }) => ({ data: data as Activity | null, error }));
    const timeline = filter.view === 'activity';
    // The timeline replaces the attempt list; the attempt read then only serves the fallback check (one row).
    let [attemptsRead, customersRead, activityRead] = await Promise.all([
      timeline ? supabase.rpc('studio_download_attempts', { ...args, p_offset: 0, p_limit: 1 }).then(({ data, error }) => ({ data: data as { total: number; rows: AttemptRpcRow[] } | null, error }))
        : readAttempts(page),
      readCustomers(filter.customerPage), timeline ? readActivity(page) : Promise.resolve(null)]);
    let shown = page; let customerPage = filter.customerPage;
    if (activityRead && !activityRead.error && activityRead.data && activityRead.data.rows.length === 0 && activityRead.data.total > 0 && page > 1) {
      shown = lastPage(activityRead.data.total); activityRead = await readActivity(shown);
    }
    // A page past the end (a stale link) is re-read as the last page, like every other Studio list.
    if (!timeline && !attemptsRead.error && attemptsRead.data && attemptsRead.data.rows.length === 0 && attemptsRead.data.total > 0 && page > 1) {
      shown = lastPage(attemptsRead.data.total); attemptsRead = await readAttempts(shown);
    }
    if (!customersRead.error && customersRead.data && customersRead.data.rows.length === 0 && customersRead.data.total > 0 && customerPage > 1) {
      customerPage = lastPage(customersRead.data.total); customersRead = await readCustomers(customerPage);
    }
    const missing = (error: { code?: string; message?: string } | null) =>
      !!error && (error.code === 'PGRST202' || error.code === '42883' || /Could not find the function/.test(error.message ?? ''));
    let list: List<AttemptListRow>;
    let identity = true;
    if (missing(attemptsRead.error)) {
      identity = false;
      const { data, error, count, page: fallbackPage } = await paged(page, (from, to) => {
        let request = supabase.from('download_attempts')
          .select('id, state, created_at, expires_at, received_at, orders!inner(order_number, title_snapshot, product_id)', { count: 'exact' })
          .gte('created_at', range.start).lt('created_at', range.end);
        if (productRow) request = request.eq('orders.product_id', productRow.id);
        return request.order(sort.column, { ascending: sort.ascending }).order('id', { ascending: sort.ascending }).range(from, to)
          .overrideTypes<{ id: string; state: AttemptRpcRow['state']; created_at: string; expires_at: string; received_at: string | null;
            orders: { order_number: string; title_snapshot: string } }[], { merge: false }>();
      });
      list = error ? { ok: false, code: code(error) } : {
        ok: true, total: count ?? 0, page: fallbackPage,
        rows: (data ?? []).map((row) => ({ id: row.id, order_number: row.orders.order_number, title: row.orders.title_snapshot, customer: null,
          outcome: attemptStateLabel(row), tone: attemptTone(row.state, row.expires_at), created_at: row.created_at, received_at: row.received_at })),
      };
    } else {
      list = attemptsRead.error || !attemptsRead.data ? { ok: false, code: code(attemptsRead.error) } : {
        ok: true, total: attemptsRead.data.total, page: shown,
        rows: attemptsRead.data.rows.map((row) => ({ id: row.id, order_number: row.order_number, title: row.title, customer: row.customer,
          outcome: attemptStateLabel(row), tone: attemptTone(row.state, row.expires_at), created_at: row.created_at, received_at: row.received_at })),
      };
    }
    const customers: { ok: true; data: CustomerTotals; page: number } | { ok: false; code: string } =
      !identity ? { ok: false, code: 'CN_MIGRATION_15_PENDING' }
        : customersRead.error || !customersRead.data ? { ok: false, code: code(customersRead.error) } : { ok: true, data: customersRead.data, page: customerPage };
    const activity: ActivityList | null = !timeline ? null : !identity ? { ok: false, code: 'CN_MIGRATION_15_PENDING' }
      : !activityRead || activityRead.error || !activityRead.data ? { ok: false, code: code(activityRead?.error ?? null) }
      : { ok: true, data: activityRead.data, page: shown };
    // The selected customer's identity comes from rows already read (no extra query).
    const selected = !filter.customer ? null
      : (list.ok ? list.rows.find((row) => row.customer?.id === filter.customer)?.customer : undefined)
        ?? (activity?.ok ? activity.data.rows.find((row) => row.customer.id === filter.customer)?.customer : undefined) ?? null;
    body = <DownloadsView base={base} range={range} result={metrics} products={products} product={product} sort={sort.key} list={list}
      filter={filter} customers={customers} activity={activity} selected={selected} productTitle={productRow?.title ?? null} />;
  }

  if (active.key === 'audit') {
    const kind = auditKinds.includes(query.kind ?? '') ? query.kind! : '', group = isAuditGroup(query.group) ? query.group : '', result = isAuditResult(query.result) ? query.result : '', q = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';
    const sort = parseSort('audit', query.sort);
    // The names of the goods: for the column 대상, and to look for an entry by the name of what it was about.
    const shelf = await studioCatalog(supabase, false).catch(() => null), names = new Map<string, string>();
    for (const row of shelf?.rows ?? []) { names.set(row.key, row.name); const parent = pdfRef(row.key)?.parent; if (parent && !names.has(parent)) names.set(parent, row.name); }
    const plain = (text: string) => text.normalize('NFKC').toLowerCase(), key = /^[\w -]+$/.test(q) ? auditKey(q) : '', called = q ? [...names].filter(([, name]) => plain(name).includes(plain(q))).map(([one]) => one).filter((one) => /^[a-z0-9_-]+$/.test(one)).slice(0, 80) : [];
    const about = [...(key ? [`detail->>slug.ilike.*${key}*`, `detail->>key.ilike.*${key}*`] : []), ...(called.length ? [`detail->>slug.in.(${called.join(',')})`, `detail->>key.in.(${called.join(',')})`] : [])].join(',');
    const { data, error, count, page: shown } = q && !about ? { data: [], error: null, count: 0, page: 1 } : await paged(page, (from, to) => {
      let request = supabase.from('audit_events').select('id, occurred_at, kind, actor, order_id, detail, orders(order_number)', { count: 'exact' })
        .gte('occurred_at', range.start).lt('occurred_at', range.end);
      if (kind) request = request.eq('kind', kind);
      if (group) request = request.in('kind', kindsOf(group));
      if (result) request = request.or(auditResultQuery(result));
      if (about) request = request.or(about);
      return request.order(sort.column, { ascending: sort.ascending }).range(from, to)
        .overrideTypes<{ id: number; occurred_at: string; kind: string; actor: string | null; order_id: string | null; detail: Record<string, unknown>; orders: { order_number: string } | null }[], { merge: false }>();
    });
    const list: List<AuditListRow> = error ? { ok: false, code: code(error) } : {
      ok: true, total: count ?? 0, page: shown,
      rows: (data ?? []).map((row) => ({ id: row.id, occurred_at: row.occurred_at, kind: row.kind, actor: row.actor,
        order: row.orders?.order_number ?? (row.order_id ? `${row.order_id.slice(0, 8)}…` : null), detail: row.detail })),
    };
    body = <AuditView base={base} range={range} kind={kind} group={group} result={result} q={q} sort={sort.key} list={list} names={names} me={me} unnamed={!shelf || shelf.failed.length > 0} />;
  }

  return body;
}
