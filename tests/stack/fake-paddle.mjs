// TEST ONLY. A small stand-in for the payment provider: the API calls the site makes, signed webhooks, and a payment
// window for the browser. Loopback only. It follows the documented shapes; it is not the provider's sandbox.
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const id = (prefix) => `${prefix}_${randomBytes(16).toString('hex').slice(0, 26)}`;
export const settings = (port) => ({ PADDLE_CHECKOUT_ENABLED: 'true', PADDLE_ENVIRONMENT: 'sandbox', PADDLE_API_KEY: `pdl_sdbx_apikey_${'0'.repeat(26)}_${'A'.repeat(22)}_000`,
  NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: `test_${'0'.repeat(27)}`, PADDLE_WEBHOOK_SECRET: `pdl_ntfset_${'0'.repeat(26)}`, COCONENNE_PADDLE_TEST_API: `http://127.0.0.1:${port}` });

export async function startFakePaddle({ port, appUrl }) {
  const env = settings(port), transactions = new Map(), adjustments = new Map(), calls = [];
  let failNext = 0;
  const now = () => new Date().toISOString();
  const totals = (total) => ({ subtotal: String(total), discount: '0', tax: String(Math.round(total / 11)), total: String(total), credit: '0', credit_to_balance: '0', balance: '0', grand_total: String(total), grand_total_tax: '0', fee: null, earnings: null, currency_code: 'KRW' });
  const view = (t) => ({ ...t, adjustments: [...adjustments.values()].filter((a) => a.transaction_id === t.id) });
  const change = (t, over) => Object.assign(t, over, { updated_at: now() });
  const attempt = (t, status, error, method) => t.payments.unshift({ payment_attempt_id: id('pay'), payment_method_id: null, stored_payment_method_id: id('spm'), amount: t.details.totals.grand_total, status, error_code: error, method_details: { type: method, card: null }, created_at: now(), captured_at: status === 'captured' ? now() : null });

  const api = {
    /** The customer pays. `total` other than the asked price simulates a tampered payment. */
    pay(key, { method = 'card', total } = {}) {
      const t = transactions.get(key), charged = total ?? Number(t.details.totals.grand_total);
      attempt(t, 'captured', null, method);
      change(t, { status: 'completed', billed_at: now(), details: { ...t.details, totals: totals(charged), payout_totals: { ...totals(charged), currency_code: 'USD', fee: '52', earnings: '262', exchange_rate: '0.0007', fee_rate: '0.05' } } });
      return t;
    },
    decline(key) { const t = transactions.get(key); attempt(t, 'error', 'declined', 'card'); change(t, {}); return t; },
    adjust(key, action, { total, status = 'approved' } = {}) {
      const t = transactions.get(key), a = { id: id('adj'), action, type: 'partial', transaction_id: key, subscription_id: null, customer_id: id('ctm'), reason: 'test', credit_applied_to_balance: null, currency_code: 'KRW', status,
        items: [], totals: { subtotal: '0', tax: '0', total: String(total ?? t.details.totals.grand_total), fee: '0', retained_fee: '0', earnings: '0', currency_code: 'KRW' }, payout_totals: null, tax_rates_used: [], created_at: now(), updated_at: now() };
      adjustments.set(a.id, a);
      return a;
    },
    decide(key, status) { const a = adjustments.get(key); return Object.assign(a, { status, updated_at: now() }); },
    async webhook(type, data, { secret = env.PADDLE_WEBHOOK_SECRET, event = id('evt'), age = 0, occurred = now() } = {}) {
      const body = JSON.stringify({ event_id: event, event_type: type, occurred_at: occurred, notification_id: id('ntf'), data: structuredClone(data) }), ts = Math.floor(Date.now() / 1000) - age;
      const response = await fetch(`${appUrl}/api/webhooks/paddle`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'paddle-signature': `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}` } });
      return { status: response.status, event };
    },
    transactions, adjustments, calls, env,
    failNext(count = 1) { failNext = count; },
    of: (order) => [...transactions.values()].filter((t) => t.custom_data?.order_id === order),
  };

  const server = createServer(async (request, response) => {
    let text = ''; for await (const part of request) text += part;
    const url = new URL(request.url, `http://127.0.0.1:${port}`), body = text ? JSON.parse(text) : {};
    const send = (status, data) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); response.end(JSON.stringify(data)); };
    const fail = (status, code) => send(status, { error: { type: 'request_error', code, detail: code, documentation_url: 'https://example.test' }, meta: { request_id: 'test' } });
    // The payment window's buttons (from the browser, no key).
    const window = /^\/window\/(txn_[a-z0-9]{26})\/(pay|decline)$/.exec(url.pathname);
    if (window) { api[window[2]](window[1]); return send(200, {}); }
    calls.push({ method: request.method, path: url.pathname, body });
    if (request.headers.authorization !== `bearer ${env.PADDLE_API_KEY}`) return fail(403, 'forbidden');
    if (failNext > 0) { failNext -= 1; return fail(500, 'internal_error'); }
    const one = /^\/transactions\/(txn_[a-z0-9]{26})$/.exec(url.pathname);
    if (request.method === 'POST' && url.pathname === '/transactions') {
      const item = body.items[0], total = Number(item.price.unit_price.amount) * item.quantity, price = { ...item.price, id: id('pri'), type: 'custom', billing_cycle: null, trial_period: null, unit_price_overrides: [], custom_data: null, status: 'active', created_at: now(), updated_at: now() };
      const t = { id: id('txn'), status: 'ready', customer_id: null, address_id: null, business_id: null, custom_data: body.custom_data, currency_code: body.currency_code, origin: 'api', subscription_id: null, invoice_id: null, invoice_number: null, collection_mode: 'automatic',
        discount_id: null, billing_details: null, billing_period: null, items: [{ price, quantity: item.quantity, proration: null }], payments: [], checkout: { url: null }, created_at: now(), updated_at: now(), billed_at: null, revised_at: null,
        details: { tax_rates_used: [], totals: totals(total), adjusted_totals: null, payout_totals: null, adjusted_payout_totals: null, line_items: [{ id: id('txnitm'), price_id: price.id, quantity: 1, proration: null, tax_rate: '0.1', unit_totals: null, totals: null, product: null }] } };
      transactions.set(t.id, t);
      return send(201, { data: t, meta: {} });
    }
    if (one && !transactions.has(one[1])) return fail(404, 'not_found');
    if (one && request.method === 'GET') return send(200, { data: view(transactions.get(one[1])), meta: {} });
    if (one && request.method === 'PATCH') {
      const t = transactions.get(one[1]);
      if (['completed', 'canceled'].includes(t.status)) return fail(400, 'transaction_immutable');
      return send(200, { data: change(t, { status: body.status }), meta: {} });
    }
    if (request.method === 'POST' && url.pathname === '/adjustments') {
      if ([...adjustments.values()].some((a) => a.transaction_id === body.transaction_id && a.status === 'pending_approval')) return fail(400, 'adjustment_pending');
      return send(201, { data: api.adjust(body.transaction_id, 'refund', { total: body.items?.[0]?.amount, status: 'pending_approval' }), meta: {} });
    }
    return fail(404, 'not_found');
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  api.stop = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
  return api;
}

/** Replaces the provider's script in the browser with a window of three buttons. */
export const fakeWindow = (port) => `(() => {
  let options; const say = (name) => options.eventCallback?.({ name });
  const close = () => document.getElementById('fake-paddle')?.remove();
  const Paddle = { Initialized: false, Version: 'v1', Status: { libraryVersion: 'test' }, Environment: { set(value) { window.__paddleEnvironment = value; } }, Initialize(value) { options = value; this.Initialized = true; }, Update() {},
    Checkout: { open(input) { window.__paddleOpen = input; close(); const box = document.createElement('div'); box.id = 'fake-paddle'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'TEST payment window'); box.style.cssText = 'position:fixed;inset:20% 10%;z-index:9999;background:#fff;border:2px solid';
      const add = (text, act) => { const b = document.createElement('button'); b.textContent = text; b.onclick = act; box.append(b); }, call = (what) => fetch('http://127.0.0.1:${port}/window/' + input.transactionId + '/' + what, { method: 'POST' });
      add('TEST pay', async () => { await call('pay'); say('checkout.completed'); }); add('TEST decline', async () => { await call('decline'); say('checkout.payment.failed'); });
      add('TEST lie', () => say('checkout.completed')); add('TEST close', () => { close(); say('checkout.closed'); }); document.body.append(box); say('checkout.loaded'); }, close() { close(); say('checkout.closed'); } } };
  window.Paddle = Paddle; window.PaddleBillingV1 = Paddle; })();`;
