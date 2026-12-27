// Many connections at once against card payments (migration 23) and policies (migration 22) on a real PostgreSQL server:
// PGlite has one connection and cannot show locks or deadlocks. Same rules as studio-throttle.mjs: a disposable local
// cluster only (PGHOST a socket directory or loopback address, without Supabase's API roles); synthetic ids; own database.
//   node tests/postgres/payments-policies.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const repo = join(import.meta.dirname, '..', '..'), host = process.env.PGHOST ?? '';
if (!(host.startsWith('/') || ['127.0.0.1', 'localhost', '::1'].includes(host))) { console.error('Refusing to run: PGHOST must be a disposable local cluster.'); process.exit(2); }
const CONNECTIONS = 24, ROUNDS = 10, DB = `payments_policies_${process.pid}`, ROLES = ['anon', 'authenticated', 'service_role'];
const connect = async (database = DB) => { const client = new pg.Client({ database }); await client.connect(); return client; };
const root = await connect('postgres');
if ((await root.query('select 1 from pg_roles where rolname = any($1)', [ROLES])).rows.length) { console.error('Refusing to run: the API roles already exist. Use a fresh cluster.'); await root.end(); process.exit(2); }
let step = 'setup', serial = 0, clock = Date.now(), passed = 0, clients = [], setup;
const pass = (line) => { passed += 1; console.log(`PASS ${line}`); };
const id = (kind) => `${kind}_${String(serial += 1).padStart(26, '0')}`;
const tick = () => new Date(clock += 1000).toISOString();
const PRODUCT = id('pro'), admin = randomUUID(), adminSession = randomUUID();
const claims = (sub, session, extra = {}) => ({ sub, role: 'authenticated', session_id: session, app_metadata: { provider: 'google', providers: ['google'] }, amr: [{ method: 'oauth', timestamp: 1 }], ...extra });
const as = async (client, role, who, sql, params) => {
  await client.query('begin');
  try {
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [who ? JSON.stringify(who) : '']);
    await client.query(`set local role ${role}`);
    const rows = (await client.query(sql, params)).rows;
    await client.query('commit');
    return rows.length ? Object.values(rows[0])[0] : null;
  } catch (error) { await client.query('rollback'); throw error; }
};
const service = (client, sql, params) => as(client, 'service_role', null, sql, params);
const operator = (client, sql, params) => as(client, 'authenticated', claims(admin, adminSession, { aal: 'aal2', amr: [{ method: 'totp', timestamp: 2 }, { method: 'oauth', timestamp: 1 }] }), sql, params);
const customer = (client, who, sql, params) => as(client, 'authenticated', claims(who.user, who.session), sql, params);
const one = async (sql, params) => Object.values((await setup.query(sql, params)).rows[0])[0];
/** Runs every call at the same time; only the named refusals are allowed. A deadlock (40P01) always fails. */
const race = async (calls, allowed = /^$/) => {
  const out = await Promise.allSettled(calls.map((call, n) => call(clients[n % clients.length])));
  for (const r of out) if (r.status === 'rejected') { assert.notEqual(r.reason.code, '40P01', `${step}: deadlock`); assert.match(r.reason.message, allowed, step); }
  return out;
};
const done = (out) => out.filter((r) => r.status === 'fulfilled');
const shuffled = (list) => list.map((value) => [Math.random(), value]).sort((a, b) => a[0] - b[0]).map(([, value]) => value);

try {
  await root.query(`create database ${DB}`);
  setup = await connect();
  await setup.query(readFileSync(join(repo, 'tests/support/supabase-stub.sql'), 'utf8'));
  for (const file of readdirSync(join(repo, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort()) await setup.query(readFileSync(join(repo, 'supabase/migrations', file), 'utf8'));
  const factor = randomUUID();
  await setup.query(`insert into auth.users (id, email) values ($1, 'admin@example.test')`, [admin]);
  await setup.query(`insert into public.admin_grants (user_id, granted_by, enroll_until) values ($1, 'test', now() + interval '10 minutes')`, [admin]);
  await setup.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [factor, admin]);
  await setup.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [adminSession, admin, factor]);
  await service(setup, 'select public.studio_mfa_register($1, $2, $3)', [admin, adminSession, factor]);
  const product = await one(`insert into public.products (slug, title, price_krw, description, cover_path) values ('test-card', 'Synthetic', 5000, 'TEST ONLY', '/covers/test.jpg') returning id`);
  const asset = await one(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, 'test/a.pdf', 10, $2, 'v1') returning id`, [product, 'a'.repeat(64)]);
  await setup.query('insert into public.asset_verifications (asset_version_id, ok) values ($1, true)', [asset]);
  await setup.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  await setup.query(`insert into public.consent_documents (id, kind, title, body, status, approval_note) values ('test-buy', 'purchase', 'T', 'TEST ONLY', 'active', 'test'), ('test-get', 'download', 'T', 'TEST ONLY', 'active', 'test')`);
  await setup.query(`update private.feature_switches set enabled = true where name = 'card_sandbox'`);
  await setup.query(`insert into private.card_products (environment, category_id, provider_product_id) select 'sandbox', category_id, $1 from public.products where id = $2`, [PRODUCT, product]);
  clients = await Promise.all(Array.from({ length: CONNECTIONS }, () => connect()));

  const person = async () => { const who = { user: randomUUID(), session: randomUUID() }; await setup.query('insert into auth.users (id, email) values ($1, $2)', [who.user, `${who.user}@example.test`]); await setup.query('insert into auth.sessions (id, user_id) values ($1, $2)', [who.session, who.user]); return who; };
  const place = (client, who) => customer(client, who, `select public.place_card_order('test-card', 'test-buy', 5000, 'sandbox', 'ko')`);
  const attach = (client, order, txn) => service(client, `select public.card_transaction_attach($1, 'sandbox', $2, $3, 5000)`, [order, txn, PRODUCT]);
  const facts = (order, txn, status = 'completed') => ({ id: txn, status, order_id: order, currency: 'KRW', total: 5000, tax: 455, fee: 90, earnings: 4455, payout_currency: 'USD', method: 'card', paid_at: null, error: null, updated_at: tick(), items: [{ product_id: PRODUCT, amount: 5000, currency: 'KRW', quantity: 1 }] });
  const adjustment = (txn, over = {}) => ({ id: id('adj'), transaction_id: txn, action: 'refund', status: 'approved', total: 5000, currency: 'KRW', updated_at: tick(), ...over });
  const event = async (client, type, data, evt = id('evt')) => { await service(client, `select public.card_event_store('sandbox', $1, $2, $3, $4)`, [evt, type, data.updated_at, JSON.stringify(data)]); await service(client, 'select public.card_events_process($1)', [evt]); };
  const apply = (client, txn, adj = []) => service(client, `select public.card_facts_apply('sandbox', $1, $2)`, [txn && JSON.stringify(txn), JSON.stringify(adj)]);
  const bought = async () => { const who = await person(), order = await place(setup, who), txn = id('txn'); await attach(setup, order, txn); await apply(setup, facts(order, txn)); return { who, order, txn }; };
  const status = (order) => one('select status from public.orders where id = $1', [order]);
  const audits = (order, kind) => one('select count(*)::int from public.audit_events where order_id = $1 and kind = $2', [order, kind]);

  step = 'C1';
  for (let round = 0; round < ROUNDS; round += 1) {
    const who = await person(), orders = await race(clients.map(() => (client) => place(client, who)));
    assert.equal(new Set(orders.map((r) => r.value)).size, 1);
    const order = orders[0].value, used = await race(clients.map(() => (client) => attach(client, order, id('txn'))));
    assert.equal(new Set(used.map((r) => r.value)).size, 1);
    assert.equal(await one('select count(*)::int from private.card_transactions where order_id = $1', [order]), 1);
  }
  pass(`C1 ${CONNECTIONS} windows order and open a payment at once (${ROUNDS} rounds): one order, one transaction, everyone gets it`);

  step = 'C2';
  for (let round = 0; round < ROUNDS; round += 1) {
    const who = await person(), order = await place(setup, who), txn = id('txn'), same = id('evt');
    await attach(setup, order, txn);
    const paid = facts(order, txn), early = { ...facts(order, txn, 'ready'), updated_at: new Date(clock - 60_000).toISOString() };
    await race(shuffled([...Array(10).fill((c) => event(c, 'transaction.completed', paid, same)), ...Array(5).fill((c) => event(c, 'transaction.updated', early)), ...Array(5).fill((c) => apply(c, paid)), ...Array(4).fill((c) => service(c, 'select public.card_events_process()'))]));
    assert.equal(await status(order), 'paid');
    assert.equal(await audits(order, 'card_payment_completed'), 1);
    assert.equal(await one(`select count(*)::int from public.notification_outbox where order_id = $1 and kind = 'library_ready'`, [order]), 1);
    assert.equal(await one('select deliveries from private.card_events where event_id = $1', [same]), 10);
  }
  pass(`C2 the same message ten times, late messages, direct checks and the retry run together (${ROUNDS} rounds): delivered exactly once, all deliveries counted`);

  step = 'C3';
  const ends = {};
  for (let round = 0; round < ROUNDS * 2; round += 1) {
    const who = await person(), order = await place(setup, who), txn = id('txn');
    await attach(setup, order, txn);
    await race(shuffled([...Array(6).fill((c) => customer(c, who, `select public.request_refund($1, 'change', null)`, [order])), ...Array(6).fill((c) => event(c, 'transaction.completed', facts(order, txn)))]), /CN_/);
    const end = await status(order); ends[end] = (ends[end] ?? 0) + 1;
    assert.ok(['paid', 'refund_requested'].includes(end), `the money is never lost behind ${end}`);
    assert.equal(await one('select count(*)::int from public.refund_requests where order_id = $1', [order]), end === 'refund_requested' ? 1 : 0);
  }
  pass(`C3 cancelling while the payment arrives (${ROUNDS * 2} rounds): ${JSON.stringify(ends)}; never cancelled with the money kept`);

  step = 'C4';
  for (let round = 0; round < ROUNDS; round += 1) {
    const { who, order, txn } = await bought();
    await customer(setup, who, `select public.request_refund($1, 'change', null)`, [order]);
    const refund = await one('select id from public.refund_requests where order_id = $1', [order]);
    await operator(setup, 'select public.studio_refund_approve($1)', [refund]);
    const claimed = await race(clients.map(() => (client) => operator(client, 'select public.studio_card_refund_claim($1)', [refund])), /CN_CARD_REFUND_PENDING/);
    assert.equal(done(claimed).length, 1, 'the provider is asked once');
    const adj = adjustment(txn);
    await race(shuffled([...Array(8).fill((c) => event(c, 'adjustment.updated', adj)), ...Array(8).fill((c) => apply(c, facts(order, txn), [adj])), ...Array(4).fill((c) => operator(c, 'select public.studio_card_refund_claim($1)', [refund])), ...Array(4).fill((c) => customer(c, who, `select public.issue_download($1, 'test-get')`, [order]))]), /CN_/);
    assert.equal(await status(order), 'refunded');
    assert.equal(await one(`select count(*)::int from public.refund_requests where order_id = $1 and state = 'completed'`, [order]), 1);
  }
  pass(`C4 ${CONNECTIONS} presses of “send the refund” (${ROUNDS} rounds): one claim; the provider's answers arriving together complete the refund once`);

  step = 'C5';
  let kept = 0, ended = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const { who, order, txn } = await bought();
    const out = await race(shuffled([...Array(4).fill((c) => operator(c, 'select public.studio_card_partial_claim($1, 1000)', [order])), ...Array(4).fill((c) => customer(c, who, `select public.request_refund($1, 'change', null)`, [order])),
      ...Array(4).fill((c) => event(c, 'adjustment.created', adjustment(txn, { action: 'chargeback' }))), ...Array(4).fill((c) => customer(c, who, `select public.issue_download($1, 'test-get')`, [order]))]), /CN_/);
    assert.ok(done(out).length > 0);
    await assert.rejects(customer(setup, who, `select public.issue_download($1, 'test-get')`, [order]), /CN_/, 'a disputed payment opens nothing');
    if (await status(order) === 'paid') kept += 1; else ended += 1;
  }
  pass(`C5 partial refund, refund request, dispute and download together (${ROUNDS} rounds; ${kept} still marked paid, ${ended} not): no deadlock, no download afterwards`);

  step = 'D1';
  const body = (title) => JSON.stringify({ title, description: 'About', summary: ['One'], clauses: [{ id: 'purpose', title: 'Purpose', body: ['TEST ONLY', { seller: 'identity' }] }] });
  const today = await one('select private.seoul_day(now())::text');
  for (let round = 0; round < ROUNDS; round += 1) {
    const opened = await race(clients.map(() => (client) => operator(client, `select public.studio_policy_start('terms', 'ko', null, $1)`, [body(`Round ${round}`)])), /CN_POLICY_OPEN/);
    assert.equal(done(opened).length, 1);
    const draft = done(opened)[0].value;
    const saved = await race(clients.map((_, n) => (client) => operator(client, `select public.studio_policy_save($1, 1, $2, 'Note', 'none', $3, null)`, [draft, body(`Round ${round} window ${n}`), today])), /CN_POLICY_STALE/);
    assert.equal(done(saved).length, 1, 'one window saves, the others are told');
    const text = await one('select content::text from private.policy_documents where id = $1', [draft]), revision = await one('select revision from private.policy_documents where id = $1', [draft]);
    const published = await race(clients.map((_, n) => (client) => (n % 3 ? operator(client, 'select public.studio_policy_publish($1, $2, null, true)', [draft, revision]) : operator(client, `select public.studio_policy_move($1, $2, 'archived')`, [draft, revision]))), /CN_POLICY_(STALE|STATE)/);
    assert.equal(done(published).length, 1);
    assert.equal(await one('select content::text from private.policy_documents where id = $1', [draft]), text);
  }
  const versions = (await setup.query(`select version from private.policy_documents where slug = 'terms' and version is not null order by 1`)).rows.map((r) => r.version);
  assert.deepEqual(versions, versions.map((_, n) => n + 1), 'versions without gaps or repeats');
  pass(`D1 ${CONNECTIONS} windows start, save and publish or put away one policy (${ROUNDS} rounds): one draft, one save, one decision; versions 1–${versions.length} without gaps`);

  step = 'D2';
  await operator(setup, `select public.studio_policy_start('refund', 'ko', null, $1)`, [body('First refund')]);
  const first = await one(`select id from private.policy_documents where slug = 'refund'`);
  await operator(setup, `select public.studio_policy_save($1, 1, $2, 'Note', 'none', $3, null)`, [first, body('First refund'), today]);
  await operator(setup, 'select public.studio_policy_publish($1, 2, null, true)', [first]);
  await operator(setup, `select public.studio_policy_start('refund', 'ko', null, $1)`, [body('Second refund')]);
  const second = await one(`select id from private.policy_documents where slug = 'refund' and state = 'draft'`);
  await operator(setup, `select public.studio_policy_save($1, 1, $2, 'Note', 'none', $3, null)`, [second, body('Second refund'), today]);
  const people = []; while (people.length < CONNECTIONS - 1) people.push(await person());
  const placed = await race([(client) => operator(client, 'select public.studio_policy_publish($1, 2, null, true)', [second]), ...people.map((who) => (client) => place(client, who))]);
  const recorded = (await setup.query(`select p.version, count(*)::int n from public.order_policies p where slug = 'refund' and order_id = any($1) group by 1 order by 1`, [placed.slice(1).map((r) => r.value)])).rows;
  assert.equal(recorded.reduce((sum, r) => sum + r.n, 0), people.length, 'every order records exactly one version');
  pass(`D2 ${people.length} orders while a new refund policy is published: each records one version (${recorded.map((r) => `v${r.version}: ${r.n}`).join(', ')})`);
  console.log(`ALL PASSED (${passed} checks), PostgreSQL ${await one('show server_version')}`);
} catch (error) { process.exitCode = 1; console.error(`FAIL during ${step}:`, error); } finally {
  await Promise.allSettled(clients.map((client) => client.end())); await setup?.end();
  await root.query(`drop database if exists ${DB} with (force)`);
  for (const role of ROLES) await root.query(`drop role if exists ${role}`);
  await root.end();
}
