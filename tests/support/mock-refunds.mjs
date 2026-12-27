// TEST ONLY stand-in for refund management (migration 16) in the local mock Supabase: public.refund_requests reads,
// request_refund and the studio_refund_* functions, mirroring the SQL rules (state machine, full amount, KST transfer
// time window, immutability of final rows, operator-only functions). Synthetic data only; nothing leaves the process.
import { randomUUID } from 'node:crypto';
import { deadlineOf, dueCounts, inDueState } from '../../lib/demo/business-days.ts';

const MAX_NOTE = 500;
const MAX_OPERATOR = 1000;
const ACTIVE = ['requested', 'reviewing', 'approved'];
const bad = /[\u0001-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/u;
const text = (value, max) => {
  const t = String(value ?? '').trim();
  if (!t) return null;
  return [...t].length > max || bad.test(t) ? 'invalid' : t;
};
const receiptsOf = (order) => (order.attempts ?? []).filter((a) => a.state === 'receipt_verified');
const customerColumns = ['id', 'order_id', 'reason', 'customer_note', 'state', 'amount_krw', 'requested_at', 'review_started_at', 'approved_at', 'rejected_at', 'rejection_reason', 'completed_at'];
const pick = (row) => Object.fromEntries(customerColumns.map((key) => [key, row[key]]));
const newRequest = (order, user, reason, note, at = new Date().toISOString()) => ({
  id: randomUUID(), order_id: order.id, user_id: user, reason, customer_note: note, state: 'requested', amount_krw: order.payment?.amount_krw ?? order.price_krw,
  receipts_at_request: receiptsOf(order).length, requested_at: at, review_started_at: null, approved_at: null, rejected_at: null,
  rejection_reason: null, completed_at: null, migrated: false, settlement: null, notes: [], origin: 'customer', basis_at: null, hold_reason: null, hold_at: null,
});

/** Customer request (public.request_refund). Returns the answer to send, or an error code. */
export function requestRefund(shop, order, user, args, audit) {
  if (['cancelled', 'refund_requested', 'refunded'].includes(order.status)) return { value: order.status };
  if (!['change', 'remedy'].includes(args.p_reason)) return { error: 'CN_REASON_REQUIRED' };
  const note = text(args.p_note, MAX_NOTE);
  if (note === 'invalid') return { error: 'CN_REFUND_NOTE_INVALID' };
  if (order.status === 'awaiting_payment') {
    Object.assign(order, { status: 'cancelled', refund_reason: args.p_reason, cancel_reason: 'customer', cancelled_at: new Date().toISOString() });
    audit('cancelled', {});
    return { value: 'cancelled' };
  }
  if (args.p_reason === 'change' && receiptsOf(order).length > 0) return { error: 'CN_CHANGE_OF_MIND_RESTRICTED' };
  const row = newRequest(order, user, args.p_reason, note);
  (shop.refunds ??= []).push(row);
  Object.assign(order, { status: 'refund_requested', refund_reason: args.p_reason, refund_requested_at: row.requested_at });
  audit('refund_requested', { reason: args.p_reason, refund: row.id, note: !!note });
  return { value: 'refund_requested' };
}

/** Handles refund reads and operator functions. Returns true if handled. */
export function handleRefunds({ shop, path, request, url, send, response, operator, user, args, holidays, audit, err }) {
  shop.refunds ??= [];
  // Deadline facts as migration 20 adds them (same rule as the review copy, lib/demo/business-days.ts).
  const due = (row) => {
    const deadline = deadlineOf(row, new Date(), holidays);
    return { origin: row.origin, hold_reason: row.hold_reason, deadline,
      needs_check: ACTIVE.includes(row.state) && (deadline.conditional || !deadline.certain || !!shop.shopOrders.find((o) => o.id === row.order_id)?.customer_closed) };
  };
  const customerOf = (order) => ({ id: order.user_id, name: order.customer_name ?? 'TEST ONLY 고객', email: order.customer_email ?? 'reader@example.test', closed: !!order.customer_closed });
  if (path === '/rest/v1/refund_requests' && request.method === 'GET') {
    const mine = (row) => operator || row.user_id === user;
    let rows = shop.refunds.filter(mine);
    const order = url.searchParams.get('order_id');
    if (order?.startsWith('eq.')) rows = rows.filter((row) => row.order_id === order.slice(3));
    rows = [...rows].sort((a, b) => a.requested_at.localeCompare(b.requested_at)).map((row) => (operator ? row : pick(row)));
    send(response, 200, rows);
    return true;
  }
  if (!path.startsWith('/rest/v1/rpc/')) return false;
  const name = path.slice('/rest/v1/rpc/'.length);
  if (!name.startsWith('studio_refund')) return false;
  if (!operator) return err('CN_ADMIN_REQUIRED'), true;
  const a = args;
  const now = new Date().toISOString();
  const orderOf = (row) => shop.shopOrders.find((o) => o.id === row.order_id);
  const find = () => shop.refunds.find((row) => row.id === a.p_refund);
  const note = (row, value, max = MAX_OPERATOR) => {
    const t = text(value, max);
    if (t === 'invalid') return 'invalid';
    if (t) row.notes.push({ body: t, written_at: now });
    return t;
  };

  if (name === 'studio_refunds') {
    const state = a.p_state ?? 'open';
    if (!['open', 'all', 'requested', 'reviewing', 'approved', 'rejected', 'completed', 'overdue', 'due_today', 'due_next', 'needs_check'].includes(state)) return err('CN_FILTER_INVALID'), true;
    if ((a.p_from == null) !== (a.p_to == null)) return err('CN_RANGE_INVALID'), true;
    const q = String(a.p_search ?? '').trim().toLowerCase();
    const kstDay = (at) => new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10);
    const counts = { requested: 0, reviewing: 0, approved: 0, rejected: 0, completed: 0, all: shop.refunds.length, ...dueCounts(shop.refunds.map(due)) };
    for (const row of shop.refunds) counts[row.state] += 1;
    const rows = shop.refunds.map((row) => {
      const order = orderOf(row);
      const receipts = receiptsOf(order);
      return {
        id: row.id, order_id: row.order_id, order_number: order.order_number, title: order.title_snapshot, colour: order.colour ?? null, order_status: order.status,
        customer: customerOf(order), ...due(row),
        amount_krw: row.amount_krw, paid_amount_krw: order.payment?.amount_krw ?? null, reason: row.reason, customer_note: row.customer_note, state: row.state,
        requested_at: row.requested_at, review_started_at: row.review_started_at, approved_at: row.approved_at, rejected_at: row.rejected_at,
        rejection_reason: row.rejection_reason, completed_at: row.completed_at, migrated: row.migrated, receipts_at_request: row.receipts_at_request,
        receipts: receipts.length, first_receipt_at: receipts.map((r) => r.received_at).sort()[0] ?? null, attempts: (order.attempts ?? []).length,
        earlier_requests: shop.refunds.filter((other) => other.order_id === row.order_id && other.requested_at < row.requested_at).length,
      };
    }).filter((row) => (state === 'all' || (state === 'open' ? ACTIVE.includes(row.state) : row.state === state || inDueState(row, state)))
      && (!q || [row.order_number, row.customer.name, row.customer.email].some((v) => String(v).toLowerCase().includes(q)))
      && (a.p_from == null || (kstDay(row.requested_at) >= a.p_from && kstDay(row.requested_at) <= a.p_to)))
      .sort((x, y) => (!['all', 'rejected', 'completed'].includes(state) ? x.deadline.due_on.localeCompare(y.deadline.due_on) || x.requested_at.localeCompare(y.requested_at) : y.requested_at.localeCompare(x.requested_at)));
    const offset = a.p_offset ?? 0; const limit = a.p_limit ?? 50;
    return send(response, 200, { total: rows.length, counts, rows: rows.slice(offset, offset + limit) }), true;
  }
  if (name === 'studio_refund_detail') {
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!order) return err('CN_ORDER_NOT_FOUND'), true;
    const attempts = order.attempts ?? [];
    const receipts = receiptsOf(order).map((r) => r.received_at).sort();
    const nowMs = Date.now();
    return send(response, 200, {
      order: { id: order.id, order_number: order.order_number, title: order.title_snapshot, status: order.status, price_krw: order.price_krw,
        created_at: order.created_at, paid_at: order.paid_at, refunded_at: order.refunded_at ?? null, colour: order.colour ?? null },
      customer: customerOf(order),
      payment: order.paid_at ? { amount_krw: order.payment?.amount_krw ?? order.price_krw, confirmed_at: order.paid_at } : null,
      downloads: { attempts: attempts.length, receipts: receipts.length, first_receipt_at: receipts[0] ?? null, last_receipt_at: receipts.at(-1) ?? null,
        failed: attempts.filter((x) => x.state === 'failed').length, ambiguous: attempts.filter((x) => x.state === 'ambiguous').length,
        expired: attempts.filter((x) => ['issued', 'transferring'].includes(x.state) && Date.parse(x.expires_at) <= nowMs).length,
        active_until: attempts.filter((x) => x.state === 'transferring' && Date.parse(x.expires_at) > nowMs).map((x) => x.expires_at).sort().at(-1) ?? null },
      consents: [{ kind: 'purchase', document_id: order.consent_doc ?? 'mock-purchase-v1', title: 'TEST ONLY 구매 안내', recorded_at: order.created_at }],
      requests: shop.refunds.filter((row) => row.order_id === order.id).map((row) => { const { user_id, needs_check, ...rest } = { ...row, ...due(row) }; return rest; }),
    }), true;
  }
  if (name === 'studio_refund_metrics') {
    const start = a.p_from ? Date.parse(`${a.p_from}T00:00:00+09:00`) : -Infinity;
    const end = a.p_to ? Date.parse(`${a.p_to}T00:00:00+09:00`) + 86_400_000 : Infinity;
    const inRange = (at) => at && Date.parse(at) >= start && Date.parse(at) < end;
    const waiting = shop.refunds.filter((r) => r.state === 'requested' || r.state === 'reviewing');
    const approved = shop.refunds.filter((r) => r.state === 'approved');
    const completed = shop.refunds.filter((r) => r.state === 'completed' && inRange(r.completed_at));
    // TEST ONLY: `refundMetricsPatch` (set through /__control shop) overrides figures for layout checks with large values.
    return send(response, 200, {
      awaiting_review: waiting.length, awaiting_review_oldest: waiting.map((r) => r.requested_at).sort()[0] ?? null,
      approved_waiting: approved.length, approved_oldest: approved.map((r) => r.approved_at).sort()[0] ?? null,
      completed_count: completed.length, completed_amount_krw: completed.reduce((sum, r) => sum + r.amount_krw, 0),
      rejected_count: shop.refunds.filter((r) => r.state === 'rejected' && inRange(r.rejected_at)).length,
      ...dueCounts(shop.refunds.map(due)), calendar_ready: true,
      ...(shop.refundMetricsPatch ?? {}),
    }), true;
  }

  if (name === 'studio_refund_open_closed') {
    const order = shop.shopOrders.find((o) => o.id === a.p_order);
    if (!order?.customer_closed) return err('CN_ACCOUNT_NOT_CLOSED'), true;
    if (order.status !== 'paid') return err('CN_REFUND_STATE'), true;
    if (a.p_reason === 'change' && receiptsOf(order).length > 0) return err('CN_CHANGE_OF_MIND_RESTRICTED'), true;
    const made = { ...newRequest(order, order.user_id, a.p_reason, null), origin: 'operator', basis_at: a.p_received_at };
    if (!note(made, a.p_note)) return err('CN_REFUND_NOTE_INVALID'), true;
    shop.refunds.push(made);
    Object.assign(order, { status: 'refund_requested', refund_reason: a.p_reason, refund_requested_at: made.requested_at });
    audit('refund_requested', { refund: made.id, origin: 'operator' });
    return send(response, 200, made.id), true;
  }
  const row = find();
  if (!row) return err('CN_REFUND_NOT_FOUND'), true;
  if (name === 'studio_refund_hold') {
    if (!ACTIVE.includes(row.state)) return err('CN_REFUND_STATE'), true;
    const reason = text(a.p_reason, 500);
    if (reason === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    Object.assign(row, { hold_reason: reason, hold_at: reason ? now : null });
    audit('refund_hold_noted', { refund: row.id, set: !!reason });
    return send(response, 200, true), true;
  }
  const order = orderOf(row);
  if (name === 'studio_refund_note') {
    const t = text(a.p_note, MAX_OPERATOR);
    if (!t || t === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    row.notes.push({ body: t, written_at: now });
    return send(response, 200, null), true;
  }
  if (name === 'studio_refund_begin_review') {
    if (row.state === 'reviewing') return send(response, 200, 'reviewing'), true;
    if (row.state !== 'requested') return err('CN_REFUND_STATE'), true;
    if (note(row, a.p_note) === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    Object.assign(row, { state: 'reviewing', review_started_at: now });
    audit('refund_review_started', { refund: row.id });
    return send(response, 200, 'reviewing'), true;
  }
  if (name === 'studio_refund_approve') {
    if (row.state === 'approved') return send(response, 200, 'approved'), true;
    if (!['requested', 'reviewing'].includes(row.state)) return err('CN_REFUND_STATE'), true;
    if (note(row, a.p_note) === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    Object.assign(row, { state: 'approved', approved_at: now });
    audit('refund_approved', { refund: row.id, amount_krw: row.amount_krw });
    return send(response, 200, 'approved'), true;
  }
  if (name === 'studio_refund_reject') {
    const reason = text(a.p_reason, 500);
    if (!reason || reason === 'invalid') return err('CN_REJECTION_REASON_REQUIRED'), true;
    if (row.state === 'rejected') return send(response, 200, 'rejected'), true;
    if (!['requested', 'reviewing'].includes(row.state)) return err('CN_REFUND_STATE'), true;
    if (row.reason === 'change' && row.receipts_at_request === 0) return err('CN_REFUND_REJECT_NOT_ALLOWED'), true;
    if (note(row, a.p_note) === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    Object.assign(row, { state: 'rejected', rejected_at: now, rejection_reason: reason });
    if (order.status === 'refund_requested') order.status = 'paid';
    audit('refund_rejected', { refund: row.id });
    return send(response, 200, 'rejected'), true;
  }
  if (name === 'studio_refund_complete') {
    if (a.p_confirmed !== true) return err('CN_TRANSFER_CONFIRM_REQUIRED'), true;
    if (row.state === 'completed') return send(response, 200, 'already_completed'), true;
    if (row.state !== 'approved') return err('CN_REFUND_NOT_APPROVED'), true;
    if (order.status !== 'refund_requested') return err('CN_REFUND_STATE'), true;
    if (a.p_amount_krw !== row.amount_krw) return err('CN_REFUND_AMOUNT_MISMATCH'), true;
    const at = Date.parse(a.p_transferred_at);
    const floor = Math.floor(Date.parse(row.requested_at) / 60_000) * 60_000;
    if (!Number.isFinite(at) || at > Date.now() + 5 * 60_000 || at < floor) return err('CN_TRANSFER_TIME_INVALID'), true;
    const ref = text(a.p_evidence_ref, 200);
    if (!ref || ref === 'invalid') return err('CN_EVIDENCE_REQUIRED'), true;
    if ((order.attempts ?? []).some((x) => x.state === 'transferring' && Date.parse(x.expires_at) > Date.now())) return err('CN_REFUND_TRANSFER_ACTIVE'), true;
    if (note(row, a.p_note) === 'invalid') return err('CN_REFUND_NOTE_INVALID'), true;
    const iso = new Date(at).toISOString();
    Object.assign(row, { state: 'completed', completed_at: iso, settlement: { amount_krw: row.amount_krw, transferred_at: iso, evidence_ref: ref, recorded_at: now } });
    Object.assign(order, { status: 'refunded', refunded_at: iso });
    audit('refund_completed', { refund: row.id, amount_krw: row.amount_krw });
    return send(response, 200, 'completed'), true;
  }
  return false;
}

/**
 * TEST ONLY: synthetic orders of the mock customer in every refund state, for the browser suite and the local owner
 * preview. Clearly labelled; amounts are small; transfer references are fake. Returns the created order ids by key.
 */
export function seedRefundOrders(shop, user) {
  shop.refunds ??= [];
  const hour = 3600_000;
  const at = (h) => new Date(Date.now() - h * hour).toISOString();
  const account = shop.accounts[0] ?? { id: '0a0a0a0a-0000-4000-8000-00000000a001', bank_name: '테스트은행', account_number: '000-0000-0001', account_holder: '합성 예금주' };
  const made = {};
  const specs = [
    ['paid_open', 'TEST ONLY 환불 전 — 수신 확인 없음 (단순 변심 가능)', 1500, null, []],
    ['paid_received', 'TEST ONLY 수신 확인 후 — 구제 요청만 가능', 1500, null, [{ state: 'receipt_verified', h: 20 }, { state: 'failed', h: 21 }]],
    ['requested', 'TEST ONLY 환불 요청 접수', 1500, 'requested', [{ state: 'failed', h: 30 }]],
    ['reviewing', 'TEST ONLY 2027 만년형 다이어리 먼슬리 12개월 날짜 없음 더스티 블루 — 아주 긴 상품명이 좁은 화면에서 자연스럽게 줄바꿈되는지 확인하는 합성 주문', 9900, 'reviewing', [{ state: 'receipt_verified', h: 40 }, { state: 'ambiguous', h: 41 }], 'dusty_blue'],
    ['approved', 'TEST ONLY 환불 승인 · 송금 대기', 1500, 'approved', []],
    ['rejected', 'TEST ONLY 환불 요청 거절 후 다시 받기', 1500, 'rejected', [{ state: 'receipt_verified', h: 50 }]],
    ['completed', 'TEST ONLY 환불 완료', 1500, 'completed', [{ state: 'receipt_verified', h: 60 }]],
  ];
  specs.forEach(([key, title, price, state, attempts, colour], index) => {
    const id = randomUUID();
    const created = at(100 - index);
    const order = {
      id, consent_doc: 'mock-purchase-v1', order_number: `CN-261214-TESTR${String(index + 1).padStart(3, '0')}`, user_id: user, product_id: `test-refund-product-${index}`,
      title_snapshot: title, price_krw: price, status: 'paid', refund_reason: null, created_at: created, paid_at: at(90 - index), first_receipt_at: null,
      refund_requested_at: null, transfer_reported_at: null, payment_due_at: new Date(Date.parse(created) + 24 * hour).toISOString(), cancelled_at: null, cancel_reason: null,
      refunded_at: null, colour: colour ?? null, customer_name: `TEST ONLY 고객 ${index + 1}`, customer_email: `refund-preview-${index + 1}@example.test`,
      attempts: attempts.map((x) => ({ state: x.state, received_at: x.state === 'receipt_verified' ? at(x.h) : null, created_at: at(x.h), expires_at: at(x.h - 0.1) })),
      payment: { order_id: id, account_id: account.id, bank_name: account.bank_name, account_number: account.account_number, account_holder: account.account_holder,
        amount_krw: price, depositor_name: 'TEST ONLY', created_at: created },
    };
    shop.shopOrders.push(order);
    made[key] = id;
    if (!state) return;
    const reason = attempts.some((x) => x.state === 'receipt_verified') ? 'remedy' : 'change';
    const row = newRequest(order, user, reason, reason === 'remedy' ? 'TEST ONLY 일부 페이지가 비어 있습니다.\n두 기기에서 같은 현상입니다.' : null, at(30 - index));
    shop.refunds.push(row);
    Object.assign(order, { status: 'refund_requested', refund_reason: reason, refund_requested_at: row.requested_at });
    if (state === 'reviewing' || state === 'approved' || state === 'completed') row.review_started_at = at(20 - index);
    if (state === 'approved' || state === 'completed') { row.state = 'approved'; row.approved_at = at(10 - index / 2); }
    if (state === 'reviewing') row.state = 'reviewing';
    if (state === 'rejected') Object.assign(row, { state: 'rejected', rejected_at: at(5), rejection_reason: 'TEST ONLY 파일을 다시 확인했으나 문제가 보이지 않습니다. 열리지 않는 기기를 알려 주시면 다시 확인하겠습니다.' }), order.status = 'paid';
    if (state === 'completed') {
      const done = at(2);
      Object.assign(row, { state: 'completed', completed_at: done, settlement: { amount_krw: price, transferred_at: done, evidence_ref: 'TEST-TRANSFER-REF', recorded_at: done } });
      row.notes.push({ body: 'TEST ONLY 내부 메모: 은행 앱에서 송금 확인', written_at: done });
      Object.assign(order, { status: 'refunded', refunded_at: done });
    }
  });
  return made;
}
