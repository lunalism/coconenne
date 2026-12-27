// SYNTHETIC refund review data for the local Studio copy (/demo/studio/<scenario>/refunds and the summary's refund
// cards). Built from the same generated orders as the rest of /demo/studio (lib/demo/studio-fixtures.ts), so the queue's
// 환불 처리, the refund cards and the refund list describe one business state. Same definitions as the SQL:
//   queue 환불 처리 = orders now in refund_requested (studio_metrics.queue.refund_requested)
//   검토 대기 = requests now requested or reviewing; 승인 · 송금 대기 = requests now approved (studio_refund_metrics)
//   처리 중 (list) = requested + reviewing + approved (studio_refunds counts)
//   환불 완료 / 환불 완료액 = completed requests whose completed_at (the recorded transfer time) is in the KST range.
// Invented names on example.test; no real people, accounts or transfers.
import type { RefundMetrics } from '../admin/metrics.ts';
import type { RefundDates, RefundDetail, RefundList, RefundListRow } from '../admin/refunds.ts';
import type { StudioRange } from '../admin/range.ts';
import { activeRefundStates, refundDueStates, type RefundListState } from '../commerce/refunds.ts';
import { deadlineOf, demoHolidays, dueCounts, inDueState } from './business-days.ts';
import { refundFixtureData, type Scenario } from './studio-fixtures.ts';

const holidays = demoHolidays();
const kstDay = (at: string) => new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10);

const inDue: readonly string[] = refundDueStates;

/** Every synthetic request as a Studio list row, newest first. */
export function demoRefundRows(scenario: Scenario, now = new Date()): RefundListRow[] {
  const { refunds, orders, attempts } = refundFixtureData(scenario, now);
  return refunds.map((r): RefundListRow => {
    const order = orders.find((o) => o.id === r.order_id)!;
    const tries = attempts.filter((a) => a.order_id === order.id);
    const receipts = tries.filter((a) => a.state === 'receipt_verified').map((a) => a.received_at!).sort();
    const deadline = deadlineOf(r, now, holidays);
    return {
      origin: 'customer', hold_reason: null, deadline, needs_check: activeRefundStates.includes(r.state) && (deadline.conditional || !deadline.certain),
      id: r.id, order_id: order.id, order_number: order.order_number, title: order.title_snapshot, colour: null, order_status: order.status,
      customer: order.customer, amount_krw: order.price_krw, paid_amount_krw: order.price_krw, reason: r.reason, customer_note: r.customer_note, state: r.state,
      requested_at: r.requested_at, review_started_at: r.review_started_at, approved_at: r.approved_at, rejected_at: r.rejected_at,
      rejection_reason: r.rejection_reason, completed_at: r.completed_at, migrated: false, receipts_at_request: r.receipts_at_request,
      receipts: receipts.length, first_receipt_at: receipts[0] ?? null, attempts: tries.length,
      earlier_requests: refunds.filter((other) => other.order_id === r.order_id && other.requested_at < r.requested_at).length,
    };
  }).sort((a, b) => b.requested_at.localeCompare(a.requested_at));
}

export function demoRefunds(scenario: Scenario, state: RefundListState, search: string, dates: RefundDates, now = new Date()): RefundList {
  if (scenario === 'error') return { ok: false, code: 'CN_TEST_ONLY_ERROR' };
  const all = demoRefundRows(scenario, now);
  const counts = { requested: 0, reviewing: 0, approved: 0, rejected: 0, completed: 0, all: all.length, ...dueCounts(all) };
  for (const row of all) counts[row.state] += 1;
  const q = search.toLowerCase();
  const picked = all.filter((row) => (state === 'all' || (state === 'open' ? activeRefundStates.includes(row.state) : row.state === state || inDueState(row, state)))
    && (!q || [row.order_number, row.customer.name ?? '', row.customer.email ?? ''].some((v) => v.toLowerCase().includes(q)))
    && (!dates || (kstDay(row.requested_at) >= dates.from && kstDay(row.requested_at) <= dates.to)));
  // Open requests by deadline (the work queue), the other tabs newest first, as studio_refunds.
  if (state === 'open' || inDue.includes(state)) picked.sort((a, b) => a.deadline!.due_on.localeCompare(b.deadline!.due_on) || a.requested_at.localeCompare(b.requested_at));
  return { ok: true, total: picked.length, counts, rows: picked };
}

export function demoRefundMetrics(scenario: Scenario, range: Pick<StudioRange, 'start' | 'end'>, now = new Date()): { ok: true; metrics: RefundMetrics } | { ok: false; code: string } {
  if (scenario === 'error') return { ok: false, code: 'CN_TEST_ONLY_ERROR' };
  const rows = demoRefundRows(scenario, now);
  const inRange = (at: string | null) => !!at && at >= range.start && at < range.end;
  const waiting = rows.filter((r) => r.state === 'requested' || r.state === 'reviewing');
  const approved = rows.filter((r) => r.state === 'approved');
  const completed = rows.filter((r) => r.state === 'completed' && inRange(r.completed_at));
  return { ok: true, metrics: {
    awaiting_review: waiting.length, awaiting_review_oldest: waiting.map((r) => r.requested_at).sort()[0] ?? null,
    approved_waiting: approved.length, approved_oldest: approved.map((r) => r.approved_at!).sort()[0] ?? null,
    completed_count: completed.length, completed_amount_krw: completed.reduce((sum, r) => sum + r.amount_krw, 0),
    rejected_count: rows.filter((r) => r.state === 'rejected' && inRange(r.rejected_at)).length,
    ...dueCounts(rows), calendar_ready: true,
  } };
}

/** The detail panel for one synthetic row (its order's requests, receipts and attempts). */
export function demoRefundDetail(row: RefundListRow, scenario: Scenario = 'populated', now = new Date()): RefundDetail {
  const { refunds, attempts } = refundFixtureData(scenario, now);
  const tries = attempts.filter((a) => a.order_id === row.order_id);
  const receipts = tries.filter((a) => a.state === 'receipt_verified').map((a) => a.received_at!).sort();
  const nowMs = now.getTime();
  return {
    order: { id: row.order_id, order_number: row.order_number, title: row.title, status: row.order_status, price_krw: row.amount_krw,
      created_at: row.requested_at, paid_at: row.requested_at, refunded_at: row.order_status === 'refunded' ? row.completed_at : null, colour: row.colour },
    customer: row.customer, payment: { amount_krw: row.amount_krw, confirmed_at: row.requested_at },
    downloads: { attempts: tries.length, receipts: receipts.length, first_receipt_at: receipts[0] ?? null, last_receipt_at: receipts.at(-1) ?? null,
      failed: tries.filter((a) => a.state === 'failed').length, ambiguous: tries.filter((a) => a.state === 'ambiguous').length,
      expired: tries.filter((a) => (a.state === 'issued' || a.state === 'transferring') && Date.parse(a.expires_at) <= nowMs).length,
      active_until: tries.filter((a) => a.state === 'transferring' && Date.parse(a.expires_at) > nowMs).map((a) => a.expires_at).sort().at(-1) ?? null },
    consents: [{ kind: 'purchase', document_id: 'synthetic-purchase-v1', title: '합성 구매 안내', recorded_at: row.requested_at }],
    requests: refunds.filter((r) => r.order_id === row.order_id).map((r) => ({
      id: r.id, reason: r.reason, customer_note: r.customer_note, state: r.state, amount_krw: row.amount_krw, receipts_at_request: r.receipts_at_request,
      requested_at: r.requested_at, review_started_at: r.review_started_at, approved_at: r.approved_at, rejected_at: r.rejected_at,
      rejection_reason: r.rejection_reason, completed_at: r.completed_at, migrated: false,
      settlement: r.completed_at ? { amount_krw: row.amount_krw, transferred_at: r.completed_at, evidence_ref: 'SYNTHETIC-TRANSFER-REF', recorded_at: r.completed_at } : null,
      notes: [], origin: 'customer' as const, hold_reason: null, deadline: deadlineOf(r, now, holidays),
    })),
  };
}
