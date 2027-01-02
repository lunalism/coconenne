import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StudioShell } from '@/components/studio-shell';
import { PaymentAccountsView } from '@/components/studio-accounts';
import { ProductRegistration } from '@/components/studio-bulk-products';
import { CategoriesView } from '@/components/studio-categories';
import { SellerSettingsView } from '@/components/studio-seller';
import { NoticesView } from '@/components/studio-notices';
import { LanguagesView } from '@/components/studio-languages';
import { languageRows } from '@/lib/admin/languages';
import { AuditView, DownloadsView, href, OrdersView, ProductsView, SecurityView, SummaryView } from '@/components/studio-views';
import { auditKinds } from '@/lib/admin/audit';
import { studioSections } from '@/lib/admin/paths';
import { isEditSlug, parseFilter } from '@/lib/admin/product-filters';
import { parsePage, parseSort } from '@/lib/admin/list';
import { parseDownloadFilter } from '@/lib/admin/downloads';
import { parseRange, rangeQuery } from '@/lib/admin/range';
import { localHost } from '@/lib/demo/session';
import { demoProductDetails, scenarios, studioFixture, type Scenario } from '@/lib/demo/studio-fixtures';
import { visitorFixture } from '@/lib/demo/visitor-fixtures';
import { AnalyticsStatusView, VisitorCountries, VisitorsView } from '@/components/studio-visitors';
import { analyticsStatusFrom } from '@/lib/analytics/policy';
import { orderStatus } from '@/lib/labels';
import { RefundPanel, RefundStats, RefundsView } from '@/components/studio-refunds';
import { parseRefundDates } from '@/lib/admin/refunds';
import { parseRefundFilter } from '@/lib/commerce/refunds';
import { demoRefundDetail, demoRefundMetrics, demoRefunds } from '@/lib/demo/refund-fixtures';
import { HolidaysView, PrivacyView, ReadinessView } from '@/components/studio-compliance';
import { demoHolidays } from '@/lib/demo/business-days';
import { PoliciesView, PolicyCompare } from '@/components/studio-policies';
import { PolicyEditor } from '@/components/studio-policy-editor';
import { CardOrderPanel, PaymentSettingsView, PaymentsView, SalesView } from '@/components/studio-payments';
import { paymentFilters, type PaymentFilter } from '@/lib/admin/payments';
import { policySlots } from '@/lib/admin/policies';
import { demoCardPayments, demoCardRows, demoCardSettings, demoPolicyDesk, demoPolicyRows, demoSales } from '@/lib/demo/payment-fixtures';
import { paymentSettings } from '@/lib/payments/config';
import { policies as builtIn } from '@/lib/policies';
import { demoClosures, demoFeatures, demoReadiness, demoRetention } from '@/lib/demo/compliance-fixtures';
import { OffersView, SiteView, StudioHome } from '@/components/studio-offers';
import { policyFacts } from '@/lib/admin/policy-facts';
import { sellerGaps, sellerFields } from '@/lib/commerce/seller';
import { demoOffers, demoSite } from '@/lib/demo/offer-fixtures';
import { salesMode, switchesFrom } from '@/lib/site/switches';
import s from '@/app/site.module.css';

export const metadata = { title: '운영 화면 검토 (합성 데이터)', robots: { index: false, follow: false } };

/**
 * LOCAL REVIEW ONLY. Renders the Studio dashboard views with synthetic fixtures so every screen and state
 * can be reviewed without an operator grant. It is not the Studio: it reads no database, has no actions
 * (buttons are disabled) and exists only with COCONENNE_DEMO=1 on a loopback host (app/demo/layout.tsx
 * plus the check below). Production authorization is unchanged; /studio still requires grant + aal2.
 */
export default async function DemoStudio({ params, searchParams }: {
  params: Promise<{ scenario: string; section?: string[] }>;
  searchParams: Promise<{ edition?: string; range?: string; from?: string; to?: string; product?: string; status?: string; open?: string; kind?: string; page?: string; sort?: string; replace?: string; analytics?: string; category?: string; format?: string; year?: string; colour?: string; edit?: string; tab?: string; env?: string; state?: string; with?: string }>;
}) {
  if (!await localHost()) notFound();
  const { scenario, section = [] } = await params;
  const current = scenarios.find((item) => item.key === scenario);
  if (!current) notFound();
  const base = `/demo/studio/${scenario}`;
  // Two-level pages: settings (security, payment accounts) and product registration (single, bulk).
  const pair = section.length === 2 ? `${section[0]}/${section[1]}` : section[0] === 'settings' && section[1] === 'policies' && ['compare', 'edit'].includes(section[2] ?? '') && section.length <= 4 ? `settings/policies/${section[2]}` : '';
  const nested: Record<string, string> = { 'settings/site': '사이트 운영', 'settings/security': '보안 설정', 'settings/payment-accounts': '입금 계좌', 'settings/categories': '상품 분류', 'settings/seller': '판매자·고객지원', 'settings/notices': '구매·다운로드 안내', 'settings/languages': '언어 관리', 'settings/holidays': '영업일', 'settings/privacy': '개인정보·탈퇴', 'settings/readiness': '판매 준비', 'settings/payments': '카드·간편결제', 'settings/policies': '정책 및 약관', 'settings/policies/compare': '환불 정책 · 한국어·영어 비교', 'settings/policies/edit': '환불 정책 · 한국어', 'products/new': '상품 등록', 'products/bulk': '여러 상품 등록' };
  const settings = pair === 'settings/security';
  // products/<slug>: the product list with that product's drawer open (same URL pattern as /studio, DEC-072).
  const editSlug = section.length === 2 && section[0] === 'products' && !(pair in nested) && isEditSlug(section[1]) ? section[1] : '';
  const active = pair in nested ? { key: pair, name: nested[pair] } : section.length <= 1 || editSlug ? studioSections.find((tab) => tab.key === (section[0] ?? '')) : undefined;
  if (!active) notFound();
  const path = active.key ? `${base}/${active.key}` : base;
  const query = await searchParams;
  const range = parseRange(query);
  const page = parsePage(query.page);
  // One clock for every fixture on the page, so the queue, refund cards and refund list describe the same dataset.
  const now = new Date();
  const fixture = studioFixture(scenario as Scenario, now);
  const product = fixture.products.some((item) => item.slug === query.product) ? query.product! : '';

  let body: React.ReactNode = null;
  // Visitor analytics. Default: Hobby ('dashboard' mode, what production uses), with synthetic settings
  // (?analytics=hobby-off: nothing set). ?analytics=api: the future API mode with synthetic figures.
  const apiMode = query.analytics === 'api';
  const hobby = analyticsStatusFrom(query.analytics === 'hobby-off' ? {} : {
    UMAMI_WEBSITE_ID: '00000000-0000-4000-8000-000000000000', UMAMI_SCRIPT_URL: 'https://cloud.umami.is/script.js',
    UMAMI_DASHBOARD_URL: 'https://cloud.umami.is/',
  });
  const visitors = visitorFixture(scenario as Scenario, range);
  const outside = salesMode() === 'external', offers = scenario === 'error' ? { ok: false as const, code: 'PGRST202' } : { ok: true as const, data: demoOffers(scenario === 'populated') };
  const site = scenario === 'error' ? { ok: false as const, code: 'PGRST202' } : { ok: true as const, data: demoSite(scenario === 'populated', now) };
  if (active.key === 'links') body = <OffersView result={offers} base={base} edit={query.edit} edition={query.edition} />;
  if (active.key === 'settings/site') body = <SiteView result={site} switches={switchesFrom()} hosting="Vercel Inc." />;
  if (active.key === '' && outside) body = <StudioHome base={base} offers={offers} site={site} seller={fixture.seller.ok ? sellerGaps(fixture.seller.values).map((key) => sellerFields[key].label) : null} policies={scenario === 'error' ? null : policyFacts().map(({ title, published }) => ({ title, published }))} />;
  if (active.key === '' && !outside) body = <SummaryView base={base} range={range} result={fixture.metrics(range)}
    refunds={<RefundStats base={base} now={now} result={demoRefundMetrics(scenario as Scenario, range, now)} />}
    visitors={apiMode ? <VisitorCountries result={visitors} href={href(`${base}/analytics`, { ...rangeQuery(range), analytics: 'api' })} /> : undefined} />;
  if (active.key === 'analytics') body = apiMode ? <VisitorsView path={path} range={range} result={visitors} keep={{ analytics: 'api' }} /> : <AnalyticsStatusView status={hobby} />;
  if (active.key === 'orders') {
    const status = query.status && query.status in orderStatus ? query.status : '';
    const open = query.open === '1' && (status === 'awaiting_payment' || status === 'refund_requested');
    const sort = parseSort('orders', query.sort, open ? 'created_asc' : undefined);
    body = <OrdersView base={base} range={range} result={fixture.metrics(range, product)} products={fixture.products} product={product}
      status={status} open={open} sort={sort.key} list={fixture.orders(range, product, status, open, sort, page)} />;
  }
  if (active.key === 'products') body = <ProductsView base={base} range={range} result={fixture.metrics(range)} accounts={fixture.accounts.ok ? fixture.accounts.rows.filter((row) => row.status === 'active').length : null}
    categories={fixture.categories.ok ? fixture.categories.rows : []}
    filter={parseFilter(query as Record<string, string>, fixture.categories.ok ? fixture.categories.rows : [])} page={page}
    details={demoProductDetails(scenario as Scenario, fixture.products.map((item) => item.slug))}
    edit={editSlug || (isEditSlug(query.edit) ? query.edit : '')} tab={query.tab && ['images', 'pdf', 'publish'].includes(query.tab) ? query.tab : 'basic'} />;
  if (active.key === 'settings/categories') body = <CategoriesView result={fixture.categories} />;
  if (active.key === 'settings/payment-accounts') body = <PaymentAccountsView result={fixture.accounts} />;
  if (active.key === 'settings/seller') body = <SellerSettingsView result={fixture.seller} />;
  if (active.key === 'settings/notices') body = <NoticesView result={fixture.notices} />;
  // Refund calendar, retention and readiness (migrations 19–21): synthetic, and read-only like everything here.
  const missing = { ok: false as const, code: 'PGRST202' };
  const populated = scenario === 'populated';
  if (active.key === 'settings/holidays') body = <HolidaysView result={scenario === 'error' ? missing : { ok: true, data: demoHolidays() }} />;
  if (active.key === 'settings/privacy') body = <PrivacyView retention={scenario === 'error' ? missing : { ok: true, data: demoRetention(populated, now) }}
    closures={scenario === 'error' ? missing : { ok: true, data: demoClosures(populated, now) }} />;
  if (active.key === 'settings/readiness') {
    const metrics = demoRefundMetrics(scenario as Scenario, range, now);
    body = <ReadinessView features={scenario === 'error' ? [] : demoFeatures(populated, now, base, fixture.seller.ok ? fixture.seller.values : null)} result={scenario === 'error' ? missing : { ok: true, data: demoReadiness(populated, now, base,
      fixture.seller.ok ? fixture.seller.values : null, metrics.ok ? metrics.metrics : null) }} />;
  }
  // Card payments, sales and policy versions (migrations 22, 23).
  const environment = query.env === 'sandbox' || populated && query.env === undefined && active.key === 'payments' ? 'sandbox' as const : 'live' as const;
  if (active.key === 'payments') {
    const filter: PaymentFilter = query.state && Object.hasOwn(paymentFilters, query.state) ? query.state as PaymentFilter : 'all';
    body = <><PaymentsView base={base} environment={environment} filter={filter} page={1} pageSize={50} orderHref={() => `${base}/payments`} result={scenario === 'error' ? missing : { ok: true, data: demoCardPayments(populated, environment, filter, now) }} />
      {populated && <div className={s.studioBody}><p className={s.meta}>아래는 주문 상세의 결제 영역 예시입니다 (합성 데이터, 실행 안 됨).</p><CardOrderPanel rows={[demoCardRows(now)[0], demoCardRows(now)[4]]} /></div>}</>;
  }
  if (active.key === 'sales') body = <SalesView base={base} range={range} environment={environment} result={scenario === 'error' ? missing : { ok: true, data: demoSales(populated, environment, range) }} />;
  if (active.key === 'settings/payments') body = <PaymentSettingsView result={scenario === 'error' ? missing : { ok: true, data: demoCardSettings(populated) }} deployment={{ on: populated, text: populated ? null : '합성 예시: 키가 없습니다.' }} settings={paymentSettings({})} webhookUrl="https://example.test/api/webhooks/paddle" />;
  if (active.key === 'settings/policies') body = <PoliciesView base={base} now={now} result={scenario === 'error' ? missing : { ok: true, slots: policySlots(demoPolicyRows(populated, now), now), changed: populated ? ['representative'] : [] }} desk={demoPolicyDesk(populated, now)} />;
  if (active.key === 'settings/policies/compare') body = <PolicyCompare slug="refund" base={base} locale="en" ko={{ text: builtIn.refund[0].text.ko, label: '합성 예시' }} other={{ text: { ...builtIn.refund[0].text.en, clauses: builtIn.refund[0].text.en.clauses.slice(0, -1) }, label: '합성 예시, 마지막 조항을 뺌' }} {...(query.with === 'ko' && { same: 'ko' as const, other: { text: { ...builtIn.refund[0].text.ko, clauses: builtIn.refund[0].text.ko.clauses.slice(0, -1).map((clause, n) => (n ? clause : { ...clause, body: [...clause.body, '합성 예시로 더한 문장입니다.'] })) }, label: '합성 예시, 고친 글' } })} />;
  if (active.key === 'settings/policies/edit') body = <PolicyEditor doc={{ ...demoPolicyRows(true, now).find((row) => row.slug === 'refund' && row.locale === 'ko')!, state: 'draft', content: builtIn.refund[0].text.ko }} before={null} seller={null} sources={[]} listHref={`${base}/settings/policies`} previewHref="/refund" compareHref={`${base}/settings/policies/compare`} />;
  // Storefront languages (migration 17): populated = English public, changed by a synthetic operator; empty = Korean only.
  if (active.key === 'settings/languages') body = <LanguagesView result={scenario === 'error' ? { ok: false, code: 'PGRST202' } : { ok: true, rows: languageRows([
    { locale: 'ko', published: true, revision: 0, updated_at: '2026-12-16T00:00:00Z', updated_by: null },
    { locale: 'en', published: scenario === 'populated', revision: scenario === 'populated' ? 1 : 0, updated_at: '2026-12-16T06:05:00Z',
      updated_by: scenario === 'populated' ? { id: '00000000-0000-4000-8000-00000000000a', name: 'Synthetic Operator', email: 'operator@example.test' } : null },
    { locale: 'ja', published: false, revision: 0, updated_at: '2026-12-16T00:00:00Z', updated_by: null },
  ]) }} />;
  if (active.key === 'products/bulk' || active.key === 'products/new') {
    const categories = fixture.categories.ok ? fixture.categories.rows : [];
    body = <ProductRegistration mode={active.key === 'products/new' ? 'single' : 'bulk'} categories={categories} disabled />;
  }
  if (active.key === 'downloads') {
    const sort = parseSort('downloads', query.sort);
    const filter = parseDownloadFilter(query as Record<string, unknown>);
    const list = fixture.attempts(range, product, sort, page, filter);
    const selected = filter.customer && list.ok ? list.rows.find((row) => row.customer?.id === filter.customer)?.customer ?? null : null;
    body = <DownloadsView base={base} range={range} result={fixture.metrics(range, product)} filter={filter} customers={fixture.customers(range, product, filter)}
      activity={filter.view === 'activity' ? fixture.activity(range, product, filter, page) : null}
      selected={selected} productTitle={fixture.products.find((p) => p.slug === product)?.title ?? null}
      products={fixture.products} product={product} sort={sort.key} list={list} />;
  }
  if (active.key === 'refunds') {
    // TEST ONLY: the list, then the detail panel of the first listed request (actions disabled in the review copy).
    const filter = parseRefundFilter(query as Record<string, unknown>);
    const { dates, invalid } = parseRefundDates(query.from, query.to);
    const list = demoRefunds(scenario as Scenario, filter.state, filter.search, dates, now);
    body = <>
      <RefundsView base={base} result={list} state={filter.state} search={filter.search} dates={dates} datesInvalid={invalid} page={1} pageSize={25} />
      {list.ok && list.rows[0] && <div className={s.studioBody}><p className={s.meta}>아래는 목록 첫 요청의 주문 상세 환불 영역 예시입니다 (합성 데이터, 실행 안 됨).</p>
        <RefundPanel detail={demoRefundDetail(list.rows[0], scenario as Scenario, now)} actions={{}} now={now} /></div>}
    </>;
  }
  if (active.key === 'audit') {
    const kind = auditKinds.includes(query.kind ?? '') ? query.kind! : '';
    const sort = parseSort('audit', query.sort);
    body = <AuditView base={base} range={range} kind={kind} sort={sort.key} list={fixture.audit(range, kind, sort, page)} />;
  }
  // Security review states: populated = two factors (replace form), empty = one factor and no spare,
  // error = a replacement stuck after revocation plus a revoked factor still registered (partial failure).
  if (settings) body = <SecurityView factors={fixture.factors} enrollOpen={false} renamed={false} addHref={base} replaceHref={base}
    replacement={fixture.replacement} revoked={fixture.revoked} replaceTarget={query.replace} />;

  return <>
    <nav className={s.reviewBar} aria-label="검토 상태">
      <strong>합성 데이터 검토 화면</strong>
      {scenarios.map((item) => <Link key={item.key} href={`/demo/studio/${item.key}${active.key ? `/${active.key}` : ''}`}
        aria-current={item.key === scenario ? 'page' : undefined}>{item.name}</Link>)}
      {(active.key === '' || active.key === 'analytics') && <>
        <strong>방문 분석</strong>
        {([['', 'Hobby (운영 방식)'], ['hobby-off', 'Hobby · 미설정'], ['api', 'API 모드 (향후)']] as const).map(([mode, name]) =>
          <Link key={mode} href={`${path}${mode ? `?analytics=${mode}` : ''}`} aria-current={(query.analytics ?? '') === mode ? 'page' : undefined}>{name}</Link>)}
      </>}
    </nav>
    <StudioShell base={base} badge="합성 데이터" title={active.name} path={path}
      description="로컬 검토용 합성 데이터입니다. 실제 주문·고객·지표가 아니며 버튼은 실행되지 않습니다.">
      {body}
    </StudioShell>
  </>;
}
