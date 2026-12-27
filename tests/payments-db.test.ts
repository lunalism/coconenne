// Card payments in the database (migration 23). Provider ids, amounts and events are synthetic; nothing is sent anywhere.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUY, fails, fixture, google, other, reader, type Claims } from './support/database.ts';

const id = (kind: string, n: number) => `${kind}_${String(n).padStart(26, '0')}`;
const PRODUCT = id('pro', 1);
let clock = Date.parse('2027-01-04T00:00:00Z');
const tick = () => new Date(clock += 1000).toISOString();

async function shop(environment: 'sandbox' | 'live' = 'live') {
  const f = await fixture();
  await f.db.query(`update private.feature_switches set enabled = true where name = $1`, [`card_${environment}`]);
  await f.db.query(`insert into private.card_products (environment, category_id, provider_product_id) select $1, category_id, $2 from public.products where slug = 'test-workbook'`, [environment, PRODUCT]);
  let n = 100;
  const status = async (order: string) => (await f.db.query<{ status: string }>(`select status from public.orders where id = $1`, [order])).rows[0].status;
  const place = (who: Claims) => f.one<string>(who, `select public.place_card_order('test-workbook', $1, 1234, $2, 'ko')`, [BUY, environment]);
  const attach = async (order: string, txn = id('txn', n++)) => Object.values((await f.service(`select public.card_transaction_attach($1, $2, $3, $4, 1234)`, [order, environment, txn, PRODUCT]))[0])[0] as string;
  const facts = (order: string, txn: string, state: string, over: Record<string, unknown> = {}) => ({ id: txn, status: state, order_id: order, currency: 'KRW', total: 1234, tax: 112, fee: 90, earnings: 1032,
    payout_currency: 'USD', method: 'card', paid_at: null, error: null, updated_at: tick(), items: [{ product_id: PRODUCT, amount: 1234, currency: 'KRW', quantity: 1 }], ...over });
  const event = async (type: string, data: Record<string, unknown>, evt = id('evt', n++)) => {
    const fresh = Object.values((await f.service(`select public.card_event_store($1, $2, $3, $4, $5)`, [environment, evt, type, data.updated_at, JSON.stringify(data)]))[0])[0];
    const outcome = Object.values((await f.service(`select public.card_events_process($1)`, [evt]))[0])[0];
    return { evt, fresh, outcome: Object.keys(outcome as object)[0] };
  };
  const adjust = (txn: string, over: Record<string, unknown> = {}) => event('adjustment.updated', { id: id('adj', n++), transaction_id: txn, action: 'refund', status: 'approved', total: 1234, currency: 'KRW', updated_at: tick(), ...over });
  const bought = async (who: Claims) => { const order = await place(who); const txn = await attach(order); await event('transaction.completed', facts(order, txn, 'completed')); return { order, txn }; };
  return { ...f, status, place, attach, facts, event, adjust, bought, environment };
}

test('CARD-01: off by default; needs the switch, a mapped product, the shown price and the notice; bank records are refused for card orders', async () => {
  const f = await fixture();
  const who = google(reader);
  assert.deepEqual(await f.one(null, `select public.card_option('test-workbook', 'live')`), { available: false, refund_days: 7 });
  await fails(f.one(who, `select public.place_card_order('test-workbook', $1, 1234, 'live')`, [BUY]), 'CN_CARD_UNAVAILABLE');
  await f.db.close();
  const s = await shop();
  assert.equal((await s.one<{ available: boolean }>(null, `select public.card_option('test-workbook', 'live')`)).available, true);
  assert.equal((await s.one<{ available: boolean }>(null, `select public.card_option('test-workbook', 'sandbox')`)).available, false);
  await fails(s.one(who, `select public.place_card_order('test-workbook', $1, 1234, 'sandbox')`, [BUY]), 'CN_CARD_UNAVAILABLE');
  await fails(s.one(who, `select public.place_card_order('test-workbook', $1, 1000, 'live')`, [BUY]), 'CN_PRICE_CHANGED');
  await fails(s.one(who, `select public.place_card_order('test-workbook', 'nope', 1234, 'live')`), 'CN_CONSENT_INVALID');
  const order = await s.place(who);
  assert.equal(await s.place(who), order);
  const staff = await s.operator();
  await fails(s.one(staff, `select public.confirm_payment($1, 'memo', 1234)`, [order]), 'CN_CARD_ORDER');
  await fails(s.one(staff, `select public.studio_cancel_unpaid($1, 'memo')`, [order]), 'CN_CARD_ORDER');
  await fails(s.one(who, `select public.report_transfer($1)`, [order]), 'orders_card_no_notice');
  assert.equal(await s.status(order), 'awaiting_payment');
  await s.db.close();
});

test('CARD-02: choosing card replaces an unpaid bank order, never a reported one', async () => {
  const s = await shop();
  const a = google(reader), b = google(other);
  const bank = await s.order(a);
  const card = await s.place(a);
  assert.notEqual(card, bank);
  assert.equal(await s.status(bank), 'cancelled');
  const reported = await s.order(b);
  await s.one(b, `select public.report_transfer($1)`, [reported]);
  assert.equal(await s.place(b), reported);
  await s.db.close();
});

test('CARD-03: only a completed, matching transaction opens the file; the same event twice, late events and a second window change nothing', async () => {
  const s = await shop();
  const who = google(reader);
  const order = await s.place(who);
  const txn = await s.attach(order);
  assert.equal(await s.attach(order), txn); // the other window's transaction is the one to use
  assert.equal((await s.event('transaction.paid', s.facts(order, txn, 'paid'))).outcome, 'waiting');
  assert.equal(await s.status(order), 'awaiting_payment');
  await fails(s.issue(who, order), 'CN_NOT_PAID');
  const old = s.facts(order, txn, 'ready', { error: 'declined' });
  const done = await s.event('transaction.completed', s.facts(order, txn, 'completed'));
  assert.equal(done.outcome, 'paid');
  assert.equal(await s.status(order), 'paid');
  const again = await s.service(`select public.card_event_store('live', $1, 'transaction.completed', now(), $2)`, [done.evt, JSON.stringify(s.facts(order, txn, 'completed'))]);
  assert.equal(Object.values(again[0])[0], false);
  assert.equal((await s.event('transaction.updated', old)).outcome, 'paid');
  assert.equal((await s.event('transaction.completed', s.facts(order, txn, 'completed'))).outcome, 'paid');
  const counts = (await s.db.query<Record<string, number>>(`select (select count(*)::int from public.payment_confirmations) c, (select count(*)::int from public.notification_outbox where kind = 'library_ready') n,
    (select count(*)::int from public.audit_events where kind = 'card_payment_completed') a, (select count(*)::int from public.orders where status = 'paid') o`)).rows[0];
  assert.deepEqual(counts, { c: 1, n: 1, a: 1, o: 1 });
  assert.match(await s.issue(who, order), /^[0-9a-f-]{36}$/);
  assert.equal(await s.place(who), order);
  await s.db.close();
});

test('CARD-04: a wrong amount, currency, product, quantity or order never delivers and is listed for the operator', async () => {
  const wrong: [string, Record<string, unknown>][] = [['total', { total: 1 }], ['currency', { currency: 'USD' }], ['order', { order_id: '00000000-0000-4000-8000-000000000000' }], ['no order', { order_id: null }],
    ['product', { items: [{ product_id: id('pro', 9), amount: 1234, currency: 'KRW', quantity: 1 }] }], ['quantity', { items: [{ product_id: PRODUCT, amount: 1234, currency: 'KRW', quantity: 2 }] }],
    ['two items', { items: [{ product_id: PRODUCT, amount: 1234, currency: 'KRW', quantity: 1 }, { product_id: PRODUCT, amount: 1234, currency: 'KRW', quantity: 1 }] }]];
  const s = await shop();
  const staff = await s.operator();
  for (const [name, over] of wrong) {
    const who = google(reader);
    const order = await s.place(who);
    const txn = await s.attach(order);
    assert.equal((await s.event('transaction.completed', s.facts(order, txn, 'completed', over))).outcome, 'mismatch', name);
    assert.equal(await s.status(order), 'awaiting_payment', name);
    await s.one(who, `select public.request_refund($1, 'change')`, [order]);
  }
  const list = await s.one<{ counts: Record<string, number> }>(staff, `select public.studio_card_payments('live', 'undelivered')`);
  assert.equal(list.counts.undelivered, wrong.length);
  await s.db.close();
});

test('CARD-05: an event before its transaction is linked waits in the inbox and is applied on linking; a failure is kept and retried', async () => {
  const s = await shop();
  const who = google(reader);
  const order = await s.place(who);
  const txn = id('txn', 7);
  assert.equal((await s.event('transaction.completed', s.facts(order, txn, 'completed'))).outcome, 'unmatched');
  assert.equal(await s.status(order), 'awaiting_payment');
  await s.attach(order, txn);
  assert.equal(await s.status(order), 'paid');
  const bad = await s.adjust(txn, { currency: 'USD' });
  assert.equal(bad.outcome, 'failed');
  assert.deepEqual((await s.db.query(`select error, attempts, processed_at from private.card_events where event_id = $1`, [bad.evt])).rows[0], { error: 'CN_CARD_MISMATCH', attempts: 1, processed_at: null });
  assert.deepEqual(Object.values((await s.service(`select public.card_events_process()`))[0])[0], { failed: 1 });
  assert.equal(await s.status(order), 'paid');
  await s.db.close();
});

test('CARD-06: an unreachable webhook is made up for by asking the provider; customers may trigger that at most every ten seconds, for their own order', async () => {
  const s = await shop();
  const who = google(reader);
  const order = await s.place(who);
  const txn = await s.attach(order);
  assert.equal(await s.one(google(other), `select public.card_check_claim($1)`, [order]), null);
  assert.equal(await s.one(who, `select public.card_check_claim($1)`, [order]), txn);
  assert.equal(await s.one(who, `select public.card_check_claim($1)`, [order]), null);
  await s.service(`select public.card_facts_apply('live', $1, '[]')`, [JSON.stringify(s.facts(order, txn, 'completed'))]);
  assert.equal(await s.status(order), 'paid');
  assert.equal(await s.one(google(other), `select public.card_order_state($1)`, [order]), null);
  await s.db.close();
});

test('CARD-07: approval moves no money; the provider\u2019s approval completes the refund and ends downloads; a refused one can be sent again', async () => {
  const s = await shop();
  const who = google(reader), staff = await s.operator();
  const { order, txn } = await s.bought(who);
  await s.one(who, `select public.request_refund($1, 'change')`, [order]);
  const refund = (await s.db.query<{ id: string }>(`select id from public.refund_requests`)).rows[0].id;
  await fails(s.one(staff, `select public.studio_card_refund_claim($1)`, [refund]), 'CN_REFUND_NOT_APPROVED');
  await fails(s.one(staff, `select public.studio_refund_reject($1, 'no')`, [refund]), 'CN_REFUND_REJECT_NOT_ALLOWED');
  await s.one(staff, `select public.studio_refund_approve($1)`, [refund]);
  assert.equal(await s.status(order), 'refund_requested');
  await fails(s.one(staff, `select public.studio_refund_complete($1, 1234, now(), 'memo', true)`, [refund]), 'CN_CARD_ORDER');
  await fails(s.one(who, `select public.studio_card_refund_claim($1)`, [refund]), 'CN_ADMIN_REQUIRED');
  assert.deepEqual(await s.one(staff, `select public.studio_card_refund_claim($1)`, [refund]), { transaction: txn, environment: 'live', refunded: 0 });
  await fails(s.one(staff, `select public.studio_card_refund_claim($1)`, [refund]), 'CN_CARD_REFUND_PENDING');
  const adj = id('adj', 1);
  await s.adjust(txn, { id: adj, status: 'pending_approval' });
  assert.equal(await s.status(order), 'refund_requested');
  await s.adjust(txn, { id: adj, status: 'rejected' });
  await s.db.query(`update private.card_transactions set refund_claimed_at = now() - interval '3 minutes'`);
  await s.one(staff, `select public.studio_card_refund_claim($1)`, [refund]);
  await s.adjust(txn, { id: id('adj', 2) });
  assert.equal(await s.status(order), 'refunded');
  assert.deepEqual((await s.db.query(`select state, approved_by is not null as decided from public.refund_requests`)).rows[0], { state: 'completed', decided: true });
  assert.equal((await s.db.query<{ n: unknown }>(`select count(*)::int n from public.refund_settlements`)).rows[0].n, 0);
  // A payment message that arrives now does not bring the file back.
  await s.event('transaction.completed', s.facts(order, txn, 'completed'));
  assert.equal(await s.status(order), 'refunded');
  await fails(s.issue(who, order), 'CN_NOT_PAID');
  await s.db.close();
});

test('CARD-08: a refund that arrives before the payment message, partial refunds, and a refund made by the provider alone', async () => {
  const s = await shop();
  const who = google(reader);
  const order = await s.place(who);
  const txn = await s.attach(order);
  await s.adjust(txn);
  assert.equal(await s.status(order), 'awaiting_payment');
  await s.event('transaction.completed', s.facts(order, txn, 'completed'));
  assert.equal(await s.status(order), 'refunded');
  const next = await s.bought(google(other));
  await s.adjust(next.txn, { total: 500 });
  assert.equal(await s.status(next.order), 'paid');
  await s.adjust(next.txn, { total: 734 });
  assert.equal(await s.status(next.order), 'refunded');
  assert.equal((await s.db.query<{ n: unknown }>(`select count(*)::int n from public.refund_requests`)).rows[0].n, 0); // nobody asked here, so no request is made up
  await s.db.close();
});

test('CARD-09: a dispute ends downloads, winning it gives them back, and a refund request stays open meanwhile', async () => {
  const s = await shop();
  const who = google(reader);
  const { order, txn } = await s.bought(who);
  await s.adjust(txn, { action: 'chargeback_warning' });
  assert.equal(await s.status(order), 'paid');
  await s.adjust(txn, { action: 'chargeback' });
  assert.equal(await s.status(order), 'refunded');
  await s.adjust(txn, { action: 'chargeback_reverse' });
  assert.equal(await s.status(order), 'paid');
  await s.one(who, `select public.request_refund($1, 'change')`, [order]);
  await s.adjust(txn, { action: 'chargeback' });
  await s.adjust(txn, { action: 'chargeback_reverse' });
  assert.equal(await s.status(order), 'refund_requested');
  assert.equal((await s.db.query<{ state: unknown }>(`select state from public.refund_requests`)).rows[0].state, 'requested');
  await s.db.close();
});

test('CARD-10: seven days for a change of mind after delivery on a card order, none on a bank order', async () => {
  const s = await shop();
  const who = google(reader), staff = await s.operator();
  const { order } = await s.bought(who);
  const receive = async (claims: Claims, target: string) => {
    const attempt = await s.issue(claims, target);
    await s.as(claims, `select * from public.begin_download($1)`, [attempt]);
    assert.equal(await s.one(claims, `select public.finish_download($1, 10, $2, false)`, [attempt, 'a'.repeat(64)]), true);
  };
  await s.db.query(`update public.orders set paid_at = now() where id = $1`, [order]);
  await receive(who, order);
  await s.one(who, `select public.request_refund($1, 'change')`, [order]);
  const refund = (await s.db.query<{ id: string }>(`select id from public.refund_requests`)).rows[0].id;
  await fails(s.one(staff, `select public.studio_refund_reject($1, 'no')`, [refund]), 'CN_REFUND_REJECT_NOT_ALLOWED');
  const late = google(other);
  const second = await s.bought(late);
  await receive(late, second.order);
  await s.db.query(`update public.orders set paid_at = now() - interval '7 days 1 minute' where id = $1`, [second.order]);
  await fails(s.one(late, `select public.request_refund($1, 'change')`, [second.order]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  await fails(s.one(staff, `select public.studio_card_refund_days(6)`), 'CN_CARD_DAYS_INVALID');
  await s.db.close();
});

test('CARD-11: paying after cancelling reopens the order, unless another order of the product is open; a closed account gets a refund request', async () => {
  const s = await shop();
  const who = google(reader);
  const order = await s.place(who);
  const txn = await s.attach(order);
  await s.one(who, `select public.request_refund($1, 'change')`, [order]);
  assert.equal(await s.status(order), 'cancelled');
  const bank = await s.order(who);
  assert.equal((await s.event('transaction.completed', s.facts(order, txn, 'completed'))).outcome, 'order_closed');
  assert.deepEqual([await s.status(order), await s.status(bank)], ['cancelled', 'awaiting_payment']);
  await s.adjust(txn);
  assert.equal((await s.db.query<{ problem: unknown }>(`select problem from private.card_transactions where id = $1`, [txn])).rows[0].problem, null);
  const b = google(other);
  await s.db.query(`update private.feature_switches set enabled = true where name = 'account_closure'`);
  const mine = await s.place(b);
  const paying = await s.attach(mine);
  const seen = await s.one<{ fingerprint: string }>(b, `select public.account_closure_overview()`);
  await s.one(b, `select public.close_account(array['access', 'restore', 'records'], $1)`, [seen.fingerprint]);
  assert.equal((await s.db.query<{ email: unknown }>(`select email from private.closed_account_identity where user_id = $1`, [other])).rows[0].email, 'other@example.test');
  await s.event('transaction.completed', s.facts(mine, paying, 'completed'));
  assert.equal(await s.status(mine), 'refund_requested');
  assert.equal((await s.db.query<{ origin: unknown }>(`select origin from public.refund_requests where order_id = $1`, [mine])).rows[0].origin, 'closure');
  await s.db.close();
});

test('CARD-12: test payments never enter the shop\u2019s records or figures; currencies are never added together; only operators and the server get in', async () => {
  const s = await shop('sandbox');
  const who = google(reader), staff = await s.operator();
  const { order } = await s.bought(who);
  assert.equal(await s.status(order), 'paid');
  assert.equal((await s.db.query<{ n: unknown }>(`select count(*)::int n from public.payment_confirmations`)).rows[0].n, 0);
  type Sales = { gross: number; orders: number; provider: { payout: { currency: string; earnings: number }[] }; methods: unknown[]; days: unknown[] };
  const sales = (environment: string) => s.one<Sales>(staff, `select public.studio_sales('2027-01-01', '2027-01-31', $1)`, [environment]);
  assert.deepEqual([(await sales('live')).gross, (await sales('live')).orders], [0, 0]);
  const test = await sales('sandbox');
  assert.deepEqual([test.gross, test.orders, test.days.length], [1234, 1, 31]);
  assert.deepEqual(test.provider.payout.map((row) => [row.currency, row.earnings]), [['USD', 1032]]);
  for (const call of [`select public.studio_sales('2027-01-01', '2027-01-31')`, `select public.studio_card_payments('live')`, `select public.studio_card_settings()`, `select public.studio_card_order('${order}')`, `select public.studio_card_product_save('live', 'x', null)`]) {
    await fails(s.one(who, call), 'CN_ADMIN_REQUIRED');
    await fails(s.one(null, call), 'permission denied');
  }
  for (const call of [`select public.card_facts_apply('sandbox', '{}'::jsonb)`, `select public.card_events_process()`, `select public.card_event_store('live', 'x', 'y', now(), '{}')`, `select public.card_transaction_attach('${order}', 'live', 'x', 'y', 1)`, `select * from private.card_transactions`]) {
    await fails(s.one(staff, call), 'permission denied');
  }
  await s.db.close();
});

test('CARD-13: part of a payment can be refunded while the file stays; never the whole, never twice at once', async () => {
  const s = await shop();
  const who = google(reader), staff = await s.operator();
  const { order, txn } = await s.bought(who);
  const claim = (amount: number | null, by = staff) => s.one(by, `select public.studio_card_partial_claim($1, $2)`, [order, amount]);
  for (const amount of [0, -1, 1234, 2000, null]) await fails(claim(amount), 'CN_CARD_PARTIAL_INVALID');
  await fails(claim(500, who), 'CN_ADMIN_REQUIRED');
  assert.deepEqual(await claim(500), { transaction: txn, environment: 'live' });
  await fails(claim(500), 'CN_CARD_REFUND_PENDING');
  await s.adjust(txn, { total: 500 });
  assert.equal(await s.status(order), 'paid');
  await s.db.query(`update private.card_transactions set refund_claimed_at = null`);
  await fails(claim(734), 'CN_CARD_PARTIAL_INVALID');
  await s.db.close();
});
