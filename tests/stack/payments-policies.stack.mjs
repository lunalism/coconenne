// Card payments (migration 23) and policies written in Studio (migration 22) through the app's own pages, server actions
// and route handlers, against real Auth, PostgREST and PostgreSQL 17. The payment provider is a local stand-in
// (fake-paddle.mjs): this proves the site's side, not the provider's sandbox. Synthetic data only. See README.md.
import { nobody } from '../support/no-outside.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '@playwright/test';
import { totp } from '../support/totp.mjs';
import { fakeWindow, settings, startFakePaddle } from './fake-paddle.mjs';
import { appUrl, gatewayUrl, startStack } from './stack.mjs';

const port = Number(process.env.STACK_PADDLE_PORT ?? 9614);
let stack, browser, admin, paddle, serial = 0;
const rows = async (sql, params) => (await stack.db.query(sql, params)).rows;
const one = async (sql, params) => (await rows(sql, params))[0];
const person = (label) => { serial += 1; const made = { sub: `8000000000000${String(serial).padStart(4, '0')}`, email: `${label}.${serial}@example.test`, name: `Synthetic ${label} ${serial}` }; stack.accounts.set(made.sub, made); return made; };
async function signIn(who, next = '/library') {
  const context = await browser.newContext({ baseURL: appUrl, viewport: { width: 1280, height: 900 } });
  context.setDefaultTimeout(8_000);
  await context.route('https://cdn.paddle.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: fakeWindow(port) }));
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.locator(`[data-sub="${who.sub}"]`).click();
  await page.waitForURL((url) => url.origin === appUrl && url.pathname !== '/login' && !url.pathname.startsWith('/auth/'));
  const token = await tokenOf(context);
  return { context, page, token, user: JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub };
}
async function tokenOf(context) {
  const parts = (await context.cookies(appUrl)).filter(({ name }) => /^sb-.*-auth-token(\.\d+)?$/.test(name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const value = decodeURIComponent(parts.map((part) => part.value).join(''));
  return JSON.parse(value.startsWith('base64-') ? Buffer.from(value.slice(7), 'base64url').toString() : value).access_token;
}
const rest = async (token, path, body) => {
  const response = await fetch(`${gatewayUrl}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: stack.keys.anon, authorization: `Bearer ${token ?? stack.keys.anon}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: response.status, data: await response.json().catch(() => null) };
};
const visitor = async (path) => { const response = await fetch(`${appUrl}${path}`, { redirect: 'manual' }); return { status: response.status, text: (await response.text()).replace(/<!-- -->/g, '') }; };
const eventually = async (what, check, ms = 12_000) => { const end = Date.now() + ms; for (;;) { const value = await check(); if (value) return value; if (Date.now() > end) assert.fail(`${what} did not happen`); await new Promise((r) => setTimeout(r, 150)); } };
const status = async (order) => (await one('select status from public.orders where id = $1', [order])).status;
const phase = (page, name, timeout) => page.locator(`[data-card-payment="${name}"]`).waitFor({ timeout });

let slugs = 0;
async function product() {
  slugs += 1;
  const slug = `card-${slugs}`;
  const { id } = await one(`insert into public.products (slug, title, price_krw, description, cover_path, category_id) values ($1, $2, 5000, 'TEST ONLY', '/covers/test.jpg', (select id from public.product_categories where code = 'handwriting')) returning id`, [slug, `Synthetic card workbook ${slugs}`]);
  const asset = await one(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, $2, 10, $3, 'v1') returning id`, [id, `test/${slug}.pdf`, String(slugs % 10).repeat(64)]);
  await rows('insert into public.asset_verifications (asset_version_id, ok) values ($1, true)', [asset.id]);
  await rows(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset.id, id]);
  return slug;
}
/** What PAY-01 does through Studio, for tests that run on their own. */
async function cardOn() {
  await rows(`update private.feature_switches set enabled = true, changed_at = now() where name = 'card_sandbox' and not enabled`);
  await rows(`insert into private.card_products (environment, category_id, provider_product_id) select 'sandbox', id, $1 from public.product_categories where code = 'handwriting' on conflict do nothing`, [`pro_${'a'.repeat(26)}`]);
}
/** Orders by card; the payment window is open when this returns. */
async function open(device, slug) {
  await cardOn();
  const { page } = device;
  await page.goto(`/products/${slug}`);
  const form = page.locator('[data-card-form]');
  await form.locator('input[name=agree]').check();
  await form.getByRole('button', { name: /결제하러 가기/ }).click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await page.getByRole('dialog', { name: 'TEST payment window' }).waitFor();
  return new URL(page.url()).pathname.split('/').at(-1);
}
const press = (page, name) => page.getByRole('button', { name: `TEST ${name}` }).click();
async function bought(device) { const order = await open(device, await product()); await press(device.page, 'pay'); await phase(device.page, 'delivered'); return { order, txn: paddle.of(order)[0].id }; }
const issue = async (device, order) => { const response = await device.context.request.post('/api/downloads', { data: { action: 'issue', id: order, consent: true, consentDocument: 'stack-get' }, headers: { origin: appUrl } }); return { status: response.status(), ...(await response.json()) }; };

before(async () => {
  stack = await startStack({ appEnv: settings(port) });
  paddle = await startFakePaddle({ port, appUrl });
  browser = await chromium.launch({ proxy: nobody });
  await rows(`insert into public.consent_documents (id, kind, title, body, status, approval_note) values ('stack-buy', 'purchase', 'Synthetic purchase', 'TEST ONLY', 'active', 'test'), ('stack-get', 'download', 'Synthetic download', 'TEST ONLY', 'active', 'test')`);
  admin = await signIn(person('operator'));
  await rows(`insert into public.admin_grants (user_id, granted_by, enroll_until) values ($1, 'stack test', now() + interval '30 minutes')`, [admin.user]);
  await admin.page.goto('/studio');
  await admin.page.getByLabel('인증 앱 이름').fill('stack test');
  await admin.page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await admin.page.getByLabel('인증 앱의 6자리 코드').fill(totp((await admin.page.getByTestId('totp-secret').innerText()).trim()));
  await admin.page.getByRole('button', { name: '등록 확인' }).click();
  await admin.page.waitForURL(`${appUrl}/studio`);
  admin.token = await tokenOf(admin.context);
  const account = (await rest(admin.token, 'rpc/studio_payment_account_save', { p_id: null, p_bank: 'Synthetic Bank', p_number: '000-0000-0000', p_holder: 'Synthetic Payee' })).data;
  assert.equal((await rest(admin.token, 'rpc/studio_payment_account_set_status', { p_id: account, p_status: 'active' })).status < 300, true);
}, { timeout: 120_000 });
after(async () => { await browser?.close(); await paddle?.stop(); await stack?.stop(); if (stack) console.log(`Logs and data directory: ${stack.work}`); });

test('PAY-01 card payment appears only when the switch is on and the category is connected; the bank transfer never disappears', async () => {
  const slug = await product(), buyer = await signIn(person('early')), { page } = buyer;
  await page.goto(`/products/${slug}`);
  assert.equal(await page.locator('[data-payment-choice]').count(), 0);
  const { page: studio } = admin;
  await studio.goto('/studio/settings/payments');
  assert.match(await studio.locator('main').innerText(), /이 사이트의 시험 결제/);
  assert.doesNotMatch(await studio.content(), /pdl_sdbx_apikey|pdl_ntfset/);
  await rows(`update private.feature_switches set enabled = true, changed_at = now() where name = 'card_sandbox'`);
  await page.reload();
  assert.equal(await page.locator('[data-payment-choice]').count(), 0);
  const form = studio.locator('[data-card-product="handwriting"]');
  await form.locator('input[name=product]').fill(`pro_${'a'.repeat(26)}`);
  await form.getByRole('button').click();
  await studio.waitForURL(/saved=product/);
  await page.reload();
  await page.locator('[data-payment-choice="card"]').waitFor();
  const card = await page.locator('[data-card-form]').innerText();
  for (const text of ['5,000', '부가세 포함', '7일', 'Paddle', '시험 결제']) assert.ok(card.includes(text), text);
  await buyer.context.close();
});

test('PAY-02 paying delivers the file; the price is set by the server; later and repeated messages change nothing', async () => {
  const buyer = await signIn(person('buyer')), { page } = buyer, slug = await product();
  await cardOn();
  await page.goto(`/products/${slug}`);
  await page.locator('[data-card-form] input[name=agree]').check();
  // Changed and sent in one step: React may put the real price back into the field while it takes over the page.
  await page.locator('[data-card-form]').evaluate((form) => { form.querySelector('input[name=expectedPrice]').value = '10'; form.querySelector('button[type=submit], button:not([type])').click(); });
  await page.waitForURL(/error=CN_PRICE_CHANGED/);
  const order = await open(buyer, slug), [asked] = paddle.of(order);
  assert.equal(asked.details.totals.grand_total, '5000');
  assert.deepEqual(await page.evaluate(() => [window.__paddleEnvironment, window.__paddleOpen.settings.displayMode, window.__paddleOpen.settings.locale]), ['sandbox', 'overlay', 'ko']);
  assert.equal(new URL(page.url()).search, '');
  assert.equal((await issue(buyer, order)).code, 'CN_NOT_PAID');
  await press(page, 'pay');
  await phase(page, 'delivered');
  assert.equal(await status(order), 'paid');
  assert.equal((await issue(buyer, order)).status, 200);
  await page.goto('/library');
  assert.ok((await page.locator('main').innerText()).includes('Synthetic card workbook'));
  const paid = paddle.transactions.get(asked.id), first = await paddle.webhook('transaction.completed', paid);
  assert.equal(first.status, 200);
  assert.equal((await paddle.webhook('transaction.completed', paid, { event: first.event })).status, 200);
  assert.equal((await paddle.webhook('transaction.updated', { ...paid, status: 'ready', payments: [] }, { occurred: '2026-01-01T00:00:00Z' })).status, 200);
  assert.equal(await status(order), 'paid');
  assert.equal((await one(`select count(*)::int n from public.audit_events where order_id = $1 and kind = 'card_payment_completed'`, [order])).n, 1);
  assert.deepEqual((await one('select deliveries, processed_at is not null as done from private.card_events where event_id = $1', [first.event])), { deliveries: 2, done: true });
  assert.equal((await one(`select count(*)::int n from private.card_transactions t where t::text ilike '%example.test%'`)).n, 0);
  await buyer.context.close();
});

test('PAY-03 a declined payment, a closed window and a false “completed” from the browser never deliver; a retry uses the same transaction', async () => {
  const buyer = await signIn(person('retry')), { page } = buyer, order = await open(buyer, await product());
  await press(page, 'decline'); await press(page, 'close');
  await page.getByText('결제를 마치지 않고 창을 닫았습니다').waitFor();
  await page.getByRole('button', { name: '결제하기' }).click();
  await press(page, 'lie');
  await page.getByText('결제를 확인하는 중').waitFor();
  await page.waitForTimeout(3500);
  assert.equal(await status(order), 'awaiting_payment');
  assert.equal(await page.locator('[data-card-payment="delivered"]').count(), 0);
  // Nothing on a card order speaks of a bank deposit.
  await page.goto('/library');
  const entry = await page.locator('[data-library-order=awaiting_payment]').innerText();
  assert.match(entry, /결제 대기/); assert.doesNotMatch(entry, /입금/);
  await page.goto(`/orders/${order}`);
  await phase(page, 'failed');
  assert.doesNotMatch(await page.locator('main').innerText(), /입금/);
  await page.getByRole('button', { name: '다시 결제하기' }).click();
  await press(page, 'pay');
  // The provider was asked a moment ago, and is asked at most every ten seconds per order (card_check_claim).
  await phase(page, 'delivered', 15_000);
  assert.equal(paddle.of(order).length, 1);
  await buyer.context.close();
});

test('PAY-04 only signed, recent messages count; a message delivers without the browser; a wrong amount is held back', async () => {
  const buyer = await signIn(person('hook')), { page } = buyer;
  const order = await open(buyer, await product());
  const paid = paddle.pay(paddle.of(order)[0].id);
  assert.equal((await paddle.webhook('transaction.completed', paid, { secret: 'pdl_ntfset_wrong' })).status, 401);
  assert.equal((await paddle.webhook('transaction.completed', paid, { age: 120 })).status, 401);
  assert.equal((await fetch(`${appUrl}/api/webhooks/paddle`, { method: 'POST', body: '{}' })).status, 401);
  assert.equal(await status(order), 'awaiting_payment');
  assert.equal((await paddle.webhook('transaction.completed', paid)).status, 200);
  assert.equal(await status(order), 'paid');
  const other = await open(buyer, await product()), wrong = paddle.pay(paddle.of(other)[0].id, { total: 100 });
  assert.equal((await paddle.webhook('transaction.completed', wrong)).status, 200);
  assert.equal(await status(other), 'awaiting_payment');
  await page.goto(`/orders/${other}`);
  await phase(page, 'attention');
  assert.equal(await page.getByRole('heading', { name: '주문 취소' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: '결제하기' }).count(), 0);
  await admin.page.goto('/studio/payments?env=sandbox&state=undelivered');
  assert.ok((await admin.page.locator('[data-payments]').innerText()).includes('금액·상품 불일치'));
  await buyer.context.close();
});

test('PAY-05 a full refund: asked for after downloading, approved, sent once, complete only when the provider says so', async () => {
  const buyer = await signIn(person('refund')), { page } = buyer, { order, txn } = await bought(buyer);
  await page.goto(`/orders/${order}`);
  await page.locator('[data-refund-form] select[name=reason]').selectOption('change');
  assert.ok((await page.locator('[data-refund-form]').innerText()).includes('결제한 수단으로'));
  await page.locator('[data-refund-form] input[name=confirm]').check();
  await page.getByRole('button', { name: '환불 요청하기' }).click();
  await eventually('the request', async () => await status(order) === 'refund_requested');
  const { page: studio } = admin;
  await studio.goto(`/studio/orders/${order}`);
  await studio.locator('[data-refund-op=approve] input[name=checked]').check();
  await studio.getByRole('button', { name: '환불 승인' }).click();
  const send = studio.locator('[data-refund-op=card]');
  await send.waitFor();
  assert.equal(await studio.locator('[data-refund-op=complete]').count(), 0);
  await send.locator('input[name=confirmed]').check();
  await send.getByRole('button').click();
  await studio.locator('[data-refund-op=card-pending]').waitFor();
  assert.equal(await status(order), 'refund_requested');
  const mine = () => [...paddle.adjustments.values()].filter((a) => a.transaction_id === txn);
  assert.equal(mine().length, 1);
  await paddle.webhook('adjustment.updated', paddle.decide(mine()[0].id, 'approved'));
  assert.equal(await status(order), 'refunded');
  assert.notEqual((await issue(buyer, order)).status, 200);
  await paddle.webhook('transaction.completed', paddle.transactions.get(txn));
  assert.equal(await status(order), 'refunded');
  await page.goto(`/orders/${order}`);
  await phase(page, 'refunded');
  await buyer.context.close();
});

test('PAY-06 a partial refund keeps the file; a dispute stops it and a reversal returns it; a provider failure changes nothing', async () => {
  const buyer = await signIn(person('partial')), { order, txn } = await bought(buyer), { page: studio } = admin;
  const partial = async (amount) => {
    await studio.goto(`/studio/orders/${order}`);
    await studio.getByText('일부만 환불하기').click();
    const form = studio.locator('[data-card-partial]');
    await form.locator('input[name=amount]').fill(String(amount));
    await form.locator('input[name=confirmed]').check();
    await form.getByRole('button').click();
    await studio.waitForURL(/(saved|error)=/);
    return new URL(studio.url()).searchParams;
  };
  assert.equal((await partial(5000)).get('error'), 'CN_CARD_PARTIAL_INVALID');
  assert.equal((await partial(1000)).get('saved'), 'card_partial_sent');
  const [made] = [...paddle.adjustments.values()].filter((a) => a.transaction_id === txn);
  assert.equal(made.totals.total, '1000');
  await paddle.webhook('adjustment.updated', paddle.decide(made.id, 'approved'));
  assert.equal(await status(order), 'paid');
  assert.equal((await issue(buyer, order)).status, 200);
  await paddle.webhook('adjustment.created', paddle.adjust(txn, 'chargeback', { total: 4000 }));
  assert.notEqual((await issue(buyer, order)).status, 200);
  await paddle.webhook('adjustment.created', paddle.adjust(txn, 'chargeback_reverse', { total: 4000 }));
  assert.equal(await status(order), 'paid');
  const second = await bought(buyer);
  await rows(`update private.card_transactions set refund_claimed_at = null`);
  await studio.goto(`/studio/orders/${second.order}`);
  paddle.failNext(2);
  await studio.getByRole('button', { name: '결제사에서 상태 다시 확인' }).click();
  await studio.waitForURL(/error=CN_CARD_PROVIDER/);
  paddle.failNext(0);
  assert.equal(await status(second.order), 'paid');
  await buyer.context.close();
});

test('PAY-07 cancelling an unpaid order closes its payment; money that still arrives is flagged, never lost', async () => {
  const buyer = await signIn(person('cancel')), { page } = buyer, order = await open(buyer, await product());
  await page.goto(`/orders/${order}`);
  await page.getByRole('button', { name: '요청 접수' }).click();
  await eventually('the cancellation', async () => await status(order) === 'cancelled');
  await eventually('the provider to be told', async () => paddle.of(order)[0].status === 'canceled');
  const late = await open(buyer, await product());
  await rows(`update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'customer' where id = $1`, [late]);
  await paddle.webhook('transaction.completed', paddle.pay(paddle.of(late)[0].id));
  const kept = await one('select problem, status from private.card_transactions where order_id = $1', [late]);
  assert.ok(kept.status === 'completed' && (kept.problem === 'order_closed' || await status(late) === 'paid'), JSON.stringify(kept));
  await buyer.context.close();
});

test('PAY-08 Studio keeps test money out of real sales, prints a list without customers, and customers cannot reach any of it', async () => {
  const { page } = admin;
  const payer = await signIn(person('payer')); await bought(payer); await payer.context.close();
  await page.goto('/studio/sales?range=7d&env=sandbox');
  assert.ok((await page.locator('[data-sales=sandbox]').innerText()).includes('실제 매출이 아닙니다'));
  assert.match(await page.locator('[data-provider-figures]').innerText(), /USD/);
  await page.goto('/studio/sales?range=7d');
  assert.match(await page.locator('[data-sales=live]').innerText(), /총 결제액\s+선택 기간\s+₩0\s/);
  const csv = await (await admin.context.request.get('/api/studio/payments?env=sandbox&state=all')).text();
  assert.match(csv, /CN-/); assert.doesNotMatch(csv, /example\.test|Synthetic buyer/);
  const buyer = await signIn(person('nosy'));
  for (const [name, args] of [['studio_card_payments', { p_environment: 'sandbox' }], ['studio_sales', { p_from: '2026-12-01', p_to: '2026-12-31' }], ['studio_policies', {}], ['card_facts_apply', { p_environment: 'sandbox', p_transaction: {} }], ['card_event_store', { p_environment: 'sandbox', p_event: 'x', p_type: 'a.b', p_occurred_at: '2026-01-01', p_data: {} }]]) assert.ok((await rest(buyer.token, `rpc/${name}`, args)).status >= 400, name);
  for (const path of ['/studio/payments', '/api/studio/payments']) assert.ok([401, 403, 404].includes((await buyer.context.request.get(path)).status()), path);
  await buyer.context.close();
});

const editor = async (slug, locale) => (await one(`select id from private.policy_documents where slug = $1 and locale = $2 and state in ('draft', 'review') order by created_at desc limit 1`, [slug, locale])).id;
const savedState = (page) => page.locator('[data-save-state=saved]').waitFor();
async function publish(page, note, day) {
  await page.getByLabel('바뀐 내용').fill(note);
  await page.locator('input[type=date]').fill(day);
  await savedState(page);
  await page.getByRole('button', { name: '공개하기…' }).click();
  const box = page.locator('[data-publish]');
  await box.getByRole('checkbox').check();
  return box;
}
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

test('CMS-01 the texts in the code become eight drafts; writing one shows nothing to visitors until it is published, then at once', async () => {
  const { page } = admin;
  await page.goto('/studio/settings/policies');
  await page.getByRole('button', { name: '초기 문서 가져오기' }).click();
  await page.waitForURL(/saved=imported/);
  assert.equal((await one('select count(*)::int n from private.policy_documents')).n, 8);
  const id = await editor('license', 'ko');
  await page.goto(`/studio/settings/policies/${id}`);
  await page.getByLabel('조항 제목').fill('STACK 새 조항 제목');
  await page.getByRole('button', { name: '+ 안내 상자' }).or(page.getByRole('button', { name: /^\+ .*(안내|정보).*상자/ })).first().click();
  const added = page.locator('[data-block=note] textarea').last();
  await added.fill('전화: ');
  await added.press('End');
  await page.locator('select').filter({ hasText: '고르기' }).selectOption('support.phone');
  assert.equal(await added.inputValue(), '전화: {{support.phone}}');
  await savedState(page);
  await page.getByRole('button', { name: '실행 취소' }).click();
  assert.notEqual(await added.inputValue().catch(() => ''), '전화: {{support.phone}}');
  await page.getByRole('button', { name: '다시 실행' }).click();
  assert.equal(await added.inputValue(), '전화: {{support.phone}}');
  await savedState(page);
  assert.doesNotMatch((await visitor('/license')).text, /STACK 새 조항 제목/);
  await page.frameLocator('iframe').getByRole('heading', { name: /STACK 새 조항 제목/ }).first().waitFor();
  const box = await publish(page, 'STACK 첫 공개', today());
  await box.getByRole('button', { name: '지금 공개' }).click();
  await page.waitForURL(/saved=published/);
  const shown = (await visitor('/license')).text;
  assert.match(shown, /STACK 새 조항 제목/); assert.match(shown, /준비중/);
  assert.equal((await rest(null, 'rpc/studio_policy', { p_id: id })).status >= 400, true);
  await page.goto(`/studio/settings/policies/${id}`);
  await page.locator('[data-policy-readonly=live]').waitFor();
});

test('CMS-02 a phone number saved in Studio replaces “(준비중)” without publishing again', async () => {
  const { page } = admin;
  const current = (await rest(null, 'rpc/seller_public', {})).data;
  assert.equal(current.values.support_phone ?? null, null);
  await page.goto('/studio/settings/seller');
  await page.locator('input[name=support_phone]:not([type=checkbox])').fill('02-1234-5678');
  await page.locator('form').filter({ has: page.locator('input[name=support_phone]:not([type=checkbox])') }).getByRole('button', { name: '변경 내용 확인' }).or(page.getByRole('button', { name: '공개 정보 저장' })).first().click();
  const confirm = page.getByRole('button', { name: '공개 정보 저장' });
  if (await confirm.isVisible()) await confirm.click();
  await page.getByRole('status').filter({ hasText: /저장/ }).first().waitFor();
  await eventually('the number', async () => /02-1234-5678/.test((await visitor('/license')).text));
});

test('CMS-03 two windows: the older one stops saving and keeps its text; leaving with unsaved text asks', async () => {
  const { page, context } = admin, id = await editor('terms', 'ko');
  await page.goto(`/studio/settings/policies/${id}`);
  const second = await context.newPage();
  await second.goto(`/studio/settings/policies/${id}`);
  await second.getByLabel('조항 제목').fill('두 번째 창'); await savedState(second); await second.locator('[data-dirty]').waitFor({ state: 'detached' });
  await page.getByLabel('조항 제목').fill('첫 번째 창');
  await page.locator('[data-editor-error=CN_POLICY_STALE]').waitFor();
  assert.equal(await page.getByLabel('조항 제목').inputValue(), '첫 번째 창');
  let asked = ''; page.once('dialog', (dialog) => { asked = dialog.message(); void dialog.dismiss(); });
  await page.getByRole('link', { name: '정책 목록' }).click();
  await eventually('the question', () => asked);
  assert.match(asked, /저장하지 않은/); assert.match(page.url(), new RegExp(id));
  page.once('dialog', (dialog) => dialog.accept());
  await page.goto('/studio');
  await second.close();
});

test('CMS-04 a scheduled version appears by itself at its time; a second version keeps the first readable; the order remembers its own', async () => {
  const { page } = admin, id = await editor('refund', 'ko');
  await page.goto(`/studio/settings/policies/${id}`);
  let box = await publish(page, 'STACK 환불 첫 버전', today());
  await box.getByRole('button', { name: '지금 공개' }).click();
  await page.waitForURL(/saved=published/);
  const buyer = await signIn(person('policy')), { order } = await bought(buyer);
  await page.goto('/studio/settings/policies');
  await page.locator('[data-policy-slot=refund-ko]').getByRole('button', { name: '새 버전 만들기' }).click();
  await page.waitForURL(/policies\/[0-9a-f-]{36}$/);
  const next = page.url().split('/').at(-1);
  await page.getByLabel('조항 제목').fill('STACK 두 번째 버전 조항');
  const soon = new Date(Date.now() + 9 * 3600_000 + 86_400_000).toISOString().slice(0, 16);
  box = await publish(page, 'STACK 두 번째', soon.slice(0, 10));
  await box.getByLabel('예약 공개').check();
  await box.getByLabel('예약 시각').fill(soon);
  await box.getByRole('button', { name: '공개 예약' }).click();
  await page.waitForURL(/saved=scheduled/);
  assert.doesNotMatch((await visitor('/refund')).text, /STACK 두 번째 버전 조항/);
  // The clock is moved by moving the times, as nothing on the site runs at the chosen minute.
  await rows(`alter table private.policy_documents disable trigger user`);
  await rows(`update private.policy_documents set publish_at = now() - interval '1 minute', effective_on = (now() at time zone 'Asia/Seoul')::date where id = $1`, [next]);
  await rows(`alter table private.policy_documents enable trigger user`);
  assert.match((await visitor('/refund')).text, /STACK 두 번째 버전 조항/);
  const first = await visitor('/refund?version=1');
  assert.equal(first.status, 200); assert.doesNotMatch(first.text, /STACK 두 번째 버전 조항/);
  await buyer.page.goto(`/orders/${order}`);
  assert.match(await buyer.page.locator('[data-order-policies]').innerText(), /환불 정책 버전 1/);
  await page.goto(`/studio/orders/${order}`);
  assert.match(await page.locator('[data-order-policies]').innerText(), /버전 1/);
  await buyer.context.close();
});
