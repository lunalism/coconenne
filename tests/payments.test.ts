// Card payments outside the database: which settings are accepted, what is kept of a provider message, and what is shown.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { Environment, Paddle } from '@paddle/paddle-node-sdk';
import { adjustmentLabel, methodLabel, moneyIn, partialLimit, paymentsCsv, paymentState } from '../lib/admin/payments.ts';
import { featureRows, settled } from '../lib/admin/readiness.ts';
import { demoReadinessFacts } from '../lib/demo/compliance-fixtures.ts';
import { demoCardRows, demoPolicyRows } from '../lib/demo/payment-fixtures.ts';
import { storedPolicyFacts } from '../lib/admin/policy-facts.ts';
import { paymentsFrom, paymentSettings, testApi } from '../lib/payments/config.ts';
import { adjustmentFacts, signatureHeaders, transactionFacts, type ProviderAdjustment, type ProviderTransaction } from '../lib/payments/normalize.ts';
import { cardPhase, changeAllowed, type CardState } from '../lib/payments/state.ts';

// Made-up values with the right shape; not real keys.
const env = { COCONENNE_SALES_MODE: 'commerce', PADDLE_CHECKOUT_ENABLED: 'true', PADDLE_ENVIRONMENT: 'sandbox', PADDLE_API_KEY: `pdl_sdbx_apikey_${'0'.repeat(26)}_${'A'.repeat(22)}_000`, NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: `test_${'0'.repeat(27)}`, PADDLE_WEBHOOK_SECRET: `pdl_ntfset_${'0'.repeat(26)}` };
const reason = (over: Record<string, string | undefined>) => { const state = paymentsFrom({ ...env, ...over }); return state.on ? 'on' : state.reason; };

test('payment settings: everything right, or off; live keys, production and an unconfirmed Preview are refused', () => {
  assert.equal(reason({}), 'on');
  assert.equal(reason({ PADDLE_WEBHOOK_SECRET: '' }), 'on');
  // Selling on outside platforms, no key turns card payments on.
  assert.equal(reason({ COCONENNE_SALES_MODE: undefined }), 'not_enabled');
  for (const value of [undefined, '', '1', 'TRUE']) assert.equal(reason({ PADDLE_CHECKOUT_ENABLED: value }), 'not_enabled');
  for (const over of [{ PADDLE_ENVIRONMENT: 'live' }, { PADDLE_ENVIRONMENT: 'production' }, { PADDLE_API_KEY: 'pdl_live_apikey_x' }, { NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: 'live_0000000000000' }]) assert.equal(reason(over), 'live_refused');
  assert.equal(reason({ PADDLE_ENVIRONMENT: '' }), 'environment_missing');
  assert.equal(reason({ PADDLE_API_KEY: '' }), 'key_missing');
  assert.equal(reason({ PADDLE_API_KEY: 'pdl_sdbx_apikey_short' }), 'key_mismatch');
  assert.equal(reason({ PADDLE_WEBHOOK_SECRET: 'whsec_other' }), 'key_mismatch');
  assert.equal(reason({ VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production', COCONENNE_ISOLATED_DATABASE: 'confirmed' }), 'production_refused');
  assert.equal(reason({ VERCEL_ENV: 'preview' }), 'preview_refused');
  assert.equal(reason({ VERCEL_ENV: 'preview', COCONENNE_ISOLATED_DATABASE: 'confirmed' }), 'on');
  assert.equal(testApi({ COCONENNE_PADDLE_TEST_API: 'http://127.0.0.1:9614' }), 'http://127.0.0.1:9614');
  for (const bad of [{}, { COCONENNE_PADDLE_TEST_API: 'https://api.paddle.com' }, { COCONENNE_PADDLE_TEST_API: 'http://127.0.0.1:9614@evil.test' }, { COCONENNE_PADDLE_TEST_API: 'http://127.0.0.1:9614', VERCEL: '1' }]) assert.equal(testApi(bad), null);
  assert.doesNotMatch(JSON.stringify(paymentSettings(env)), /apikey_0|test_0|ntfset_0/);
});

const provider = (over: object = {}): ProviderTransaction => ({ id: 'txn_1', status: 'completed', currencyCode: 'KRW', createdAt: '2027-01-02T00:00:00Z', updatedAt: '2027-01-02T00:05:00Z', billedAt: '2027-01-02T00:04:00Z', customData: { order_id: 'o1' },
  items: [{ quantity: 1, price: { productId: 'pro_1', unitPrice: { amount: '5000', currencyCode: 'KRW' } } }],
  details: { totals: { grandTotal: '5000', tax: '455' }, payoutTotals: { fee: '52', earnings: '262', currencyCode: 'USD' } },
  payments: [{ status: 'error', errorCode: 'declined', createdAt: '2027-01-02T00:01:00Z', capturedAt: null, methodDetails: { type: 'card' } }, { status: 'captured', errorCode: null, createdAt: '2027-01-02T00:03:00Z', capturedAt: '2027-01-02T00:03:10Z', methodDetails: { type: 'kakao_pay' } }], ...over });
test('provider messages: only the needed facts are kept; no customer, address or card digits', () => {
  const facts = transactionFacts(provider({ customer: { email: 'reader@example.test' }, payments: provider().payments.map((p) => ({ ...p, methodDetails: { ...p.methodDetails!, card: { last4: '4242' } } })) }));
  assert.deepEqual(facts, { id: 'txn_1', status: 'completed', order_id: 'o1', currency: 'KRW', total: 5000, tax: 455, fee: 52, earnings: 262, payout_currency: 'USD', method: 'kakao_pay', paid_at: '2027-01-02T00:03:10Z', error: null, updated_at: '2027-01-02T00:05:00Z',
    items: [{ product_id: 'pro_1', amount: 5000, currency: 'KRW', quantity: 1 }] });
  const failed = transactionFacts(provider({ status: 'ready', details: null, billedAt: null, payments: [provider().payments[0]] }));
  assert.deepEqual([failed.error, failed.total, failed.paid_at], ['declined', null, null]);
  assert.equal(transactionFacts(provider({ customData: null })).order_id, null);
  const adjustment: ProviderAdjustment = { id: 'adj_1', transactionId: 'txn_1', action: 'refund', status: 'approved', currencyCode: 'KRW', totals: { total: '1000' }, createdAt: 'a', updatedAt: null };
  assert.deepEqual(adjustmentFacts(adjustment), { id: 'adj_1', transaction_id: 'txn_1', action: 'refund', status: 'approved', total: 1000, currency: 'KRW', updated_at: 'a' });
  assert.equal(adjustmentFacts({ ...adjustment, totals: null }), null);
});

test('webhook signature with the official SDK: raw body, right secret, recent; two signatures during a change of secret', async () => {
  const body = JSON.stringify({ event_id: 'evt_1', event_type: 'transaction.completed' }), secret = env.PADDLE_WEBHOOK_SECRET, hooks = new Paddle(env.PADDLE_API_KEY, { environment: Environment.sandbox }).webhooks;
  const sign = (text: string, key = secret, ts = Math.floor(Date.now() / 1000)) => ({ ts, h1: createHmac('sha256', key).update(`${ts}:${text}`).digest('hex') });
  const valid = async (text: string, header: string) => (await Promise.all(signatureHeaders(header).map((one) => hooks.isSignatureValid(text, secret, one)))).some(Boolean);
  const good = sign(body), other = sign(body, 'pdl_ntfset_other', good.ts), old = sign(body, secret, good.ts - 60);
  assert.equal(await valid(body, `ts=${good.ts};h1=${good.h1}`), true);
  assert.equal(await valid(body, `ts=${good.ts};h1=${good.h1};h1=${other.h1}`), true);
  assert.equal(await valid(body, `ts=${good.ts};h1=${other.h1}`), false);
  assert.equal(await valid(`${body} `, `ts=${good.ts};h1=${good.h1}`), false);
  assert.equal(await valid(body, `ts=${old.ts};h1=${old.h1}`), false);
  for (const header of ['', 'h1=abc', `ts=${good.ts}`, `ts=${good.ts};h1=zz`]) assert.deepEqual(signatureHeaders(header), []);
});

const state = (order_status: CardState['order_status'], t: Partial<NonNullable<CardState['transaction']>> | null = {}): CardState => ({ environment: 'sandbox', order_status, refundable_until: null, adjustments: [],
  transaction: t && { status: 'ready', problem: null, method: null, failed_at: null, charged_total: null, currency: null, completed_at: null, ...t } });
test('what the customer sees: paid is said only when the database delivered', () => {
  assert.equal(cardPhase(state('awaiting_payment', null)), 'unpaid');
  assert.equal(cardPhase(state('awaiting_payment', { failed_at: 'x' })), 'failed');
  assert.equal(cardPhase(state('awaiting_payment', { status: 'paid', failed_at: 'x' })), 'processing');
  assert.equal(cardPhase(state('awaiting_payment', { status: 'completed', problem: 'mismatch' })), 'attention');
  assert.equal(cardPhase(state('cancelled', { status: 'completed', problem: 'order_closed' })), 'attention');
  assert.equal(cardPhase(state('cancelled')), 'cancelled');
  assert.equal(cardPhase(state('paid', { status: 'completed' })), 'delivered');
  assert.equal(cardPhase(state('refunded', { status: 'completed' })), 'refunded');
  const now = new Date('2027-01-05T00:00:00Z');
  assert.equal(changeAllowed(null, false, now), true);
  assert.equal(changeAllowed(null, true, now), false);
  assert.equal(changeAllowed({ ...state('paid'), refundable_until: '2027-01-06T00:00:00Z' }, true, now), true);
  assert.equal(changeAllowed({ ...state('paid'), refundable_until: '2027-01-04T00:00:00Z' }, true, now), false);
});

test('Studio payments: labels, currencies kept apart, partial limit, and a safe spreadsheet', () => {
  const rows = demoCardRows(new Date('2027-01-05T00:00:00Z'));
  assert.deepEqual(rows.map((row) => paymentState(row).label), ['결제 완료', '결제 완료', '결제 대기', '결제 실패', '금액·상품 불일치 · 지급 보류', '환불 처리 중', '전액 환불', '부분 환불']);
  assert.deepEqual(rows.map(partialLimit), [4999, 9999, 0, 0, 0, 0, 0, 3999]);
  assert.match(moneyIn(5000, 'KRW'), /KRW\s?5,000/);
  assert.match(moneyIn(262, 'USD'), /USD\s?2\.62/);
  assert.equal(methodLabel('toss_unknown'), 'toss_unknown');
  assert.equal(adjustmentLabel('refund', 'pending_approval'), '환불 · 결제사 확인 중');
  const csv = paymentsCsv([{ ...rows[0], title: '=HYPERLINK("x"),a' }]);
  assert.ok(csv.startsWith('\uFEFF주문번호,'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x""),a"`));
});

test('readiness: one missing item stops only its own feature', () => {
  const now = new Date('2027-01-05T00:00:00Z'), facts = demoReadinessFacts(true, now), policies = storedPolicyFacts(demoPolicyRows(true, now), '/studio', now);
  const rows = (card: Parameters<typeof featureRows>[0]['features']['card']) => new Map(featureRows({ seller: null, facts, policies, closureDeployment: false, features: { card, languages: { en: 'public', ja: 'private' }, destruction: false } }).map((row) => [row.name, row]));
  const off = rows({ deployment: 'no key', database: false, mapped: 0 });
  assert.deepEqual([off.get('계좌이체 판매')!.state, off.get('카드·간편결제 (시험)')!.state, off.get('카드·간편결제 (실제)')!.state], ['running', 'off', 'off']);
  assert.equal(rows({ deployment: null, database: true, mapped: 1 }).get('카드·간편결제 (시험)')!.state, 'running');
  assert.equal(rows({ deployment: null, database: true, mapped: 0 }).get('카드·간편결제 (시험)')!.state, 'preparing');
  assert.deepEqual(policies.map((item) => item.state), ['running', 'check', 'todo', 'running', 'preparing', 'todo', 'review', 'todo', 'todo', 'todo', 'todo', 'todo']);
  assert.ok(settled('off') && settled('running') && !settled('todo'));
});
