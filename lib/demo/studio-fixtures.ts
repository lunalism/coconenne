// SYNTHETIC review data for the local Studio copy at /demo/studio (DEC-047). Not production
// metrics: every order, payment, download and audit row here is generated from a fixed seed.
// Three scenarios: populated (synthetic activity), empty (today's real shape: 12 unpriced drafts,
// no orders, no notices) and error (the aggregate call failed).
// Aggregation follows the same definitions as public.studio_metrics (docs/ANALYTICS.md, Studio metrics v1);
// the SQL itself is what the database tests check.
// Relative .ts imports so node --test can load it (tests/studio-dashboard.test.ts).
import type { PaymentAccountRow } from '@/components/studio-accounts';
import { emptySeller, type SellerValues } from '../commerce/seller.ts';
import type { NoticeDoc } from '../commerce/notices.ts';
import type { CategoryRow } from '../admin/products.ts';
import { lastPage, pageRows, type SortOption } from '../admin/list.ts';
import { issues } from '../catalog.ts';
import type { DailyDownload, DailyPayment, OrderStatus, ProductMetrics, StudioMetrics } from '../admin/metrics.ts';
import { addDays, seoulDate, seoulStart, seoulToday, type StudioRange } from '../admin/range.ts';
import type { ActivityList, AttemptListRow, AuditListRow, CustomerList, List, Metrics, OrderListRow } from '../../components/studio-views.tsx';
import type { ActivityRow, CustomerTotalsRow, DownloadCustomer, DownloadFilter } from '../admin/downloads.ts';
import type { RefundState } from '../commerce/refunds.ts';

export type Scenario = 'populated' | 'empty' | 'error';
export const scenarios: { key: Scenario; name: string }[] = [
  { key: 'populated', name: '합성 기록 있음' }, { key: 'empty', name: '기록 없음 (현재 운영과 같은 상태)' }, { key: 'error', name: '집계 오류' },
];
export const parseScenario = (value: unknown): Scenario => (value === 'empty' || value === 'error' ? value : 'populated');

type Order = OrderListRow & { slug: string; customer: DownloadCustomer };
type Attempt = { id: string; order_id: string; state: 'issued' | 'transferring' | 'receipt_verified' | 'failed' | 'ambiguous'; created_at: string; expires_at: string; received_at: string | null };
/** One refund request of the synthetic dataset (same rules as public.refund_requests): the order is refund_requested exactly
 *  while it has an active request, refunded after a completed one, paid after a rejected one. */
export type RefundSeed = { id: string; order_id: string; state: RefundState; reason: 'change' | 'remedy'; customer_note: string | null; requested_at: string;
  review_started_at: string | null; approved_at: string | null; rejected_at: string | null; rejection_reason: string | null; completed_at: string | null;
  receipts_at_request: number };
type Data = { products: (ProductMetrics & { asset_version_id: string | null })[]; orders: Order[]; confirmations: { order_id: string; amount_krw: number; confirmed_at: string }[];
  attempts: Attempt[]; notices: StudioMetrics['notices']; audit: AuditListRow[]; refunds: RefundSeed[] };

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const iso = (ms: number) => new Date(ms).toISOString();
// SYNTHETIC customers (DEC-082): invented names on the reserved example.test domain. Two have a missing field, shown
// as missing; one has a long address to check wrapping. Not people and not real accounts.
const customers: DownloadCustomer[] = [
  { id: uuid(700), name: '합성 고객 김하늘', email: 'haneul.synthetic@example.test' },
  { id: uuid(701), name: '합성 고객 이바다', email: 'very.long.synthetic.customer.address.for.wrapping@example.test' },
  { id: uuid(702), name: null, email: 'no-name.synthetic@example.test' },
  { id: uuid(703), name: '합성 고객 박들', email: null },
  { id: uuid(704), name: '합성 고객 최노을', email: 'noeul.synthetic@example.test' },
  { id: uuid(705), name: '합성 고객 정솔', email: 'sol.synthetic@example.test' },
];

function generate(scenario: Scenario, now: Date): Data {
  const products = issues.map((issue) => ({
    slug: issue.slug, title: issue.title, status: 'draft' as ProductMetrics['status'], price_krw: null as number | null, has_asset: false,
    asset_version_id: null as string | null, asset_check: null as ProductMetrics['asset_check'],
    orders_created: 0, confirmed_count: 0, confirmed_krw: 0, verified_downloads: 0,
  }));
  if (scenario !== 'populated') return { products, orders: [], confirmations: [], attempts: [], notices: { purchase: null, download: null }, audit: [], refunds: [] };
  // Synthetic diaries (populated only) so the category, date and colour filters have something to show.
  for (const [n, title] of [[1, '합성 다이어리 5년 sage'], [2, '합성 다이어리 상반기 oatmeal'], [3, '합성 만년 다이어리 sage']] as const) {
    products.push({ ...products[0], slug: `diary-00000${n}`, title, status: 'draft', price_krw: null });
  }

  const rand = random(20261215);
  const today = seoulToday(now);
  const priced = products.slice(0, 6);
  priced.forEach((product, i) => {
    product.price_krw = [9900, 9900, 12000, 12000, 8900, 9900][i];
    product.has_asset = true;
    product.asset_version_id = uuid(9000 + i);
    product.status = i < 5 ? 'published' : 'draft';
    product.asset_check = i < 5 ? { ok: true, checked_at: iso(Date.parse(seoulStart(addDays(today, -50))) + i * 3600_000) }
      : { ok: false, checked_at: iso(Date.parse(seoulStart(addDays(today, -3)))) };
  });
  const orders: Order[] = [];
  const confirmations: Data['confirmations'] = [];
  const attempts: Attempt[] = [];
  const audit: AuditListRow[] = [];
  let id = 1;
  for (let day = 44; day >= 0; day--) {
    const perDay = Math.floor(rand() * 4) + (day < 10 ? 1 : 0);
    for (let k = 0; k < perDay; k++) {
      const product = priced[Math.floor(rand() * 5)];
      const created = Date.parse(seoulStart(addDays(today, -day))) + Math.floor((8 + rand() * 15) * 3600_000);
      if (created > now.getTime()) continue;
      const roll = rand();
      let status: OrderStatus = 'awaiting_payment';
      let paid: number | null = null;
      if (day > 1 && roll < 0.72) { status = 'paid'; paid = created + Math.floor((0.5 + rand() * 30) * 3600_000); }
      else if (roll < 0.8 && day > 1) status = 'cancelled';
      if (paid && paid > now.getTime()) { status = 'awaiting_payment'; paid = null; }
      const orderId = uuid(id++);
      const order: Order = {
        id: orderId, slug: product.slug, customer: customers[id % customers.length], order_number: `CN-SYN-${String(id).padStart(4, '0')}`, title_snapshot: product.title, status,
        price_krw: product.price_krw!, created_at: iso(created), paid_at: paid ? iso(paid) : null, refund_requested_at: null, refund_reason: null,
        purchase_notice: 'synthetic-purchase-v1',
        // Synthetic bank-transfer snapshot (no real bank, account or person).
        payment: { bank_name: id % 2 ? '테스트은행' : '예시뱅크', depositor_name: `합성 입금자 ${id}` },
        transfer_reported_at: status === 'awaiting_payment' && id % 3 === 0 ? iso(created + 40 * 60_000) : null,
      };
      if (paid && rand() < 0.08) { order.status = 'refund_requested'; order.refund_requested_at = iso(Math.min(now.getTime() - 3600_000, paid + 86_400_000)); order.refund_reason = 'remedy'; }
      orders.push(order);
      audit.push({ id: audit.length + 1, occurred_at: order.created_at, kind: 'order_created', actor: uuid(500 + id), order: order.order_number, detail: { product: product.slug } });
      if (paid) {
        confirmations.push({ order_id: orderId, amount_krw: order.price_krw, confirmed_at: iso(paid) });
        audit.push({ id: audit.length + 1, occurred_at: iso(paid), kind: 'payment_confirmed', actor: uuid(1), order: order.order_number, detail: { amount_krw: order.price_krw } });
        const tries = 1 + Math.floor(rand() * 2);
        for (let t = 0; t < tries; t++) {
          const start = paid + Math.floor((1 + rand() * 40) * 3600_000) + t * 600_000;
          if (start > now.getTime()) continue;
          const r = rand();
          const state: Attempt['state'] = start > now.getTime() - 60_000 ? 'issued'
            : r < 0.78 ? 'receipt_verified' : r < 0.87 ? 'failed' : r < 0.93 ? 'ambiguous' : r < 0.97 ? 'issued' : 'transferring';
          const attempt: Attempt = { id: uuid(20000 + attempts.length), order_id: orderId, state, created_at: iso(start), expires_at: iso(start + 120_000),
            received_at: state === 'receipt_verified' ? iso(start + 40_000) : null };
          attempts.push(attempt);
          if (['receipt_verified', 'failed', 'ambiguous'].includes(state)) {
            audit.push({ id: audit.length + 1, occurred_at: attempt.received_at ?? iso(start + 90_000), kind: `download_${state}`, actor: uuid(500 + id), order: order.order_number, detail: { attempt: attempt.id } });
          }
        }
      }
    }
  }
  const refunds = refundStates(orders, attempts, audit, now);
  audit.push({ id: audit.length + 1, occurred_at: iso(now.getTime() - 2 * 3600_000), kind: 'studio_mfa_verified', actor: uuid(1), order: null, detail: { factor: uuid(77), new_factor: false } });
  audit.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)).forEach((row, i) => { row.id = i + 1; });
  return {
    products, orders, confirmations, attempts, audit, refunds,
    notices: { purchase: { id: 'synthetic-purchase-v1', activated_at: iso(Date.parse(seoulStart(addDays(today, -60)))) },
      download: { id: 'synthetic-download-v1', activated_at: iso(Date.parse(seoulStart(addDays(today, -60)))) } },
  };
}

/**
 * Refund requests for the synthetic orders, one business state for every Studio view (queue, refund cards, refund list):
 * each refund_requested order gets one active request (requested / reviewing / approved in turn); the most recently paid
 * order with a verified receipt is refunded (completed request); the next gets a rejected request (stays paid); the next
 * had a rejected request and then a new remedy request (refund_requested again). Times never pass `now`.
 */
function refundStates(orders: Order[], attempts: Attempt[], audit: AuditListRow[], now: Date): RefundSeed[] {
  const cap = (ms: number) => iso(Math.min(ms, now.getTime() - 60_000));
  const receipts = (order: Order) => attempts.filter((a) => a.order_id === order.id && a.state === 'receipt_verified');
  const lastActivity = (order: Order) => Math.max(Date.parse(order.paid_at!), ...attempts.filter((a) => a.order_id === order.id).map((a) => Date.parse(a.created_at) + 120_000));
  const rows: RefundSeed[] = [];
  let n = 0;
  const add = (order: Order, state: RefundState, requestedMs: number, extra: Partial<RefundSeed> = {}) => {
    const requested = cap(requestedMs);
    const at = Date.parse(requested);
    const row: RefundSeed = { id: uuid(30000 + n++), order_id: order.id, state, reason: receipts(order).length ? 'remedy' : 'change',
      customer_note: receipts(order).length ? '합성 설명: 일부 페이지가 비어 있습니다.' : null, requested_at: requested,
      review_started_at: ['reviewing', 'approved', 'completed'].includes(state) ? cap(at + 20 * 60_000) : null,
      approved_at: ['approved', 'completed'].includes(state) ? cap(at + 40 * 60_000) : null,
      rejected_at: state === 'rejected' ? cap(at + 30 * 60_000) : null,
      rejection_reason: state === 'rejected' ? '합성 거절 사유: 파일을 다시 확인했으나 문제가 보이지 않습니다.' : null,
      completed_at: state === 'completed' ? cap(at + 3 * 3600_000) : null, receipts_at_request: receipts(order).filter((a) => Date.parse(a.received_at!) < at).length, ...extra };
    rows.push(row);
    audit.push({ id: audit.length + 1, occurred_at: row.requested_at, kind: 'refund_requested', actor: uuid(1), order: order.order_number, detail: { reason: row.reason, refund: row.id } });
    if (row.rejected_at) audit.push({ id: audit.length + 1, occurred_at: row.rejected_at, kind: 'refund_rejected', actor: uuid(1), order: order.order_number, detail: { refund: row.id } });
    if (row.completed_at) audit.push({ id: audit.length + 1, occurred_at: row.completed_at, kind: 'refund_completed', actor: uuid(1), order: order.order_number, detail: { refund: row.id, amount_krw: order.price_krw } });
    return row;
  };
  const active: RefundState[] = ['requested', 'reviewing', 'approved'];
  orders.filter((o) => o.status === 'refund_requested').forEach((order, i) => {
    order.refund_reason = receipts(order).length ? 'remedy' : 'change';
    const row = add(order, active[i % 3], Date.parse(order.refund_requested_at!));
    order.refund_requested_at = row.requested_at;
  });
  const received = orders.filter((o) => o.status === 'paid' && receipts(o).length).sort((a, b) => b.paid_at!.localeCompare(a.paid_at!));
  const [refunded, rejected, again] = received;
  if (refunded) {
    const row = add(refunded, 'completed', lastActivity(refunded) + 3600_000);
    Object.assign(refunded, { status: 'refunded' as OrderStatus, refund_reason: row.reason, refund_requested_at: row.requested_at, refunded_at: row.completed_at });
  }
  if (rejected) {
    const row = add(rejected, 'rejected', lastActivity(rejected) + 3600_000);
    Object.assign(rejected, { refund_reason: row.reason, refund_requested_at: row.requested_at });
  }
  if (again) {
    const first = add(again, 'rejected', lastActivity(again) + 3600_000);
    const second = add(again, 'requested', Date.parse(first.rejected_at!) + 3600_000);
    Object.assign(again, { status: 'refund_requested' as OrderStatus, refund_reason: second.reason, refund_requested_at: second.requested_at });
  }
  return rows;
}

/** The synthetic refund requests with their orders (for lib/demo/refund-fixtures.ts). */
export function refundFixtureData(scenario: Scenario, now = new Date()) {
  const data = generate(scenario, now);
  return { refunds: data.refunds, orders: data.orders, attempts: data.attempts };
}

function outcome(attempt: Attempt, now: Date) {
  if (attempt.state === 'receipt_verified') return 'verified';
  if (attempt.state === 'failed' || attempt.state === 'ambiguous') return attempt.state;
  if (Date.parse(attempt.expires_at) <= now.getTime()) return attempt.state === 'issued' ? 'expired_unstarted' : 'expired_transfer';
  return 'pending';
}
const outcomeLabel: Record<string, string> = {
  verified: '전체 파일 수신 확인', failed: '실패 또는 중단', ambiguous: '확인 불가', expired_unstarted: '만료', expired_transfer: '확인 불가', pending: '수신 확인 대기',
};
/** Same rule as studio_metrics' download queue: paid orders whose attempts all ended unverified, none in progress. */
function unresolved(paid: Order[], all: Attempt[], now: Date) {
  const lasts = paid.map((order) => {
    const mine = all.filter((a) => a.order_id === order.id).map((a) => outcome(a, now));
    if (!mine.length || mine.includes('verified') || mine.includes('pending')) return null;
    return all.filter((a) => a.order_id === order.id).map((a) => a.created_at).sort().at(-1)!;
  }).filter((at): at is string => !!at);
  return { download_unresolved: lasts.length, download_oldest: lasts.sort()[0] ?? null };
}
const tone = (key: string): AttemptListRow['tone'] => (key === 'verified' ? 'ok' : key === 'pending' ? 'info' : 'danger');
const inRange = (instant: string | null, range: StudioRange) => !!instant && instant >= range.start && instant < range.end;

/** Same definitions as public.studio_metrics, over the synthetic rows. */
function aggregate(data: Data, range: StudioRange, product: string, now: Date): StudioMetrics {
  const scoped = data.orders.filter((order) => !product || order.slug === product);
  const byId = new Map(data.orders.map((order) => [order.id, order]));
  const days: string[] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) days.push(day);
  const confirmations = data.confirmations.filter((c) => inRange(c.confirmed_at, range) && scoped.some((o) => o.id === c.order_id));
  const created = scoped.filter((order) => inRange(order.created_at, range));
  const attempts = data.attempts.filter((a) => inRange(a.created_at, range) && scoped.some((o) => o.id === a.order_id))
    .map((a) => ({ ...a, outcome: outcome(a, now), day: seoulDate(a.created_at) }));
  const waits = confirmations.map((c) => (Date.parse(c.confirmed_at) - Date.parse(byId.get(c.order_id)!.created_at)) / 1000).sort((a, b) => a - b);
  const median = waits.length ? (waits.length % 2 ? waits[(waits.length - 1) / 2] : (waits[waits.length / 2 - 1] + waits[waits.length / 2]) / 2) : null;
  const by = (key: string) => attempts.filter((a) => a.outcome === key).length;
  const total = attempts.length;
  const pending = by('pending');
  const verified = by('verified');
  const oldest = (rows: Order[], key: 'created_at' | 'refund_requested_at') => rows.map((row) => row[key]!).sort()[0] ?? null;
  const awaiting = scoped.filter((order) => order.status === 'awaiting_payment');
  const refunds = scoped.filter((order) => order.status === 'refund_requested');
  const rate = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 10000) / 10000);
  return {
    version: 1, timezone: 'Asia/Seoul', generated_at: now.toISOString(),
    range: { from: range.from, to: range.to, start: range.start, end: range.end, product: product || null },
    queue: { awaiting_payment: awaiting.length, awaiting_oldest: oldest(awaiting, 'created_at'), refund_requested: refunds.length, refund_oldest: oldest(refunds, 'refund_requested_at'),
      ...unresolved(scoped.filter((order) => order.status === 'paid'), data.attempts, now) },
    payments: {
      count: confirmations.length, amount_krw: confirmations.reduce((sum, c) => sum + c.amount_krw, 0),
      now_refund_requested: confirmations.filter((c) => byId.get(c.order_id)!.status === 'refund_requested').length,
      wait_median_seconds: median, wait_max_seconds: waits.length ? waits[waits.length - 1] : null,
      daily: days.map((day): DailyPayment => {
        const rows = confirmations.filter((c) => seoulDate(c.confirmed_at) === day);
        return { day, count: rows.length, amount_krw: rows.reduce((sum, c) => sum + c.amount_krw, 0) };
      }),
    },
    orders: {
      created: created.length, paid_rate: rate(created.filter((o) => o.paid_at).length, created.length),
      ...Object.fromEntries((['awaiting_payment', 'paid', 'cancelled', 'refund_requested'] as const).map((key) => [key, created.filter((o) => o.status === key).length])) as Record<OrderStatus, number>,
    },
    downloads: {
      total, verified, verified_orders: new Set(attempts.filter((a) => a.outcome === 'verified').map((a) => a.order_id)).size,
      failed: by('failed'), ambiguous: by('ambiguous'), expired_unstarted: by('expired_unstarted'), expired_transfer: by('expired_transfer'), pending,
      success_rate: rate(verified, total - pending),
      daily: days.map((day): DailyDownload => {
        const rows = attempts.filter((a) => a.day === day);
        return { day, verified: rows.filter((a) => a.outcome === 'verified').length, pending: rows.filter((a) => a.outcome === 'pending').length,
          unverified: rows.filter((a) => a.outcome !== 'verified' && a.outcome !== 'pending').length };
      }),
    },
    notices: data.notices,
    products: data.products.map((product) => {
      const mine = data.orders.filter((o) => o.slug === product.slug);
      const paidHere = data.confirmations.filter((c) => inRange(c.confirmed_at, range) && mine.some((o) => o.id === c.order_id));
      return { ...product, orders_created: mine.filter((o) => inRange(o.created_at, range)).length, confirmed_count: paidHere.length,
        confirmed_krw: paidHere.reduce((sum, c) => sum + c.amount_krw, 0),
        verified_downloads: data.attempts.filter((a) => a.state === 'receipt_verified' && inRange(a.created_at, range) && mine.some((o) => o.id === a.order_id)).length };
    }).sort((a, b) => a.slug.localeCompare(b.slug)),
    recent_orders: [...scoped].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8)
      .map((o) => ({ id: o.id, order_number: o.order_number, title: o.title_snapshot, status: o.status, price_krw: o.price_krw, created_at: o.created_at, paid_at: o.paid_at })),
  };
}

const failed = { ok: false as const, code: 'SYNTHETIC_ERROR' };
const noFilter: DownloadFilter = { search: '', result: '', customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false };
const resultOf = (key: string) => (key === 'verified' ? 'verified' : key === 'pending' ? 'pending' : 'unverified');

/** Order like the database query: the chosen column, then id as a tiebreak, in the same direction. */
function by<T>(sort: SortOption, value: (row: T) => string | number, id: (row: T) => string | number) {
  const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
  return (a: T, b: T) => (sort.ascending ? 1 : -1) * (cmp(value(a), value(b)) || cmp(id(a), id(b)));
}
/** Same paging as the Studio pages: PAGE_SIZE rows, a page past the end shows the last page. */
function slice<T>(rows: T[], page: number) {
  const shown = Math.min(page, lastPage(rows.length));
  const { from, to } = pageRows(shown);
  return { ok: true as const, total: rows.length, page: shown, rows: rows.slice(from, to + 1) };
}

/** Everything a /demo/studio page needs, for one scenario. */
export function studioFixture(scenario: Scenario, now = new Date()) {
  const data = generate(scenario, now);
  const orderOf = new Map(data.orders.map((order) => [order.id, order]));
  const scoped = (range: StudioRange, product: string, filter: DownloadFilter) => {
    const needle = filter.search.toLowerCase();
    return data.attempts.map((a) => ({ ...a, order: orderOf.get(a.order_id)! })).filter((a) => inRange(a.created_at, range)
      && (!product || a.order.slug === product) && (!filter.customer || a.order.customer.id === filter.customer)
      && (!filter.result || resultOf(outcome(a, now)) === filter.result)
      && (!needle || [a.order.order_number, a.order.customer.name, a.order.customer.email].some((v) => v?.toLowerCase().includes(needle))));
  };
  return {
    products: data.products.map(({ slug, title }) => ({ slug, title })),
    metrics: (range: StudioRange, product = ''): Metrics => (scenario === 'error' ? failed : { ok: true, metrics: aggregate(data, range, product, now) }),
    orders: (range: StudioRange, product: string, status: string, open: boolean, sort: SortOption, page: number): List<OrderListRow> => {
      if (scenario === 'error') return failed;
      const rows = data.orders.filter((o) => (open || inRange(o.created_at, range)) && (!product || o.slug === product) && (!status || o.status === status))
        .sort(by(sort, (o) => (sort.column === 'price_krw' ? o.price_krw : o.created_at), (o) => o.id));
      return slice(rows, page);
    },
    attempts: (range: StudioRange, product: string, sort: SortOption, page: number, filter: DownloadFilter = noFilter): List<AttemptListRow> => {
      if (scenario === 'error') return failed;
      const rows = scoped(range, product, filter).sort(by(sort, (a) => a.created_at, (a) => a.id))
        .map((a) => ({ id: a.id, order_number: a.order.order_number, title: a.order.title_snapshot, customer: a.order.customer,
          outcome: outcomeLabel[outcome(a, now)], tone: tone(outcome(a, now)), created_at: a.created_at, received_at: a.received_at }));
      return slice(rows, page);
    },
    /** Same definitions as public.studio_download_activity: request and receipt from the attempts, plus SYNTHETIC save
     * clicks (one after each verified receipt of every third order, a second click on every sixth). */
    activity: (range: StudioRange, product: string, filter: DownloadFilter, page: number): ActivityList => {
      if (scenario === 'error') return failed;
      const events: (ActivityRow & { rank: number })[] = [];
      for (const a of scoped(range, product, filter)) {
        const base = { attempt_id: a.id, order_number: a.order.order_number, title: a.order.title_snapshot, state: a.state, expires_at: a.expires_at, customer: a.order.customer };
        events.push({ ...base, kind: 'request', rank: 1, id: a.id, at: a.created_at });
        if (a.state === 'receipt_verified' && a.received_at) {
          events.push({ ...base, kind: 'receipt', rank: 2, id: a.id, at: a.received_at });
          const n = Number.parseInt(a.order_id.slice(-6), 16);
          if (n % 3 === 0) events.push({ ...base, kind: 'save', rank: 3, id: `${a.id}-s1`, at: iso(Date.parse(a.received_at) + 9_000) });
          if (n % 6 === 0) events.push({ ...base, kind: 'save', rank: 3, id: `${a.id}-s2`, at: iso(Date.parse(a.received_at) + 64_000) });
        }
      }
      const dir = filter.newestFirst ? -1 : 1;
      events.sort((x, y) => dir * (x.at.localeCompare(y.at) || x.rank - y.rank || x.id.localeCompare(y.id)));
      const sliced = slice(events.map(({ rank, ...row }) => row), page);
      return { ok: true, page: sliced.page, data: { total: events.length, rows: sliced.rows, saves_since: data.attempts.length ? iso(now.getTime() - 20 * 86_400_000) : null,
        counts: { events: events.length, requests: events.filter((e) => e.kind === 'request').length, receipts: events.filter((e) => e.kind === 'receipt').length,
          saves: events.filter((e) => e.kind === 'save').length } } };
    },
    /** Same definitions as public.studio_download_customers (migration 15): per customer over every matching attempt. */
    customers: (range: StudioRange, product: string, filter: DownloadFilter = noFilter): CustomerList => {
      if (scenario === 'error') return failed;
      const matching = scoped(range, product, { ...filter, customer: '' });
      const groups = new Map<string, typeof matching>();
      for (const a of matching) groups.set(a.order.customer.id, [...(groups.get(a.order.customer.id) ?? []), a]);
      const rows: CustomerTotalsRow[] = [...groups.values()].map((mine) => ({
        ...mine[0].order.customer, orders: new Set(mine.map((a) => a.order_id)).size, attempts: mine.length,
        verified: mine.filter((a) => a.state === 'receipt_verified').length,
        last_received_at: mine.map((a) => a.received_at).filter((at): at is string => !!at).sort().at(-1) ?? null,
        last_attempt_at: mine.map((a) => a.created_at).sort().at(-1)!,
      })).sort((x, y) => y.last_attempt_at.localeCompare(x.last_attempt_at) || x.id.localeCompare(y.id));
      const shown = Math.min(filter.customerPage, lastPage(rows.length));
      const { from, to } = pageRows(shown);
      return { ok: true, page: shown, data: { total: rows.length, rows: rows.slice(from, to + 1), totals: {
        customers: rows.length, orders: new Set(matching.map((a) => a.order_id)).size, attempts: matching.length,
        verified: matching.filter((a) => a.state === 'receipt_verified').length } } };
    },
    audit: (range: StudioRange, kind: string, sort: SortOption, page: number): List<AuditListRow> => {
      if (scenario === 'error') return failed;
      const rows = data.audit.filter((row) => inRange(row.occurred_at, range) && (!kind || row.kind === kind)).sort(by(sort, (row) => row.id, (row) => row.id));
      return slice(rows, page);
    },
    factors: scenario === 'populated'
      ? [{ id: uuid(77), label: '합성 · 기본 인증 앱', approved_at: iso(now.getTime() - 3 * 86_400_000) }, { id: uuid(78), label: '합성 · 예비 인증 앱', approved_at: iso(now.getTime() - 3 * 86_400_000 + 120_000) }]
      : [{ id: uuid(77), label: '합성 · 기본 인증 앱', approved_at: iso(now.getTime() - 3 * 86_400_000) }],
    replacement: scenario === 'error'
      ? { id: uuid(90), stage: 'revoked' as const, retained: uuid(77), target: uuid(78), expires_at: iso(now.getTime() + 10 * 60_000), this_session: true, can_enroll: false }
      : null,
    accounts: scenario === 'error' ? { ok: false as const, code: 'PGRST202' } : { ok: true as const, rows: scenario === 'empty' ? [] : syntheticAccounts(now) },
    categories: scenario === 'error' ? { ok: false as const, code: 'PGRST202' } : { ok: true as const, rows: syntheticCategories(scenario, now) },
    revoked: scenario === 'error' ? [{ id: uuid(78), label: '합성 · 잃어버린 인증 앱', revoked_at: iso(now.getTime() - 5 * 60_000) }] : [],
    // Seller details (migration 9): populated = every field set (synthetic), empty = nothing saved yet, error = read failed.
    seller: scenario === 'error' ? { ok: false as const, code: 'PGRST202' }
      : { ok: true as const, values: scenario === 'populated' ? syntheticSeller() : emptySeller(), revision: scenario === 'populated' ? 3 : 0,
        updated_at: scenario === 'populated' ? iso(now.getTime() - 86_400_000) : null },
    // Notice versions (migration 10): populated = an active, a retired and a draft version (synthetic text), empty = none.
    notices: scenario === 'error' ? { ok: false as const, code: 'PGRST202' }
      : { ok: true as const, docs: scenario === 'populated' ? syntheticNotices(now) : [], published: scenario === 'populated' ? 4 : 0, paid: scenario === 'populated' ? 12 : 0 },
  };
}

/** Synthetic seller details for the review copy: not a real business, person, number or address. */
function syntheticSeller(): SellerValues {
  return {
    business_name: '합성상점 코코', representative: '합성 대표자', business_number: '000-00-00001', address: '합성시 예시구 테스트로 1, 2층',
    mail_order_number: '제0000-합성-00001호', registration_authority: '합성구청', support_phone: '02-000-0000', support_email: 'help@example.test',
    support_hours: '합성 응대 시간 안내 문구', confirmation_timing: '합성 입금 확인 안내 문구', closed_days: '합성 휴무 안내 문구',
    business_name_en: 'Synthetic Shop Coco', representative_en: 'Synthetic Representative', address_en: '1 Test-ro, Example-gu, Synthetic City',
    privacy_officer: '합성 담당자', privacy_phone: null, privacy_email: 'privacy@example.test', business_name_ja: null, representative_ja: null, address_ja: null,
  };
}

/** Synthetic payment accounts for the review copy: never a real bank account. */
function syntheticAccounts(now: Date): PaymentAccountRow[] {
  const at = (days: number) => iso(now.getTime() - days * 86_400_000);
  return [
    { id: uuid(301), bank_name: '테스트은행', account_number: '000-0000-0001', account_holder: '합성 예금주', status: 'active', sort_order: 1, created_at: at(30), updated_at: at(2), archived_at: null, order_count: 41 },
    { id: uuid(302), bank_name: '예시뱅크', account_number: '0000-00-0000002', account_holder: '합성 상호', status: 'active', sort_order: 2, created_at: at(30), updated_at: at(30), archived_at: null, order_count: 37 },
    { id: uuid(303), bank_name: '샘플저축', account_number: '000000-00-000003', account_holder: '합성 예금주', status: 'inactive', sort_order: 3, created_at: at(1), updated_at: at(1), archived_at: null, order_count: 0 },
    { id: uuid(304), bank_name: '옛테스트은행', account_number: '000-000-000004', account_holder: '합성 예금주', status: 'archived', sort_order: 4, created_at: at(60), updated_at: at(20), archived_at: at(20), order_count: 12 },
  ];
}

/** Synthetic categories: the three starting ones (with synthetic counts when populated) and one archived example. */
function syntheticCategories(scenario: Scenario, now: Date): CategoryRow[] {
  const at = (days: number) => iso(now.getTime() - days * 86_400_000);
  const populated = scenario === 'populated';
  const rows: CategoryRow[] = [
    { id: uuid(401), code: 'handwriting', name: '손글씨 교재', kind: 'workbook', status: 'active', sort_order: 1, next_number: populated ? 3 : 1, product_count: populated ? 14 : 12, created_at: at(40), archived_at: null },
    { id: uuid(402), code: 'diary', name: '다이어리 PDF', kind: 'diary', status: 'active', sort_order: 2, next_number: populated ? 4 : 1, product_count: populated ? 3 : 0, created_at: at(40), archived_at: null },
    { id: uuid(403), code: 'font', name: '폰트', kind: 'font', status: 'active', sort_order: 3, next_number: 1, product_count: 0, created_at: at(40), archived_at: null },
  ];
  if (populated) rows.push({ id: uuid(404), code: 'planner', name: '플래너 (합성)', kind: 'workbook', status: 'archived', sort_order: 4, next_number: 3, product_count: 2, created_at: at(30), archived_at: at(5) });
  return rows;
}

/** Synthetic category and details for the demo product list (DEC-054): issues get their month, no year. */
export function demoProductDetails(scenario: Scenario, slugs: readonly string[]) {
  const diary: Record<string, { duration_months: number | null; dated: boolean; year_from: number | null; month_from: number | null; year_to: number | null; month_to: number | null; colour: string }> = {
    'diary-000001': { duration_months: null, dated: true, year_from: 2027, month_from: null, year_to: 2031, month_to: null, colour: 'sage' },
    'diary-000002': { duration_months: 6, dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 6, colour: 'oatmeal' },
    'diary-000003': { duration_months: 60, dated: false, year_from: null, month_from: null, year_to: null, month_to: null, colour: 'sage' },
  };
  type Detail = { description: string | null; cover_path: string | null; sort_order: number; category: string; duration_months: number | null;
    dated: boolean | null; year_from: number | null; month_from: number | null; year_to: number | null; month_to: number | null; colour: string | null;
    issue_year: number | null; issue_month: number | null };
  return new Map<string, Detail>(slugs.map((slug, index): [string, Detail] => {
    const base = { description: scenario === 'populated' || index % 2 ? '합성 소개 문구' : null, cover_path: scenario === 'populated' && !diary[slug] ? `/covers/${slug}.jpg` : null,
      sort_order: index + 1, issue_year: null, issue_month: null as number | null };
    const d = diary[slug];
    if (d) return [slug, { ...base, category: 'diary', ...d }];
    const month = /^bimoji-monthly-(\d{2})$/.exec(slug);
    return [slug, { ...base, category: 'handwriting', issue_month: month ? Number(month[1]) : null,
      duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null, colour: null }];
  }));
}

/** Synthetic notice versions for the review copy (TEST ONLY text, not legal text; hashes are placeholders). */
function syntheticNotices(now: Date): NoticeDoc[] {
  const at = (days: number) => iso(now.getTime() - days * 86_400_000);
  const doc = (id: string, kind: NoticeDoc['kind'], status: NoticeDoc['status'], n: number, extra: Partial<NoticeDoc>): NoticeDoc => ({
    id, kind, status, title: `합성 ${kind === 'purchase' ? '구매' : '다운로드'} 안내 ${n}`,
    body: `TEST ONLY 검토용 합성 문구 ${n}입니다. 실제 안내가 아닙니다.\n- 줄바꿈이 그대로 보이는지 확인하는 둘째 줄\n- 셋째 줄`,
    body_sha256: String(n).repeat(64).slice(0, 64), approval_note: null, created_at: at(40), activated_at: null, retired_at: null, accepted: 0, ...extra,
  });
  return [
    doc('synthetic-purchase-v2', 'purchase', 'active', 2, { approval_note: 'TEST ONLY 합성 승인 기록', activated_at: at(10), accepted: 7 }),
    doc('synthetic-purchase-v3', 'purchase', 'draft', 3, { created_at: at(1) }),
    doc('synthetic-purchase-v1', 'purchase', 'retired', 1, { approval_note: 'TEST ONLY 합성 승인 기록', activated_at: at(30), retired_at: at(10), accepted: 34 }),
    doc('synthetic-download-v1', 'download', 'active', 4, { approval_note: 'TEST ONLY 합성 승인 기록', activated_at: at(30), accepted: 19 }),
  ];
}
