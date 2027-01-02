// Account closure (DEC-102, migration 19) against a real Supabase Auth server, PostgREST and PostgreSQL 17, through the
// app's own pages, server actions and route handlers in Chromium. Synthetic accounts only. How to run: README.md.
import { nobody } from '../support/no-outside.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '@playwright/test';
import { totp } from '../support/totp.mjs';
import { appUrl, gatewayUrl, jwtMode, startStack } from './stack.mjs';

let stack, browser, admin, operatorPerson, account;
const evidence = (label, value) => console.log(`EVIDENCE ${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
const rows = async (sql, params) => (await stack.db.query(sql, params)).rows;
const one = async (sql, params) => (await rows(sql, params))[0];

let serial = 0;
const newPerson = (label) => {
  serial += 1;
  const person = { sub: `9000000000000${String(serial).padStart(4, '0')}`, email: `${label}.${serial}@example.test`, name: `Synthetic ${label} ${serial}` };
  stack.accounts.set(person.sub, person);
  return person;
};

/** Signs in through the app: login page -> Auth -> fake Google -> Auth -> /auth/callback -> next. */
async function signIn(person, next = '/account', context) {
  const own = context ?? await browser.newContext({ baseURL: appUrl, viewport: { width: 1024, height: 900 } });
  const page = await own.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.locator(`[data-sub="${person.sub}"]`).click();
  await page.waitForURL((url) => url.origin === appUrl && url.pathname !== '/login' && !url.pathname.startsWith('/auth/'));
  const device = { person, context: own, page, tokens: await tokensOf(own) };
  if (device.tokens) device.user = claimsOf(device.tokens.access_token).sub;
  return device;
}
async function tokensOf(context) {
  const parts = (await context.cookies(appUrl)).filter(({ name }) => /^sb-.*-auth-token(\.\d+)?$/.test(name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  if (!parts.length) return null;
  const value = decodeURIComponent(parts.map((part) => part.value).join(''));
  return JSON.parse(value.startsWith('base64-') ? Buffer.from(value.slice(7), 'base64url').toString() : value);
}
const claimsOf = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());

/** A call the holder of an access token can make, through the gateway. */
async function rest(token, path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(`${gatewayUrl}${path}`, { method, headers: { apikey: stack.keys.anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, data };
}
const rpc = (device, name, args = {}) => rest(device.tokens.access_token, `/rest/v1/rpc/${name}`, args);
const code = (result) => (result.status < 300 ? 'ok' : (/CN_[A-Z_]+/.exec(JSON.stringify(result.data)) ?? [`HTTP ${result.status}`])[0]);

const products = ['stack-one', 'stack-two', 'stack-three', 'stack-four'];
async function order(device, slug = products[0]) {
  await device.page.goto(`/products/${slug}`);
  await device.page.getByLabel('입금자명').fill('Synthetic Payer');
  const bank = device.page.locator('input[type=radio][name=account]').first();
  if (!await bank.isChecked()) await bank.check();
  await device.page.locator('input[name=agree]').check();
  await device.page.getByRole('button', { name: /주문하기/ }).click();
  await device.page.waitForURL(/\/orders\/[0-9a-f-]{36}$/);
  return device.page.url().split('/').at(-1);
}
async function report(device, id) {
  await device.page.goto(`/orders/${id}`);
  await device.page.getByRole('button', { name: '입금했습니다' }).click();
  await device.page.waitForURL(/reported=1/);
}
/** Studio's own order page. */
async function confirmDeposit(id) {
  const { page } = admin;
  await page.goto(`/studio/orders/${id}`);
  const panel = page.getByRole('region', { name: '입금 확인' });
  await panel.getByLabel('입금 확인 참조').fill('TEST-BANK-REF');
  await panel.getByLabel('통장에 실제로 들어온 금액(원)').fill('1500');
  await panel.getByRole('checkbox').check();
  await panel.getByRole('button', { name: '입금 확인' }).click();
  await page.waitForURL(/saved=/);
}
const paidOrder = async (device, slug) => { const id = await order(device, slug); await confirmDeposit(id); return id; };
const download = (device, body) => device.context.request.post('/api/downloads', { data: body, headers: { origin: appUrl } }).then(async (r) => ({ status: r.status(), ...(await r.json()) }));
const issue = (device, id) => download(device, { action: 'issue', id, consent: true, consentDocument: 'stack-get' });

async function openClosure(device) {
  await device.page.goto('/account/close');
  const form = device.page.locator('[data-close-form]');
  for (const box of await form.getByRole('checkbox').all()) await box.check();
  await form.getByRole('button', { name: '탈퇴 계속하기' }).click();
  return device.page.getByRole('button', { name: '탈퇴하기' });
}
async function close(device) {
  await (await openClosure(device)).click();
  await device.page.waitForURL(/\/account\/closed/);
  return new URL(device.page.url()).searchParams.get('state');
}
const closeRpc = async (device) => {
  const overview = await rpc(device, 'account_closure_overview');
  return rpc(device, 'close_account', { p_acknowledged: ['access', 'restore', 'records'], p_fingerprint: overview.data?.fingerprint ?? '' });
};
const closure = (user) => one('select state, attempts, last_error, facts, completed_at is not null as finished from private.account_closures where user_id = $1', [user]);
const orderRow = (id) => one('select status, cancel_reason, user_id, transfer_reported_at is not null as reported from public.orders where id = $1', [id]);

const authRows = async (user) => ({
  user: await one(`select email, phone, email_change, phone_change, encrypted_password, raw_user_meta_data, raw_app_meta_data, deleted_at is not null as deleted, banned_until, last_sign_in_at is not null as last_sign_in_kept, role, aud from auth.users where id = $1`, [user]),
  identities: await rows('select provider, provider_id, email, identity_data from auth.identities where user_id = $1', [user]),
  sessions: Number((await one('select count(*) from auth.sessions where user_id = $1', [user])).count),
  refresh_tokens: Number((await one('select count(*) from auth.refresh_tokens where user_id = $1', [user])).count),
  factors: Number((await one('select count(*) from auth.mfa_factors where user_id = $1', [user])).count),
  one_time_tokens: Number((await one('select count(*) from auth.one_time_tokens where user_id = $1', [user])).count),
});
/** Every table of every schema that still contains a text, as { "schema.table": rows }. */
async function whereIs(text) {
  const found = {};
  const tables = await rows(`select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('auth', 'public', 'private', 'storage') order by 1`);
  for (const { name } of tables) {
    const { count } = await one(`select count(*)::int as count from ${name} t where position(lower($1) in lower(t::text)) > 0`, [text]);
    if (count) found[name] = count;
  }
  return found;
}
const traces = async (person) => ({ email: await whereIs(person.email), name: await whereIs(person.name), google_id: await whereIs(person.sub) });

before(async () => {
  stack = await startStack();
  browser = await chromium.launch({ proxy: nobody, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  await stack.asPostgres.query(`update private.feature_switches set enabled = true, changed_at = now() where name = 'account_closure'`);
  for (const [index, slug] of products.entries()) {
    const { rows: [{ id }] } = await stack.asPostgres.query(`insert into public.products (slug, title, price_krw, description, cover_path) values ($1, $2, 1500, 'TEST ONLY', '/covers/test.jpg') returning id`, [slug, `Synthetic workbook ${index + 1}`]);
    const { rows: [asset] } = await stack.asPostgres.query(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, $2, 10, $3, 'v1') returning id`, [id, `test/${slug}.pdf`, String(index + 1).repeat(64)]);
    await stack.asPostgres.query('insert into public.asset_verifications (asset_version_id, ok) values ($1, true)', [asset.id]);
    await stack.asPostgres.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset.id, id]);
  }
  await stack.asPostgres.query(`insert into public.consent_documents (id, kind, title, body, status, approval_note) values
    ('stack-buy', 'purchase', 'Synthetic purchase', 'TEST ONLY', 'active', 'test'), ('stack-get', 'download', 'Synthetic download', 'TEST ONLY', 'active', 'test')`);
  // The operator: a real sign-in, a grant written in SQL (as documented) and a real TOTP enrolment in Studio.
  operatorPerson = newPerson('operator');
  admin = await signIn(operatorPerson, '/library');
  await stack.asPostgres.query(`insert into public.admin_grants (user_id, granted_by, enroll_until) values ($1, 'stack test', now() + interval '30 minutes')`, [admin.user]);
  await admin.page.goto('/studio');
  await admin.page.getByLabel('인증 앱 이름').fill('stack test');
  await admin.page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await admin.page.getByLabel('인증 앱의 6자리 코드').fill(totp((await admin.page.getByTestId('totp-secret').innerText()).trim()));
  await admin.page.getByRole('button', { name: '등록 확인' }).click();
  await admin.page.waitForURL(`${appUrl}/studio`);
  admin.tokens = await tokensOf(admin.context);
  account = (await rpc(admin, 'studio_payment_account_save', { p_id: null, p_bank: 'Synthetic Bank', p_number: '000-0000-0000', p_holder: 'Synthetic Payee' })).data;
  assert.equal(code(await rpc(admin, 'studio_payment_account_set_status', { p_id: account, p_status: 'active' })), 'ok');
}, { timeout: 180_000 });
after(async () => { await browser?.close(); await stack?.stop(); if (stack) console.log(`Logs and data directory: ${stack.work}`); });

test('STACK-00 the migrations run as the non-superuser postgres role on the real Auth schema', async () => {
  evidence('auth migrations', await one('select count(*)::int as applied, max(version) as latest from auth.schema_migrations'));
  evidence('app migrations', stack.migrations.length);
  assert.equal((await one(`select rolsuper from pg_roles where rolname = 'postgres'`)).rolsuper, false);
  assert.equal((await one(`select tableowner from pg_tables where schemaname = 'auth' and tablename = 'users'`)).tableowner, 'supabase_auth_admin');
  assert.equal((await one(`select count(*)::int as n from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created'`)).n, 1);
  evidence('auth.jwt() without a token', (await one('select auth.jwt() is null as is_null')));
  for (const table of ['auth.users', 'auth.sessions', 'auth.identities', 'auth.audit_log_entries']) for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.equal((await one('select has_table_privilege($1, $2, $3) as p', [role, table, 'select'])).p, false, `${role} reads ${table}`);
  }
});

test('STACK-01 sign-up and sign-in: real user, Google identity, session, refresh token and claims', async () => {
  const person = newPerson('signup');
  const device = await signIn(person);
  const claims = claimsOf(device.tokens.access_token);
  const header = JSON.parse(Buffer.from(device.tokens.access_token.split('.')[0], 'base64url').toString());
  evidence('token', { alg: header.alg, role: claims.role, aal: claims.aal, amr: claims.amr.map((entry) => entry.method), app_metadata: claims.app_metadata });
  assert.equal(header.alg, jwtMode === 'es256' ? 'ES256' : 'HS256');
  assert.deepEqual(claims.app_metadata.providers, ['google']);
  assert.deepEqual(claims.amr.map((entry) => entry.method), ['oauth']);
  const before = await authRows(device.user);
  assert.equal(before.user.email, person.email);
  assert.deepEqual(before.identities.map((row) => [row.provider, row.provider_id]), [['google', person.sub]]);
  assert.deepEqual([before.sessions, before.refresh_tokens], [1, 1]);
  assert.equal((await one('select display_name from public.profiles where id = $1', [device.user])).display_name, person.name);
  await assert.doesNotReject(device.page.locator('main').getByText(person.email).first().waitFor());
  const again = await signIn(person, '/library');
  assert.equal(again.user, device.user, 'the same Google account is the same user');
  await device.context.close(); await again.context.close();
});

test('STACK-02 closing without orders: completed at once, sign-in details replaced, cookies gone', async () => {
  const person = newPerson('plain');
  const device = await signIn(person);
  const before = await authRows(device.user);
  assert.equal(await close(device), 'done');
  const after = await authRows(device.user);
  evidence('auth rows before', before); evidence('auth rows after', after);
  assert.deepEqual([(await closure(device.user)).state, after.user.deleted, after.sessions, after.refresh_tokens], ['completed', true, 0, 0]);
  assert.notEqual(after.user.email, person.email);
  assert.deepEqual([after.user.raw_user_meta_data, after.identities[0].identity_data], [{}, {}]);
  assert.notEqual(after.identities[0].provider_id, person.sub);
  assert.equal(await tokensOf(device.context), null);
  assert.equal(await one('select 1 from private.closed_account_identity where user_id = $1', [device.user]), undefined);
  assert.equal(await one('select 1 from public.profiles where id = $1', [device.user]), undefined);
  await device.page.goto('/library');
  assert.match(device.page.url(), /\/login\?next=%2Flibrary/);
  await device.context.close();
});

test('STACK-03 no table names a closed account without purchases, the Auth audit log included', async () => {
  const person = newPerson('trace');
  const device = await signIn(person);
  evidence('tables naming the person before', await traces(person));
  assert.equal(await close(device), 'done');
  const left = await traces(person);
  evidence('tables naming the person after', left);
  evidence('audit actions kept', await rows(`select payload ->> 'action' as action, payload ->> 'actor_username' as actor_username, payload -> 'traits' as traits, ip_address from auth.audit_log_entries where position($1 in payload::text) > 0 order by created_at`, [person.email]));
  evidence('tables that still hold the user id', await whereIs(device.user));
  evidence('sign-in flow rows kept by Auth', await rows('select provider_access_token is not null as google_token, auth_code is not null as code from auth.flow_state where user_id = $1', [device.user]));
  assert.deepEqual(left, { email: {}, name: {}, google_id: {} });
  await device.context.close();
});

test('STACK-04 another device: an unexpired access token and its refresh token stop working', async () => {
  const person = newPerson('devices');
  const phone = await signIn(person, '/library'), laptop = await signIn(person);
  assert.equal(phone.user, laptop.user);
  const id = await paidOrder(laptop);
  assert.equal((await rest(phone.tokens.access_token, '/rest/v1/orders?select=id')).data.length, 1);
  assert.equal(await close(laptop), 'done');
  assert.ok(claimsOf(phone.tokens.access_token).exp * 1000 > Date.now() + 1000_000, 'the token itself has not expired');
  const seen = {
    orders: (await rest(phone.tokens.access_token, '/rest/v1/orders?select=id')).data,
    overview: code(await rpc(phone, 'account_closure_overview')),
    issue: code(await rpc(phone, 'issue_download', { p_order: id, p_consent_document: 'stack-get' })),
    place: code(await rpc(phone, 'place_order', { p_slug: products[1], p_consent_document: 'stack-buy', p_account: account, p_depositor: 'x', p_expected_price: 1500 })),
    user: (await rest(phone.tokens.access_token, '/auth/v1/user')).status,
    refresh: (await rest(stack.keys.anon, '/auth/v1/token?grant_type=refresh_token', { refresh_token: phone.tokens.refresh_token })).status,
    laptop_refresh: (await rest(stack.keys.anon, '/auth/v1/token?grant_type=refresh_token', { refresh_token: laptop.tokens.refresh_token })).status,
    download_route: (await issue(phone, id)).code,
  };
  evidence('the other device after closing', seen);
  assert.deepEqual(seen, { orders: [], overview: 'CN_ACCOUNT_CLOSED', issue: 'CN_ACCOUNT_CLOSED', place: 'CN_ACCOUNT_CLOSED', user: 403, refresh: 400, laptop_refresh: 400, download_route: 'CN_AUTH_REQUIRED' });
  await phone.page.goto(`/orders/${id}`);
  assert.match(phone.page.url(), /\/login/);
  await phone.context.close(); await laptop.context.close();
});

test('STACK-05 a buyer: the order stays, contact details are kept apart; the same Google account starts again empty', async () => {
  const person = newPerson('buyer');
  const device = await signIn(person);
  const id = await paidOrder(device);
  assert.equal(await close(device), 'done');
  assert.deepEqual(await orderRow(id), { status: 'paid', cancel_reason: null, user_id: device.user, reported: false });
  assert.deepEqual(await one('select email, display_name from private.closed_account_identity where user_id = $1', [device.user]), { email: person.email, display_name: person.name });
  const left = await traces(person);
  evidence('buyer: tables naming the person after', left);
  assert.deepEqual(left.email, { 'private.closed_account_identity': 1 });
  const again = await signIn(person, '/library');
  assert.notEqual(again.user, device.user);
  await again.page.locator('main').getByText('서재에 표시할 주문이 없습니다').waitFor();
  assert.equal((await again.page.goto(`/orders/${id}`)).status(), 404);
  assert.deepEqual((await authRows(again.user)).identities.map((row) => row.provider_id), [person.sub]);
  assert.equal(await close(again), 'done'); // and the second account closes like the first
  const third = await signIn(person, '/library');
  assert.equal(new Set([device.user, again.user, third.user]).size, 3);
  for (const item of [device, again, third]) await item.context.close();
});

test('STACK-06 unpaid, reported and refunding orders; a deposit confirmed after closing becomes a refund', async () => {
  const person = newPerson('open');
  const device = await signIn(person);
  const unpaid = await order(device, products[0]);
  const reported = await order(device, products[1]); await report(device, reported);
  const refunding = await paidOrder(device, products[2]);
  await device.page.goto(`/orders/${refunding}`);
  await device.page.locator('[data-refund-form]').getByRole('checkbox').check();
  await device.page.getByRole('button', { name: '환불 요청하기' }).click();
  await device.page.locator('[data-refund-status="requested"]').waitFor();
  assert.equal(await close(device), 'done');
  const url = new URL(device.page.url());
  assert.deepEqual([url.searchParams.get('deposit'), url.searchParams.get('refund')], ['1', '1']);
  assert.deepEqual((await closure(device.user)).facts, { orders_cancelled: 1, awaiting_confirmation: 1, refunds_open: 1, records_kept: true });
  assert.deepEqual([(await orderRow(unpaid)).status, (await orderRow(reported)).status, (await orderRow(refunding)).status], ['cancelled', 'awaiting_payment', 'refund_requested']);
  // The operator confirms the reported deposit after the closure, and settles the refund that was open.
  await confirmDeposit(reported);
  assert.equal((await orderRow(reported)).status, 'refund_requested');
  assert.deepEqual(await one('select origin, state, amount_krw, basis_at is not null as basis from public.refund_requests where order_id = $1', [reported]), { origin: 'closure', state: 'requested', amount_krw: 1500, basis: true });
  await admin.page.goto(`/studio/orders/${reported}`);
  await admin.page.getByText(person.email).first().waitFor(); // the kept address, not the one-way code in auth.users
  await admin.page.goto(`/studio/orders/${refunding}`);
  const approve = admin.page.locator('[data-refund-op="approve"]');
  await approve.getByRole('checkbox').check();
  await approve.getByRole('button', { name: '환불 승인' }).click();
  const complete = admin.page.locator('[data-refund-op="complete"]');
  await complete.getByLabel(/송금액/).fill('1,500');
  await complete.getByLabel(/송금 시각/).fill(new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16));
  await complete.getByLabel(/송금 참조/).fill('TEST-TRANSFER');
  await complete.getByRole('checkbox').check();
  await complete.getByRole('button', { name: '송금 완료 기록' }).click();
  await admin.page.getByRole('status').filter({ hasText: '송금 완료를 기록했습니다' }).waitFor();
  assert.equal((await orderRow(refunding)).status, 'refunded');
  await device.context.close();
});

test('STACK-07 downloads already issued or in transfer when the account closes', async () => {
  const device = await signIn(newPerson('download'));
  const issuedOrder = await paidOrder(device, products[0]), movingOrder = await paidOrder(device, products[1]), doneOrder = await paidOrder(device, products[2]);
  const done = await issue(device, doneOrder);
  assert.equal((await download(device, { action: 'transfer', id: done.id })).status, 200);
  assert.equal((await download(device, { action: 'finish', id: done.id, bytes: 10, digest: '3'.repeat(64) })).verified, true);
  const issued = await issue(device, issuedOrder), moving = await issue(device, movingOrder);
  assert.equal((await download(device, { action: 'transfer', id: moving.id })).status, 200);
  const kept = device.tokens;
  assert.equal(await close(device), 'done');
  const state = async (id) => (await one('select state from public.download_attempts where id = $1', [id])).state;
  device.tokens = kept;
  const after = { issued: await state(issued.id), moving: await state(moving.id), done: await state(done.id),
    begin: code(await rpc(device, 'begin_download', { p_attempt: issued.id })),
    finish: code(await rpc(device, 'finish_download', { p_attempt: moving.id, p_bytes: 10, p_digest: '2'.repeat(64), p_failed: false })) };
  evidence('attempts after closing', after);
  assert.deepEqual(after, { issued: 'failed', moving: 'transferring', done: 'receipt_verified', begin: 'CN_ACCOUNT_CLOSED', finish: 'CN_ACCOUNT_CLOSED' });
  await device.context.close();
});

test('STACK-08 the same closure sent many times at once is recorded once', async () => {
  const person = newPerson('repeat');
  const devices = [await signIn(person), await signIn(person), await signIn(person)];
  const buttons = []; for (const device of devices) buttons.push(await openClosure(device));
  await Promise.all(buttons.map((button) => button.click()));
  const ends = await Promise.all(devices.map(async ({ page }) => { await page.waitForURL(/\/account\/closed|\/login/); return new URL(page.url()).pathname + (new URL(page.url()).searchParams.get('state') ? `?state=${new URL(page.url()).searchParams.get('state')}` : ''); }));
  evidence('three devices press the button together', ends);
  assert.ok(ends.includes('/account/closed?state=done'));
  assert.equal((await closure(devices[0].user)).state, 'completed');
  const other = await signIn(newPerson('repeat'));
  const { data: { fingerprint } } = await rpc(other, 'account_closure_overview');
  const answers = await Promise.all(Array.from({ length: 25 }, () => rpc(other, 'close_account', { p_acknowledged: ['access', 'restore', 'records'], p_fingerprint: fingerprint })));
  const count = Object.groupBy(answers.map(code), (value) => value);
  evidence('25 simultaneous close_account calls', Object.fromEntries(Object.entries(count).map(([key, list]) => [key, list.length])));
  assert.equal(count.ok.length, 1); assert.equal(count.CN_ACCOUNT_CLOSED.length, 24);
  assert.equal((await one(`select count(*)::int as n from public.audit_events where kind = 'account_closed' and actor = $1`, [other.user])).n, 1);
  for (const device of [...devices, other]) await device.context.close();
});

test('STACK-09 the Auth server stops in the middle: access is over, Studio finishes it later', async () => {
  const person = newPerson('outage');
  const other = await signIn(person, '/library'), device = await signIn(person);
  stack.gateway.hooks.before = async (method, path) => { if (method === 'DELETE' && path.startsWith('/auth/v1/admin/users/')) await stack.stopAuth(); };
  assert.equal(await close(device), 'pending');
  stack.gateway.hooks.before = null;
  assert.equal(await stack.authRunning(), false);
  evidence('closure while Auth is down', await closure(device.user));
  assert.equal((await closure(device.user)).state, 'access_ended');
  assert.equal((await authRows(device.user)).user.email, person.email, 'nothing was removed yet');
  assert.equal(code(await rpc(other, 'account_closure_overview')), 'CN_ACCOUNT_CLOSED');
  await stack.startAuth();
  // The session still exists in Auth: a refresh succeeds there, and the new token opens nothing.
  const refreshed = await rest(stack.keys.anon, '/auth/v1/token?grant_type=refresh_token', { refresh_token: other.tokens.refresh_token });
  assert.equal(refreshed.status, 200);
  other.tokens = refreshed.data;
  assert.equal(code(await rpc(other, 'account_closure_overview')), 'CN_ACCOUNT_CLOSED');
  assert.deepEqual((await rest(other.tokens.access_token, '/rest/v1/orders?select=id')).data, []);
  await admin.page.goto('/studio/settings/privacy');
  await admin.page.getByRole('button', { name: '이어서 처리' }).first().click();
  await admin.page.getByRole('status').filter({ hasText: '탈퇴 처리를 마쳤습니다' }).waitFor();
  const after = await authRows(device.user);
  evidence('closure after the Studio retry', await closure(device.user));
  assert.deepEqual([(await closure(device.user)).state, after.user.deleted, after.sessions], ['completed', true, 0]);
  await device.context.close(); await other.context.close();
});

test('STACK-10 an unfinished closure is finished by the next sign-in; a lost answer still counts as done', async () => {
  const person = newPerson('callback');
  const device = await signIn(person);
  stack.gateway.hooks.before = (method, path) => (method === 'DELETE' && path.startsWith('/auth/v1/admin/users/') ? 'drop' : null);
  assert.equal(await close(device), 'pending');
  stack.gateway.hooks.before = null;
  const back = await signIn(person, '/library');
  assert.match(back.page.url(), /\/account\/closed\?state=again/);
  assert.equal(back.tokens, null);
  assert.equal((await closure(device.user)).state, 'completed');
  const fresh = await signIn(person, '/library');
  assert.notEqual(fresh.user, device.user);
  // Auth removes the details but its answer never arrives.
  stack.gateway.hooks.after = (method, path) => (method === 'DELETE' && path.startsWith('/auth/v1/admin/users/') ? 'drop' : null);
  assert.equal(await close(Object.assign(fresh)), 'done');
  stack.gateway.hooks.after = null;
  assert.equal((await closure(fresh.user)).state, 'completed');
  for (const item of [device, back, fresh]) await item.context.close();
});

test('STACK-11 Auth down before the button is pressed: nothing is closed', async () => {
  const device = await signIn(newPerson('early'));
  const button = await openClosure(device);
  await stack.stopAuth();
  await button.click();
  await device.page.waitForURL((url) => url.pathname !== '/account/close', { timeout: 15_000 }).catch(() => {});
  evidence('page shown', new URL(device.page.url()).pathname);
  assert.equal(await closure(device.user), undefined);
  await stack.startAuth();
  assert.equal((await authRows(device.user)).user.deleted, false);
  await device.context.close();
});

test('STACK-12 an operator is refused, the only one and one of two; a former operator can close', async () => {
  await admin.page.goto('/account/close');
  await admin.page.locator('[data-close-operator]').waitFor();
  assert.equal(await admin.page.locator('[data-close-form]').count(), 0);
  admin.tokens = await tokensOf(admin.context);
  assert.equal(code(await closeRpc(admin)), 'CN_CLOSURE_OPERATOR');
  const second = await signIn(newPerson('second'));
  const button = await openClosure(second); // the page was opened before the grant
  await stack.asPostgres.query(`insert into public.admin_grants (user_id, granted_by) values ($1, 'stack test')`, [second.user]);
  await button.click();
  await second.page.locator('[data-close-form]').getByRole('alert').waitFor();
  assert.equal(code(await closeRpc(admin)), 'CN_CLOSURE_OPERATOR');
  assert.equal(code(await closeRpc(second)), 'CN_CLOSURE_OPERATOR');
  assert.equal(await closure(second.user), undefined);
  await stack.asPostgres.query('update public.admin_grants set revoked_at = now() where user_id = $1', [second.user]);
  assert.equal(await close(second), 'done');
  await second.context.close();
});

test('STACK-13 a sign-in older than ten minutes, missing confirmations, a changed order and the switch are checked', async () => {
  const device = await signIn(newPerson('checks'));
  const { data: { fingerprint } } = await rpc(device, 'account_closure_overview');
  assert.equal(code(await rpc(device, 'close_account', { p_acknowledged: ['access'], p_fingerprint: fingerprint })), 'CN_CLOSURE_ACK_REQUIRED');
  const button = await openClosure(device);
  await rpc(device, 'place_order', { p_slug: products[0], p_consent_document: 'stack-buy', p_account: account, p_depositor: 'Synthetic', p_expected_price: 1500 });
  await button.click();
  await device.page.locator('[data-close-form]').getByRole('alert').filter({ hasText: '주문 상태가 바뀌었습니다' }).waitFor();
  await stack.db.query(`update auth.sessions set created_at = now() - interval '11 minutes' where user_id = $1`, [device.user]);
  assert.equal(code(await closeRpc(device)), 'CN_REAUTH_REQUIRED');
  // A refreshed token belongs to the same old session: still refused.
  const refreshed = await rest(stack.keys.anon, '/auth/v1/token?grant_type=refresh_token', { refresh_token: device.tokens.refresh_token });
  assert.equal(code(await closeRpc({ tokens: refreshed.data })), 'CN_REAUTH_REQUIRED');
  await device.context.close();
  const again = await signIn(device.person);
  await stack.db.query(`update auth.sessions set created_at = now() - interval '11 minutes' where user_id = $1`, [again.user]);
  await again.page.goto('/account/close');
  await again.page.getByRole('button', { name: 'Google로 다시 로그인' }).click();
  await again.page.locator(`[data-sub="${device.person.sub}"]`).waitFor();
  evidence('prompt that reached the Google page', stack.google.seen.at(-1).prompt ?? null);
  await again.page.locator(`[data-sub="${device.person.sub}"]`).click();
  await again.page.locator('[data-close-form]').waitFor();
  await stack.asPostgres.query(`update private.feature_switches set enabled = false where name = 'account_closure'`);
  again.tokens = await tokensOf(again.context);
  assert.equal(code(await closeRpc(again)), 'CN_CLOSURE_DISABLED');
  await stack.asPostgres.query(`update private.feature_switches set enabled = true where name = 'account_closure'`);
  assert.equal(await closure(again.user), undefined);
  await again.context.close();
});

test('STACK-14 closing while an order is placed: the order is cancelled with the account or refused', async () => {
  const outcomes = {};
  for (let round = 0; round < 10; round += 1) {
    const device = await signIn(newPerson('race'));
    const { data: { fingerprint } } = await rpc(device, 'account_closure_overview');
    const place = () => rpc(device, 'place_order', { p_slug: products[round % 4], p_consent_document: 'stack-buy', p_account: account, p_depositor: 'Synthetic', p_expected_price: 1500 });
    const shut = () => rpc(device, 'close_account', { p_acknowledged: ['access', 'restore', 'records'], p_fingerprint: fingerprint });
    const [placed, closed] = round % 2 ? await Promise.all([place(), shut()]) : (await Promise.all([shut(), place()])).reverse();
    const key = `order ${code(placed)}, closure ${code(closed)}`; outcomes[key] = (outcomes[key] ?? 0) + 1;
    assert.ok(['order ok, closure CN_CLOSURE_CHANGED', 'order CN_ACCOUNT_CLOSED, closure ok'].includes(key), key);
    const live = (await one(`select count(*)::int as n from public.orders where user_id = $1 and status <> 'cancelled'`, [device.user])).n;
    assert.equal(live, await closure(device.user) ? 0 : 1);
    await device.context.close();
  }
  evidence('order against closure, 10 rounds', outcomes);
});

test('STACK-15 closing while the operator confirms the deposit: never a paid order of a closed account', async () => {
  const outcomes = {};
  admin.tokens = await tokensOf(admin.context);
  for (let round = 0; round < 10; round += 1) {
    const device = await signIn(newPerson('payrace'));
    const id = (await rpc(device, 'place_order', { p_slug: products[round % 4], p_consent_document: 'stack-buy', p_account: account, p_depositor: 'Synthetic', p_expected_price: 1500 })).data;
    await rpc(device, 'report_transfer', { p_order: id });
    const { data: { fingerprint } } = await rpc(device, 'account_closure_overview');
    const shut = () => rpc(device, 'close_account', { p_acknowledged: ['access', 'restore', 'records'], p_fingerprint: fingerprint });
    const pay = () => rpc(admin, 'confirm_payment', { p_order: id, p_evidence_ref: 'TEST', p_amount_krw: 1500 });
    const [paid, closed] = round % 2 ? await Promise.all([pay(), shut()]) : (await Promise.all([shut(), pay()])).reverse();
    const status = (await orderRow(id)).status;
    const key = `payment ${code(paid)}, closure ${code(closed)}, order ${status}`; outcomes[key] = (outcomes[key] ?? 0) + 1;
    assert.ok(['payment ok, closure ok, order refund_requested', 'payment ok, closure CN_CLOSURE_CHANGED, order paid'].includes(key), key);
    await device.context.close();
  }
  evidence('payment confirmation against closure, 10 rounds', outcomes);
});

test('STACK-16 without the right to delete from the Auth log the closure still completes and says so', async () => {
  const person = newPerson('nolog');
  const device = await signIn(person);
  await stack.db.query('revoke delete on auth.audit_log_entries from postgres');
  try { assert.equal(await close(device), 'done'); } finally { await stack.db.query('grant delete on auth.audit_log_entries to postgres'); }
  const { state, last_error } = await closure(device.user);
  assert.deepEqual({ state, last_error }, { state: 'completed', last_error: 'audit_log_kept' });
  evidence('kept without the right', await whereIs(person.email));
  await device.context.close();
});

test('STACK-17 a former operator: what Auth keeps of the authenticator', async () => {
  // Last on purpose: it closes the test operator itself, after another operator takes over.
  await stack.asPostgres.query('update public.admin_grants set revoked_at = now() where user_id = $1', [admin.user]);
  await admin.context.close();
  const former = await signIn(operatorPerson);
  assert.equal(await close(former), 'done');
  const after = await authRows(former.user);
  evidence('former operator after closing', { factors: after.factors, sessions: after.sessions, app: await rows('select approved_at is not null as approved, revoked_at is not null as revoked from private.studio_factors where user_id = $1', [former.user]) });
  evidence('factor row', await rows('select friendly_name, status, secret is not null as secret_kept from auth.mfa_factors where user_id = $1', [former.user]));
  await former.context.close();
});
