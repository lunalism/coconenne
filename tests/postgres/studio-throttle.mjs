// Multi-connection check of the studio MFA attempt limit (public.studio_mfa_attempt), the
// authenticator replacement (migration 6), bank-transfer checkout (migration 7), operator notifications (migration 8),
// seller details (migration 9), notices (migration 10), the payment deadline (migration 11), diary series prices (migration 12)
// registration batches (migration 13) and storefront language publication (migration 17) on a real PostgreSQL server. PGlite has one connection, so tests/database.test.ts cannot show that
// simultaneous attempts from separate connections serialize; this script does.
//
// Run ONLY against a disposable local cluster (see docs/VALIDATION.md, "Studio throttle on real
// PostgreSQL"). Connection settings come from the standard libpq variables (PGHOST, PGPORT, PGUSER,
// PGPASSWORD); PGHOST must be a Unix-socket directory or a loopback address. The script refuses a
// cluster that already has Supabase's API roles (anon, authenticated, service_role), creates its
// own database and those roles from tests/support/supabase-stub.sql, applies every migration in
// order, and drops the database and roles again at the end. Synthetic ids only; no keys or tokens.
//
//   pnpm test:postgres   (runs this file through tests/postgres/run-logged.mjs, which keeps stdout, stderr and the exit status)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import pg from 'pg';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const host = process.env.PGHOST ?? '';
if (!(host.startsWith('/') || ['127.0.0.1', 'localhost', '::1'].includes(host))) {
  console.error('Refusing to run: set PGHOST to a local Unix-socket directory or a loopback address of a disposable cluster.');
  process.exit(2);
}
const CONNECTIONS = 25;
const ROUNDS = 10;
const DB = `studio_throttle_${process.pid}`;
const API_ROLES = ['anon', 'authenticated', 'service_role'];
// The scenario being run, for failure reports (see the catch block at the end). Progress is printed as it happens,
// so a crash still shows how far the run got. tests/postgres/run-logged.mjs keeps stdout, stderr and the exit status.
let scenario = 'connect';
const step = (name) => { scenario = name; console.log(`START ${name} (${new Date().toISOString()})`); };
const connect = async (database = DB) => {
  const client = new pg.Client({ database });
  // A connection-level error (e.g. the server terminating a backend) is reported with the scenario, not swallowed.
  client.on('error', (error) => console.error(`CLIENT ERROR during ${scenario}: ${error.stack ?? error}`));
  await client.connect();
  return client;
};

const root = await connect(process.env.PGDATABASE ?? 'postgres');
const existing = (await root.query(`select rolname from pg_roles where rolname = any($1)`, [API_ROLES])).rows;
if (existing.length) {
  console.error(`Refusing to run: roles ${existing.map((row) => row.rolname).join(', ')} already exist. Use a fresh disposable cluster.`);
  await root.end();
  process.exit(2);
}

const admin = randomUUID();
const session = randomUUID();
const results = [];
const pass = (line) => { results.push(line); console.log(`PASS ${line}`); };
await root.query(`create database ${DB}`);
const setup = await connect();
let clients = [];
try {
  step('setup: stub and migrations');
  await setup.query(readFileSync(join(repo, 'tests/support/supabase-stub.sql'), 'utf8'));
  for (const file of readdirSync(join(repo, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort()) {
    await setup.query(readFileSync(join(repo, 'supabase/migrations', file), 'utf8'));
  }
  await setup.query(`insert into auth.users (id, email) values ($1, 'admin@example.test')`, [admin]);
  await setup.query(`insert into public.admin_grants (user_id, granted_by) values ($1, 'throttle test')`, [admin]);
  await setup.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [session, admin]);
  const version = (await setup.query('show server_version')).rows[0].server_version;
  const isolation = (await setup.query('show default_transaction_isolation')).rows[0].default_transaction_isolation;

  // API roles cannot record or reset attempts at all.
  for (const role of ['anon', 'authenticated']) {
    const allowed = (await setup.query(`select has_function_privilege($1, 'public.studio_mfa_attempt(uuid, uuid)', 'execute') as a,
      has_function_privilege($1, 'public.studio_mfa_register(uuid, uuid, uuid)', 'execute') as r`, [role])).rows[0];
    assert.deepEqual(allowed, { a: false, r: false }, `${role} cannot call the attempt or registration functions`);
  }
  pass('privileges: anon and authenticated cannot execute studio_mfa_attempt or studio_mfa_register');

  // One attempt as the app's server makes it: secret-key role, its own transaction, committed.
  const attempt = async (client) => {
    await client.query('begin');
    await client.query('set local role service_role');
    const row = (await client.query('select public.studio_mfa_attempt($1, $2) as r', [admin, session])).rows[0].r;
    await client.query('commit');
    return row;
  };
  const counts = async () => ({
    attempts: (await setup.query(`select attempts from private.studio_throttle where user_id = $1`, [admin])).rows[0]?.attempts ?? 0,
    allowedRows: Number((await setup.query(`select count(*) from public.audit_events where kind = 'studio_mfa_attempt'`)).rows[0].count),
    lockedRows: Number((await setup.query(`select count(*) from public.audit_events where kind = 'studio_mfa_locked'`)).rows[0].count),
  });

  clients = await Promise.all(Array.from({ length: CONNECTIONS }, () => connect()));
  const pids = new Set((await Promise.all(clients.map((client) => client.query('select pg_backend_pid() as p')))).map((r) => r.rows[0].p));
  assert.equal(pids.size, CONNECTIONS, 'each attempt uses its own server connection');

  // A. Simultaneous bursts from no throttle row (first-insert race) and from an expired window (reset race).
  step('A');
  for (const [label, prepare] of [
    ['no row yet', () => setup.query(`delete from private.studio_throttle`)],
    ['expired window', () => setup.query(`update private.studio_throttle set window_started_at = now() - interval '16 minutes', attempts = 5`)],
  ]) {
    for (let round = 1; round <= ROUNDS; round += 1) {
      await prepare();
      const before = await counts();
      const out = await Promise.all(clients.map(attempt));
      const after = await counts();
      const allowed = out.filter((row) => row.allowed);
      assert.equal(allowed.length, 5, `${label} round ${round}: exactly 5 allowed`);
      assert.deepEqual(allowed.map((row) => row.attempt).sort((a, b) => a - b), [1, 2, 3, 4, 5], `${label} round ${round}: unique numbers`);
      assert.equal(after.attempts, CONNECTIONS, `${label} round ${round}: every attempt counted`);
      assert.equal(after.allowedRows - before.allowedRows, 5);
      assert.equal(after.lockedRows - before.lockedRows, CONNECTIONS - 5);
    }
    pass(`A ${label}: ${ROUNDS} rounds x ${CONNECTIONS} simultaneous connections -> exactly 5 allowed (attempts 1-5), all ${CONNECTIONS} counted`);
  }

  // B. The row lock serializes callers: a second attempt waits on the first one's uncommitted update.
  step('B');
  await setup.query(`delete from private.studio_throttle`);
  const [first, second, watcher] = clients;
  await first.query('begin');
  await first.query('set local role service_role');
  await first.query('select public.studio_mfa_attempt($1, $2)', [admin, session]);
  const secondPid = (await second.query('select pg_backend_pid() as p')).rows[0].p;
  const pending = attempt(second);
  let waiting = null;
  for (let i = 0; i < 100 && !waiting; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    waiting = (await watcher.query(`select 1 from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'`, [secondPid])).rows[0];
  }
  assert.ok(waiting, 'second attempt blocks on the first attempt\'s row lock');
  await first.query('commit');
  assert.equal((await pending).attempt, 2, 'after the first commits, the second counts as attempt 2');
  pass('B second attempt waited on the row lock (pg_stat_activity wait_event_type=Lock), then counted as attempt 2');

  // C. A committed attempt survives a failure that follows it on another connection.
  step('C');
  await setup.query(`delete from private.studio_throttle`);
  await attempt(first);
  await second.query('begin');
  await second.query('set local role service_role');
  await assert.rejects(second.query('select public.studio_mfa_register($1, $2, $3)', [admin, session, randomUUID()]), /CN_/);
  await second.query('rollback');
  assert.equal((await counts()).attempts, 1, 'committed attempt survives a failed registration');
  pass('C committed attempt survived a failed registration on another connection');

  // D. Boundary: an attempt is durable once its own transaction commits. Supabase's Data API commits
  step('D');
  //    each RPC request separately and the app never wraps it; a caller that rolls back undoes it.
  await first.query('begin');
  await first.query('set local role service_role');
  await first.query('select public.studio_mfa_attempt($1, $2)', [admin, session]);
  await first.query('rollback');
  assert.equal((await counts()).attempts, 1, 'rolled-back attempt is not kept (PostgreSQL semantics)');
  pass('D an attempt inside a caller-rolled-back transaction is not kept (documented boundary)');

  // E. Authenticator replacement (migration 6): simultaneous begins open one replacement; simultaneous
  step('E');
  //    registrations of the new factor consume the single-use authorization once and keep the limit of two.
  const service = async (client, sql, params) => {
    await client.query('begin');
    await client.query('set local role service_role');
    try { const rows = (await client.query(sql, params)).rows; await client.query('commit'); return rows; }
    catch (error) { await client.query('rollback'); throw error; }
  };
  const operator = async (client, sid, sql, params) => {
    await client.query('begin');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: admin, role: 'authenticated', session_id: sid, aal: 'aal2',
      app_metadata: { provider: 'google', providers: ['google'] }, amr: [{ method: 'totp', timestamp: 2 }, { method: 'oauth', timestamp: 1 }] })]);
    await client.query('set local role authenticated');
    try { const rows = (await client.query(sql, params)).rows; await client.query('commit'); return rows; }
    catch (error) { await client.query('rollback'); throw error; }
  };
  const keep = randomUUID();
  const old = randomUUID();
  const fresh = randomUUID();
  await setup.query(`update public.admin_grants set enroll_until = now() + interval '10 minutes' where user_id = $1`, [admin]);
  for (const factor of [keep, old]) {
    const sid = randomUUID();
    await setup.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [factor, admin]);
    await setup.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [sid, admin, factor]);
    await service(setup, 'select public.studio_mfa_register($1, $2, $3)', [admin, sid, factor]);
  }
  await setup.query(`update public.admin_grants set enroll_until = null where user_id = $1`, [admin]);
  const bound = randomUUID();
  await setup.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [bound, admin, keep]);
  await service(setup, 'select public.studio_mfa_register($1, $2, $3)', [admin, bound, keep]);
  const begins = await Promise.allSettled(clients.map((client) =>
    service(client, 'select public.studio_replacement_begin($1, $2, $3, $4) as id', [admin, bound, keep, old])));
  const begun = begins.filter((result) => result.status === 'fulfilled');
  assert.equal(begun.length, 1, 'exactly one simultaneous begin succeeds');
  assert.ok(begins.filter((result) => result.status === 'rejected').every((result) => /CN_REPLACE_OPEN/.test(result.reason.message)), 'the others are refused as already open');
  const replacementId = begun[0].value[0].id;
  assert.equal(Number((await setup.query(`select count(*) from private.studio_replacements where user_id = $1`, [admin])).rows[0].count), 1);
  // Simultaneous revokes: one revocation, every caller sees the same stage.
  const revokes = await Promise.all(clients.map((client) => operator(client, bound, 'select public.studio_replacement_revoke($1) as s', [replacementId])));
  assert.ok(revokes.every((rows) => rows[0].s === 'revoked'));
  assert.equal(Number((await setup.query(`select count(*) from public.audit_events where kind = 'studio_mfa_factor_revoked'`)).rows[0].count), 1, 'revoked once');
  await setup.query(`delete from auth.mfa_factors where id = $1`, [old]);
  await operator(setup, bound, 'select public.studio_replacement_removed($1)', [replacementId]);
  await setup.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [fresh, admin]);
  await setup.query(`update auth.sessions set factor_id = $2 where id = $1`, [bound, fresh]);
  const registers = await Promise.allSettled(clients.map((client) => service(client, 'select public.studio_mfa_register($1, $2, $3)', [admin, bound, fresh])));
  assert.ok(registers.every((result) => result.status === 'fulfilled'), 'the first approves, the rest re-register the now approved factor');
  assert.equal(Number((await setup.query(`select count(*) from public.audit_events where kind = 'studio_mfa_factor_approved' and detail ->> 'factor' = $1`, [fresh])).rows[0].count), 1, 'approved once');
  assert.equal((await setup.query(`select stage from private.studio_replacements where id = $1`, [replacementId])).rows[0].stage, 'completed');
  assert.equal(Number((await setup.query(`select count(*) from private.studio_factors where user_id = $1 and revoked_at is null`, [admin])).rows[0].count), 2, 'still two approved factors');
  pass(`E replacement: ${CONNECTIONS} simultaneous begins -> 1 open replacement; ${CONNECTIONS} simultaneous revokes -> 1 revocation; ${CONNECTIONS} simultaneous registrations -> 1 approval, completed, 2 approved factors`);

  // F. Bank-transfer checkout (migration 7). Synthetic product, notices and account only.
  step('F');
  const product = (await setup.query(`insert into public.products (slug, title, price_krw, description, cover_path) values ('test-concurrent', 'Synthetic concurrent workbook', 1500, 'TEST ONLY', '/covers/test.jpg') returning id`)).rows[0].id;
  const assetId = (await setup.query(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    values ($1, 'test/concurrent.pdf', 10, $2, 'v1') returning id`, [product, 'a'.repeat(64)])).rows[0].id;
  await setup.query(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [assetId]);
  await setup.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [assetId, product]);
  await setup.query(`insert into public.consent_documents (id, kind, title, body, status, approval_note) values
    ('test-buy', 'purchase', 'Synthetic purchase', 'TEST ONLY', 'active', 'test'), ('test-get', 'download', 'Synthetic download', 'TEST ONLY', 'active', 'test')`);
  const account = (await operator(setup, bound, `select public.studio_payment_account_save(null, 'Synthetic Bank', '000-0000-0000', 'Synthetic Payee') as id`))[0].id;
  await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]);
  const customer = async (client, user, sid, sql, params) => {
    await client.query('begin');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, role: 'authenticated', session_id: sid,
      app_metadata: { provider: 'google', providers: ['google'] }, amr: [{ method: 'oauth', timestamp: 1 }] })]);
    await client.query('set local role authenticated');
    try { const rows = (await client.query(sql, params)).rows; await client.query('commit'); return rows; }
    catch (error) { await client.query('rollback'); throw error; }
  };
  const newCustomer = async () => {
    const user = randomUUID(); const sid = randomUUID();
    await setup.query(`insert into auth.users (id, email) values ($1, $2)`, [user, `${user}@example.test`]);
    await setup.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [sid, user]);
    return { user, sid };
  };
  const placeSql = `select public.place_order('test-concurrent', 'test-buy', $1, 'Synthetic Payer', 1500) as id`;
  // F1. The same customer submits 25 times at once: one order, one snapshot, every call gets its id.
  step('F1');
  const buyer = await newCustomer();
  const same = await Promise.all(clients.map((client) => customer(client, buyer.user, buyer.sid, placeSql, [account])));
  assert.equal(new Set(same.map((rows) => rows[0].id)).size, 1, 'one order id for all duplicate submissions');
  assert.equal(Number((await setup.query(`select count(*) from public.order_payments where user_id = $1`, [buyer.user])).rows[0].count), 1);
  // F2. 24 customers order while the operator deactivates the only account, for ${ROUNDS} rounds. Each order either
  step('F2');
  //     commits with a full snapshot or is refused with CN_NO_PAYMENT_ACCOUNT; afterwards nobody can order.
  let committed = 0; let refused = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]);
    const people = await Promise.all(clients.slice(1).map(() => newCustomer()));
    const outcomes = await Promise.allSettled([
      ...people.map((person, index) => customer(clients[index + 1], person.user, person.sid, placeSql, [account])),
      operator(clients[0], bound, `select public.studio_payment_account_set_status($1, 'inactive')`, [account]),
    ]);
    assert.equal(outcomes.at(-1).status, 'fulfilled', 'the deactivation always succeeds');
    for (const outcome of outcomes.slice(0, -1)) {
      if (outcome.status === 'fulfilled') committed += 1;
      else { assert.match(outcome.reason.message, /CN_NO_PAYMENT_ACCOUNT/); refused += 1; }
    }
    const late = await newCustomer();
    await assert.rejects(customer(setup, late.user, late.sid, placeSql, [account]), /CN_NO_PAYMENT_ACCOUNT/);
  }
  // F3. Deterministic lock orders. (a) The deactivation holds the account row lock: orders started meanwhile
  step('F3');
  //     wait, then are all refused. (b) An order holds its share lock: the deactivation waits for it to commit.
  const claims = (user, sid, aal) => JSON.stringify({ sub: user, role: 'authenticated', session_id: sid, ...(aal ? { aal } : {}),
    app_metadata: { provider: 'google', providers: ['google'] }, amr: aal ? [{ method: 'totp', timestamp: 2 }, { method: 'oauth', timestamp: 1 }] : [{ method: 'oauth', timestamp: 1 }] });
  const openAs = async (client, json) => {
    await client.query('begin');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [json]);
    await client.query('set local role authenticated');
  };
  const lockWaiting = async (count) => {
    for (let tries = 0; tries < 200; tries += 1) {
      const n = Number((await setup.query(`select count(*) from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'`, [DB])).rows[0].count);
      if (n >= count) return n;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`expected ${count} sessions waiting on a lock`);
  };
  await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]);
  await openAs(clients[0], claims(admin, bound, 'aal2'));
  await clients[0].query(`select public.studio_payment_account_set_status($1, 'inactive')`, [account]);
  const blocked = await Promise.all(clients.slice(1).map(() => newCustomer()));
  const queued = Promise.allSettled(blocked.map((person, index) => customer(clients[index + 1], person.user, person.sid, placeSql, [account])));
  const lockWaiters = await lockWaiting(blocked.length);
  await clients[0].query('commit');
  const afterDeactivation = await queued;
  assert.ok(afterDeactivation.every((outcome) => outcome.status === 'rejected' && /CN_NO_PAYMENT_ACCOUNT/.test(outcome.reason.message)),
    'orders that waited on the deactivation are all refused');
  refused += afterDeactivation.length;
  await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]);
  const holder = await newCustomer();
  await openAs(clients[1], claims(holder.user, holder.sid));
  await setup.query(`insert into auth.sessions (id, user_id) values ($1, $2) on conflict do nothing`, [holder.sid, holder.user]);
  const held = (await clients[1].query(placeSql, [account])).rows[0].id;
  const deactivation = operator(clients[0], bound, `select public.studio_payment_account_set_status($1, 'inactive')`, [account]);
  await lockWaiting(1);
  await clients[1].query('commit');
  await deactivation;
  committed += 1;
  assert.equal(Number((await setup.query(`select count(*) from public.order_payments where order_id = $1 and account_id = $2`, [held, account])).rows[0].count), 1,
    'the order that held the lock committed with its snapshot before the deactivation');
  const orphans = Number((await setup.query(`select count(*) from public.orders o where o.product_id = $1
    and not exists (select 1 from public.order_payments p where p.order_id = o.id and p.account_id = $2 and p.amount_krw = 1500)`, [product, account])).rows[0].count);
  assert.equal(orphans, 0, 'every committed order has its payment snapshot');
  assert.equal(Number((await setup.query(`select count(*) from public.orders where product_id = $1`, [product])).rows[0].count), committed + 1);
  // F4. 25 simultaneous confirmations of one order: one confirmation row, one audit row.
  step('F4');
  const confirms = await Promise.all(clients.map((client) => operator(client, bound, 'select public.confirm_payment($1, $2, 1500) as r', [same[0][0].id, 'bank-ref-concurrent'])));
  assert.equal(confirms.filter((rows) => rows[0].r === 'confirmed').length, 1);
  assert.ok(confirms.every((rows) => ['confirmed', 'already_confirmed'].includes(rows[0].r)));
  assert.equal(Number((await setup.query(`select count(*) from public.payment_confirmations where order_id = $1`, [same[0][0].id])).rows[0].count), 1);
  pass(`F checkout: ${CONNECTIONS} duplicate submissions -> 1 order; ${ROUNDS} free races of ${CONNECTIONS - 1} orders vs a deactivation plus two forced lock orders -> ${committed} committed with snapshots, ${refused} refused CN_NO_PAYMENT_ACCOUNT (incl. all ${lockWaiters} that waited on the deactivation), none after; an order holding its lock made the deactivation wait; ${CONNECTIONS} simultaneous confirmations -> 1`);

  // G. Product URLs (migration 7). Simultaneous registrations with distinct request ids get distinct consecutive
  step('G');
  //    numbers from the category's counter; simultaneous retries of one request id create one product and one number.
  const createSql = `select public.studio_create_product($1, 'diary', $2, null, null, 1000, null) as r`;
  const distinct = await Promise.all(clients.map((client, index) => operator(client, bound, createSql, [randomUUID(), `Synthetic diary ${index}`])));
  const slugs = distinct.map((rows) => rows[0].r.slug).sort();
  assert.deepEqual(slugs, Array.from({ length: CONNECTIONS }, (_, i) => `diary-${String(i + 1).padStart(6, '0')}`), 'distinct consecutive numbers, no duplicates');
  const request = randomUUID();
  const retried = await Promise.all(clients.map((client) => operator(client, bound, createSql, [request, 'Synthetic retried diary'])));
  assert.equal(new Set(retried.map((rows) => rows[0].r.slug)).size, 1, 'every retry gets the same product');
  assert.equal(retried.filter((rows) => rows[0].r.replayed === false).length, 1, 'created once, replayed for the rest');
  assert.equal(retried[0][0].r.slug, `diary-${String(CONNECTIONS + 1).padStart(6, '0')}`);
  assert.equal(Number((await setup.query(`select next_number from public.product_categories where code = 'diary'`)).rows[0].next_number), CONNECTIONS + 2, 'one number per product, none spent by retries');
  assert.equal(Number((await setup.query(`select count(*) from public.products where title = 'Synthetic retried diary'`)).rows[0].count), 1);
  assert.equal((await setup.query(`select c.code from public.products p join public.product_categories c on c.id = p.category_id where p.slug = 'test-concurrent'`)).rows[0].code,
    'handwriting', 'a product inserted without a category defaults to handwriting');
  pass(`G product URLs: ${CONNECTIONS} simultaneous registrations -> ${CONNECTIONS} distinct consecutive diary-000001..; ${CONNECTIONS} simultaneous retries of one request -> 1 product, 1 number`);

  // H. Operator notifications (migration 8). Simultaneous “입금했습니다” presses queue one outbox row; simultaneous
  step('H');
  //    server claims send at most once per attempt; simultaneous operator retries re-queue once.
  await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]); // F ends with it inactive
  const reporter = await newCustomer();
  const reportedOrder = (await customer(setup, reporter.user, reporter.sid, placeSql, [account]))[0].id;
  const reports = await Promise.all(clients.map((client) => customer(client, reporter.user, reporter.sid, 'select public.report_transfer($1) as at', [reportedOrder])));
  assert.equal(new Set(reports.map((rows) => rows[0].at.toISOString())).size, 1, 'every press gets the one recorded time');
  const outboxRows = async () => (await setup.query(`select state, attempts from public.notification_outbox where order_id = $1 and kind = 'transfer_reported'`, [reportedOrder])).rows;
  assert.deepEqual(await outboxRows(), [{ state: 'queued', attempts: 0 }]);
  assert.equal(Number((await setup.query(`select count(*) from public.audit_events where order_id = $1 and kind = 'transfer_reported'`, [reportedOrder])).rows[0].count), 1);
  const serviceCall = async (client, sql, params) => {
    await client.query('begin');
    await client.query('set local role service_role');
    try { const rows = (await client.query(sql, params)).rows; await client.query('commit'); return rows; }
    catch (error) { await client.query('rollback'); throw error; }
  };
  const claimSql = 'select * from public.operator_notification_claim($1)';
  const won = (await Promise.all(clients.map((client) => serviceCall(client, claimSql, [reportedOrder])))).filter((rows) => rows.length);
  assert.equal(won.length, 1, 'one claim wins');
  assert.equal(won[0][0].attempt, 1);
  assert.deepEqual(await outboxRows(), [{ state: 'attempted', attempts: 1 }]);
  const claimAll = async () => (await Promise.all(clients.map((client) => serviceCall(client, claimSql, [reportedOrder])))).filter((rows) => rows.length).length;
  assert.equal(await claimAll(), 0, 'no claim while attempt 1 holds its lease');
  const represses = await Promise.all(clients.map((client) => customer(client, reporter.user, reporter.sid, 'select public.report_transfer($1) as at', [reportedOrder])));
  assert.equal(new Set(represses.map((rows) => rows[0].at.toISOString())).size, 1, 'repeat presses after the claim keep the one time');
  assert.deepEqual(await outboxRows(), [{ state: 'attempted', attempts: 1 }], 'repeat presses add no queue entry and no attempt');
  const finishes = await Promise.all(clients.map((client) => serviceCall(client, `select public.operator_notification_finish($1, 1, 'failed', 'timeout') as ok`, [reportedOrder])));
  assert.equal(finishes.filter((rows) => rows[0].ok).length, 1, 'one outcome recorded');
  assert.equal(await claimAll(), 0, 'a failed attempt is not claimed again without an operator retry');
  const requeues = await Promise.all(clients.map((client) => operator(client, bound, 'select public.studio_notification_requeue($1) as r', [reportedOrder])));
  assert.ok(requeues.every((rows) => rows[0].r === 'queued'));
  assert.equal(Number((await setup.query(`select count(*) from public.audit_events where order_id = $1 and kind = 'operator_notification_requeued'`, [reportedOrder])).rows[0].count), 1, 'one requeue audited');
  const reclaims = (await Promise.all(clients.map((client) => serviceCall(client, claimSql, [reportedOrder])))).filter((rows) => rows.length);
  assert.equal(reclaims.length, 1);
  assert.equal(reclaims[0][0].attempt, 2);
  assert.equal((await serviceCall(setup, `select public.operator_notification_finish($1, 1, 'accepted', null) as ok`, [reportedOrder]))[0].ok, false, 'a stale attempt-1 outcome changes nothing');
  assert.deepEqual(await outboxRows(), [{ state: 'attempted', attempts: 2 }]);
  assert.equal(await claimAll(), 0, 'no claim while attempt 2 holds its lease');
  pass(`H operator notifications: ${CONNECTIONS} simultaneous notices -> 1 outbox row, 1 audit row; ${CONNECTIONS} simultaneous claims -> 1 (attempt 1); ${CONNECTIONS} claims during its lease -> 0; ${CONNECTIONS} repeat notices -> still 1 row, attempts 1; ${CONNECTIONS} outcomes -> 1; ${CONNECTIONS} claims after failure -> 0; ${CONNECTIONS} operator retries -> 1 requeue; ${CONNECTIONS} claims -> 1 (attempt 2); stale attempt-1 outcome refused; ${CONNECTIONS} claims during attempt 2 -> 0`);

  // I. Seller details (migration 9). Simultaneous saves from the same loaded revision: exactly one applies (row lock +
  step('I');
  //    revision check), the rest are refused as stale; one audit row with field names only. Synthetic values.
  const sellerKeys = ['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
    'support_phone', 'support_email', 'support_hours', 'confirmation_timing'];
  const sellerValues = (index) => ({ ...Object.fromEntries(sellerKeys.map((key) => [key, null])), business_name: `합성상점 ${index}`, support_email: `help${index}@example.test` });
  const sellerSaves = await Promise.allSettled(clients.map((client, index) =>
    operator(client, bound, 'select public.studio_seller_settings_save($1::jsonb, 0) as r', [JSON.stringify(sellerValues(index))])));
  const sellerWon = sellerSaves.filter((result) => result.status === 'fulfilled');
  assert.equal(sellerWon.length, 1, 'exactly one simultaneous seller save applies');
  assert.ok(sellerSaves.filter((result) => result.status === 'rejected').every((result) => /CN_SELLER_STALE/.test(result.reason.message)), 'the rest are stale');
  const sellerRow = (await setup.query(`select business_name, support_email, revision from private.seller_settings`)).rows;
  assert.equal(sellerRow.length, 1);
  assert.equal(sellerRow[0].revision, 1);
  assert.deepEqual(sellerWon[0].value[0].r, { revision: 1, changed: ['business_name', 'support_email'] });
  const sellerAudit = (await setup.query(`select detail from public.audit_events where kind = 'seller_settings_updated'`)).rows;
  assert.deepEqual(sellerAudit.map((row) => row.detail), [{ fields: ['business_name', 'support_email'], revision: 1 }]);
  assert.ok(!JSON.stringify(sellerAudit).includes('example.test'), 'audit holds no values');
  assert.equal(sellerRow[0].support_email, sellerValues(Number(sellerRow[0].business_name.split(' ')[1])).support_email, 'the winner saved its own values together');
  pass(`I seller details: ${CONNECTIONS} simultaneous saves from one revision -> 1 applied, ${CONNECTIONS - 1} refused CN_SELLER_STALE; 1 audit row with field names only`);

  // J. Notices (migration 10). 25 drafts of one kind activated at the same moment, each by an operator who saw no
  step('J');
  //    active version: exactly one becomes active, the rest are refused as stale and stay drafts. Then 25 simultaneous
  //    replacements of one draft from the same loaded hash: one applies. Synthetic TEST ONLY text.
  const noticeIds = clients.map((_, index) => `syn-download-${String(index).padStart(2, '0')}`);
  const noticeHashes = [];
  for (const [index, id] of noticeIds.entries()) {
    const [{ r }] = await operator(setup, bound, `select public.studio_consent_draft_save($1, 'download', 'TEST ONLY', $2, null) as r`, [id, `TEST ONLY 합성 안내 ${index}`]);
    noticeHashes.push(r.body_sha256);
  }
  // Every operator saw the same active download notice (the one sections F–H use), which the winner retires.
  const seenActive = (await setup.query(`select id from public.consent_documents where kind = 'download' and status = 'active'`)).rows[0]?.id ?? null;
  const activations = await Promise.allSettled(clients.map((client, index) =>
    operator(client, bound, 'select public.studio_consent_activate($1, $2, $3, $4) as r', [noticeIds[index], noticeHashes[index], seenActive, 'TEST ONLY approval'])));
  const activated = activations.filter((result) => result.status === 'fulfilled');
  assert.equal(activated.length, 1, 'exactly one simultaneous activation applies');
  assert.ok(activations.filter((result) => result.status === 'rejected').every((result) => /CN_CONSENT_STALE/.test(result.reason.message)), 'the rest are stale');
  const noticeStates = (await setup.query(`select status, count(*)::int as n from public.consent_documents where id like 'syn-download-%' group by status order by status`)).rows;
  assert.deepEqual(noticeStates, [{ status: 'active', n: 1 }, { status: 'draft', n: CONNECTIONS - 1 }]);
  assert.equal((await setup.query(`select count(*)::int as n from public.audit_events where kind = 'consent_activated'`)).rows[0].n, 1);
  assert.deepEqual((await setup.query(`select count(*)::int as n from public.consent_documents where kind = 'download' and status = 'active'`)).rows[0].n, 1);
  if (seenActive) assert.equal((await setup.query(`select status from public.consent_documents where id = $1`, [seenActive])).rows[0].status, 'retired');
  const spare = noticeIds.find((id) => id !== activated[0].value[0].r.id);
  const spareHash = noticeHashes[noticeIds.indexOf(spare)];
  const replaces = await Promise.allSettled(clients.map((client, index) =>
    operator(client, bound, `select public.studio_consent_draft_save($1, 'download', 'TEST ONLY', $2, $3) as r`, [spare, `TEST ONLY 교체 ${index}`, spareHash])));
  assert.equal(replaces.filter((result) => result.status === 'fulfilled').length, 1, 'exactly one simultaneous replacement applies');
  assert.ok(replaces.filter((result) => result.status === 'rejected').every((result) => /CN_CONSENT_STALE|CN_CONSENT_NOT_DRAFT/.test(result.reason.message)), 'the rest change nothing');
  assert.equal((await setup.query(`select count(*)::int as n from public.consent_documents where id = $1`, [spare])).rows[0].n, 1);
  pass(`J notices: ${CONNECTIONS} simultaneous activations of different drafts -> 1 active, ${CONNECTIONS - 1} refused CN_CONSENT_STALE (still drafts), 1 audit row; ${CONNECTIONS} simultaneous replacements of one draft -> 1 applied`);

  // K. Payment deadline (migration 11). The scheduled job is private.expire_unpaid_orders(), run here exactly as pg_cron
  step('K');
  //    runs it: by the database owner on its own connection, with no request or page visit. Synthetic orders only.
  await operator(setup, bound, `select public.studio_payment_account_set_status($1, 'active')`, [account]);
  const getDoc = (await setup.query(`select id from public.consent_documents where kind = 'download' and status = 'active'`)).rows[0].id;
  const placeFor = async (person) => (await customer(setup, person.user, person.sid, placeSql, [account]))[0].id;
  const due = (ids, sql) => setup.query(`update public.orders set payment_due_at = ${sql} where id = any($1)`, [ids]);
  const runJob = (client) => client.query('select private.expire_unpaid_orders() as n').then((r) => Number(r.rows[0].n));
  const jitter = (ms) => new Promise((resolve) => setTimeout(resolve, Math.floor(Math.random() * ms)));
  const kPeople = await Promise.all(clients.map(() => newCustomer()));
  // K1. 25 overdue orders, 25 simultaneous scheduler runs, then 25 more: each order cancelled once, one audit row each.
  step('K1');
  const overdue = [];
  for (const person of kPeople) overdue.push(await placeFor(person));
  await due(overdue, `now() - interval '1 second'`);
  const firstRuns = await Promise.all(clients.map(runJob));
  const againRuns = await Promise.all(clients.map(runJob));
  assert.equal(firstRuns.reduce((a, b) => a + b, 0), CONNECTIONS, 'every overdue order cancelled exactly once across simultaneous runs');
  assert.equal(againRuns.reduce((a, b) => a + b, 0), 0, 'repeated runs cancel nothing');
  const expiredRows = (await setup.query(`select count(*)::int as n from public.orders where id = any($1) and status = 'cancelled' and cancel_reason = 'payment_expired'`, [overdue])).rows[0].n;
  const expiredAudit = (await setup.query(`select count(*)::int as n from public.audit_events where order_id = any($1) and kind = 'order_expired'`, [overdue])).rows[0].n;
  assert.deepEqual([expiredRows, expiredAudit], [CONNECTIONS, CONNECTIONS]);
  pass(`K1 scheduler: ${CONNECTIONS} overdue orders, ${CONNECTIONS} simultaneous runs -> ${CONNECTIONS} cancelled once (${CONNECTIONS} audit rows); ${CONNECTIONS} repeat runs -> 0`);

  // K2/K3. Confirmation and customer notices racing the deadline and the scheduler, for ROUNDS rounds. Each order's
  //    deadline falls inside the race window; every outcome must be one of the allowed ones, never a mixture.
  step('K2/K3');
  let kPaid = 0; let kExpired = 0; let kHeld = 0; let kRefusedNotice = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const people = await Promise.all(Array.from({ length: 12 }, () => newCustomer()));
    const ids = [];
    for (const person of people) ids.push(await placeFor(person));
    const [confirmIds, noticeIds2] = [ids.slice(0, 6), ids.slice(6)];
    await due(ids, `now() + interval '150 milliseconds'`);
    const work = [
      ...confirmIds.map((id, index) => jitter(300).then(() => operator(clients[index], bound, `select public.confirm_payment($1, 'TEST-race', 1500) as r`, [id]))),
      ...noticeIds2.map((id, index) => jitter(300).then(() => customer(clients[6 + index], people[6 + index].user, people[6 + index].sid, 'select public.report_transfer($1) as at', [id]))),
      ...clients.slice(12).map((client) => jitter(300).then(() => runJob(client))),
    ];
    const settled = await Promise.allSettled(work);
    for (const outcome of settled) if (outcome.status === 'rejected') assert.match(outcome.reason.message, /CN_NOT_AWAITING_PAYMENT/, `only "already cancelled" may fail (round ${round}): ${outcome.reason.stack}`);
    await Promise.all(clients.slice(0, 3).map(runJob)); // the next scheduler runs, after the deadline
    // Instants are compared in SQL: node-pg turns timestamptz into a JavaScript Date (milliseconds), so an event a few
    // microseconds before the deadline would compare as equal in JavaScript. (A JS comparison here is the most likely
    // cause of the unexplained K2/K3 failure of 2026-12-12; see docs/VALIDATION.md.)
    const rows = (await setup.query(`select o.id, o.status, o.cancel_reason, o.paid_at, o.payment_due_at, o.transfer_reported_at, o.cancelled_at,
        o.paid_at < o.payment_due_at as paid_before_due, o.transfer_reported_at < o.payment_due_at as reported_before_due,
        o.cancelled_at >= o.payment_due_at as cancelled_at_or_after_due,
        (select count(*)::int from public.payment_confirmations c where c.order_id = o.id) as confirmations,
        (select count(*)::int from public.notification_outbox n where n.order_id = o.id and n.kind = 'transfer_reported') as notices,
        (select count(*)::int from public.audit_events e where e.order_id = o.id and e.kind = 'order_expired') as expiries
      from public.orders o where o.id = any($1)`, [ids])).rows;
    for (const row of rows) {
      if (row.status === 'paid') {
        assert.ok(confirmIds.includes(row.id) && row.confirmations === 1 && row.expiries === 0 && row.paid_before_due === true, `paid only if confirmed before the deadline: ${inspect(row)}`);
        kPaid += 1;
      } else if (row.status === 'awaiting_payment') {
        assert.ok(noticeIds2.includes(row.id) && row.reported_before_due === true && row.notices === 1 && row.expiries === 0, `held only with a notice before the deadline: ${inspect(row)}`);
        kHeld += 1;
      } else {
        assert.equal(row.status, 'cancelled');
        assert.ok(row.cancel_reason === 'payment_expired' && row.confirmations === 0 && row.notices === 0 && row.transfer_reported_at === null
          && row.expiries === 1 && row.cancelled_at_or_after_due === true, `cancelled once, at or after the deadline, with no confirmation or notice: ${inspect(row)}`);
        if (confirmIds.includes(row.id)) kExpired += 1; else kRefusedNotice += 1;
      }
    }
  }
  pass(`K2/K3 deadline races (${ROUNDS} rounds x 6 confirmations + 6 notices + ${CONNECTIONS - 12} scheduler runs, deadline inside the window): confirmed before deadline ${kPaid}, expired instead ${kExpired}; notices held ${kHeld}, too late (cancelled) ${kRefusedNotice}; no order both paid/held and cancelled, one expiry audit each`);

  // K4. Change-of-mind refund racing the verified completion of an in-flight download, ${ROUNDS} x 12 orders: either the
  step('K4');
  //     refund wins (refund_requested, attempt not verified) or the receipt wins (verified, refund refused). Never both.
  let refundWon = 0; let receiptWon = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const people = await Promise.all(Array.from({ length: 12 }, () => newCustomer()));
    const pairs = [];
    for (const person of people) {
      const id = await placeFor(person);
      await operator(setup, bound, `select public.confirm_payment($1, 'TEST-paid', 1500)`, [id]);
      const [{ a }] = await customer(setup, person.user, person.sid, 'select public.issue_download($1, $2) as a', [id, getDoc]);
      await customer(setup, person.user, person.sid, 'select * from public.begin_download($1)', [a]);
      pairs.push({ person, id, attempt: a });
    }
    const settled = await Promise.allSettled(pairs.flatMap(({ person, id, attempt }, index) => [
      jitter(40).then(() => customer(clients[2 * index], person.user, person.sid, `select public.request_refund($1, 'change') as r`, [id])),
      jitter(40).then(() => customer(clients[2 * index + 1], person.user, person.sid, `select public.finish_download($1, 10, $2, false) as v`, [attempt, 'a'.repeat(64)])),
    ]));
    for (const [index, { id, attempt }] of pairs.entries()) {
      const [refund, finish] = [settled[2 * index], settled[2 * index + 1]];
      const [{ status }] = (await setup.query(`select status from public.orders where id = $1`, [id])).rows;
      const [{ state }] = (await setup.query(`select state from public.download_attempts where id = $1`, [attempt])).rows;
      assert.equal(finish.status, 'fulfilled');
      if (status === 'refund_requested') {
        assert.ok(refund.status === 'fulfilled' && finish.value[0].v === false && state === 'ambiguous', 'refund first: the attempt is not verified');
        refundWon += 1;
      } else {
        assert.ok(status === 'paid' && state === 'receipt_verified' && finish.value[0].v === true && refund.status === 'rejected'
          && /CN_CHANGE_OF_MIND_RESTRICTED/.test(refund.reason.message), 'receipt first: change of mind refused');
        receiptWon += 1;
      }
    }
  }
  pass(`K4 refund vs verified completion (${ROUNDS} rounds x 12 simultaneous pairs): refund first ${refundWon} (attempt left unverified), receipt first ${receiptWon} (change of mind refused); never both`);

  // K5. A deposit found for an expired order, recorded by 25 operators at once while the customer orders again:
  step('K5');
  //     either the order is reopened once (the new order call returns it) or a new order exists and reopening is refused.
  let reopened = 0; let reorderFirst = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const person = await newCustomer();
    const id = await placeFor(person);
    await due([id], `now() - interval '1 second'`);
    await runJob(setup);
    // Odd rounds give the customer's new order a head start, so both outcomes are exercised.
    const head = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const settled = await Promise.allSettled([
      ...clients.slice(1).map((client) => head(round % 2 ? 60 : 0).then(() => operator(client, bound, `select public.studio_late_deposit($1, 1500, 'TEST-late', 'reinstate') as r`, [id]))),
      head(round % 2 ? 0 : 60).then(() => customer(clients[0], person.user, person.sid, placeSql, [account])),
    ]);
    const order = settled.at(-1);
    assert.equal(order.status, 'fulfilled');
    const recorded = Number((await setup.query(`select count(*) from public.payment_reviews where order_id = $1`, [id])).rows[0].count);
    const confirmations = Number((await setup.query(`select count(*) from public.payment_confirmations where order_id = $1`, [id])).rows[0].count);
    const open = Number((await setup.query(`select count(*) from public.orders where user_id = $1 and status <> 'cancelled'`, [person.user])).rows[0].count);
    assert.equal(open, 1, 'one open order per product');
    if (order.value[0].id === id) {
      assert.ok(settled.slice(0, -1).every((result) => result.status === 'fulfilled' && result.value[0].r === 'late_deposit_reinstated'));
      assert.deepEqual([recorded, confirmations], [1, 1]);
      reopened += 1;
    } else {
      assert.ok(settled.slice(0, -1).every((result) => result.status === 'rejected' && /CN_OPEN_ORDER_EXISTS/.test(result.reason.message)));
      assert.deepEqual([recorded, confirmations], [0, 0]);
      reorderFirst += 1;
    }
  }
  pass(`K5 late deposit (${ROUNDS} rounds, ${CONNECTIONS - 1} simultaneous reopen calls + the customer ordering again): reopened once ${reopened}, new order first (reopen refused) ${reorderFirst}; always one open order and at most one confirmation`);

  // L. Diary series prices (migration 12) and registration batches (migration 13). Synthetic diaries only.
  step('L1');
  const PRICES = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 };
  const diary = async (n, months) => (await operator(setup, bound, `select public.studio_create_product($1, 'diary', $2, 'TEST ONLY', null, null, $3::jsonb) as r`,
    [randomUUID(), `TEST ONLY series ${n}`, JSON.stringify({ duration_months: months, dated: false, colour: `test-colour-${n}` })]))[0].r.slug;
  const durations = [6, 12, 24, 36, 48, 60];
  const members = [];
  for (let n = 0; n < 12; n += 1) members.push(await diary(n, durations[n % 6]));
  await operator(setup, bound, `select public.studio_set_series('test-series', $1, '{}')`, [members]);
  const expectedOf = async () => JSON.stringify(Object.fromEntries((await setup.query(`select slug, price_krw from public.products where series = 'test-series'`)).rows.map((r) => [r.slug, r.price_krw])));
  const audits = async (kind) => Number((await setup.query(`select count(*) from public.audit_events where kind = $1`, [kind])).rows[0].count);
  const applySql = `select public.studio_series_prices('test-series', $1::jsonb, $2::jsonb) as n`;
  // L1. 25 identical applies of one reviewed preview: one changes every member, the rest change nothing (a safe retry).
  //     Then two different tables race from the same preview: one wins; every call with the other table is refused as stale.
  let staleRefused = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    await setup.query(`update public.products set price_krw = null where series = 'test-series'`);
    const seen = await expectedOf();
    const [pa, ps] = [await audits('product_price'), await audits('series_prices')];
    const same = await Promise.all(clients.map((client) => operator(client, bound, applySql, [JSON.stringify(PRICES), seen])));
    const changed = same.map((rows) => Number(rows[0].n)).sort((a, b) => b - a);
    assert.deepEqual([changed[0], changed.slice(1).every((n) => n === 0)], [12, true], `round ${round}: exactly one apply changes the 12 members`);
    assert.deepEqual([await audits('product_price') - pa, await audits('series_prices') - ps], [12, 1]);
    await setup.query(`update public.products set price_krw = null where series = 'test-series'`);
    const seen2 = await expectedOf();
    const other = Object.fromEntries(Object.entries(PRICES).map(([k, v]) => [k, v + 1]));
    const tables = clients.map((_, index) => (index % 2 ? other : PRICES));
    const raced = await Promise.allSettled(clients.map((client, index) => operator(client, bound, applySql, [JSON.stringify(tables[index]), seen2])));
    const winners = raced.filter((r) => r.status === 'fulfilled' && Number(r.value[0].n) === 12);
    assert.equal(winners.length, 1, `round ${round}: one table wins`);
    const winning = tables[raced.indexOf(winners[0])];
    const final = (await setup.query(`select duration_months, price_krw from public.products where series = 'test-series'`)).rows;
    assert.ok(final.every((r) => r.price_krw === winning[r.duration_months]), 'every member has the winning table, none mixed');
    for (const [index, result] of raced.entries()) {
      if (tables[index] === winning) assert.ok(result.status === 'fulfilled', 'the same table again is a no-op');
      else { assert.ok(result.status === 'rejected' && /CN_STALE_PREVIEW/.test(result.reason.message), 'the other table is stale'); staleRefused += 1; }
    }
  }
  pass(`L1 series prices (${ROUNDS} rounds): ${CONNECTIONS} identical applies -> one changes 12 members, ${CONNECTIONS - 1} change nothing; two tables racing -> one wins whole, ${staleRefused} stale calls refused, never a mix`);

  // L2. Membership changes racing price application: a product added after a preview is never priced by it, and an
  //     apply that commits after the member set changed is refused as stale.
  step('L2');
  const joiner = await diary(99, 12);
  let appliedBefore = 0; let staleAfter = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    await setup.query(`update public.products set price_krw = null, series = case when slug = $1 then null else series end where series = 'test-series' or slug = $1`, [joiner]);
    const seen = await expectedOf();
    const settled = await Promise.allSettled(clients.map((client, index) => (index % 2
      ? operator(client, bound, applySql, [JSON.stringify(PRICES), seen])
      : operator(client, bound, `select public.studio_set_series('test-series', $1, '{}') as n`, [[joiner]]))));
    const adds = settled.filter((r, index) => index % 2 === 0);
    assert.ok(adds.every((r) => r.status === 'fulfilled'), 'joining is never refused by a price change');
    assert.equal(adds.reduce((sum, r) => sum + Number(r.value[0].n), 0), 1, 'joined exactly once');
    const [{ price_krw: joinerPrice, series }] = (await setup.query(`select price_krw, series from public.products where slug = $1`, [joiner])).rows;
    assert.deepEqual([series, joinerPrice], ['test-series', null], 'the joiner is never priced by a preview that did not include it');
    const applies = settled.filter((r, index) => index % 2 === 1);
    for (const r of applies) {
      if (r.status === 'fulfilled') appliedBefore += 1;
      else { assert.match(r.reason.message, /CN_STALE_PREVIEW/); staleAfter += 1; }
    }
    const priced = (await setup.query(`select count(*) filter (where price_krw is not null) as p from public.products where series = 'test-series' and slug <> $1`, [joiner])).rows[0].p;
    assert.equal(Number(priced), applies.some((r) => r.status === 'fulfilled') ? 12 : 0, 'the original members are priced all or none');
  }
  pass(`L2 membership vs prices (${ROUNDS} rounds, 13 joins + 12 applies of an older preview): joined once each round, the new member never priced; applies before the join ${appliedBefore}, after it refused as stale ${staleAfter}`);

  // L3. Two tabs (here 25) open the same new batch at once: one holds it; the others are refused; one record, one audit row.
  step('L3');
  const batchItems = Array.from({ length: 3 }, (_, i) => ({ position: i + 1, request: randomUUID(), draft: { title: `TEST ONLY ${i}`, category: 'diary' },
    pdf_name: `t${i}.pdf`, pdf_bytes: 10, pdf_sha256: 'a'.repeat(64), cover_name: null, cover_bytes: null, cover_sha256: null }));
  let leaseRounds = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    const id = randomUUID();
    const items = batchItems.map((item) => ({ ...item, request: randomUUID() }));
    const opened = await Promise.allSettled(clients.map((client) => operator(client, bound,
      `select public.studio_import_open($1, 'TEST ONLY batch', $2::jsonb, $3) as n`, [id, JSON.stringify(items), randomUUID()])));
    const ok = opened.filter((r) => r.status === 'fulfilled');
    assert.equal(ok.length, 1, `round ${round}: one tab holds the batch`);
    assert.ok(opened.filter((r) => r.status === 'rejected').every((r) => /CN_BATCH_BUSY/.test(r.reason.message)), 'the others are told it is busy');
    const rows = (await setup.query(`select (select count(*) from public.import_batch_items where batch_id = $1) as items,
      (select count(*) from public.audit_events where kind = 'import_batch_open' and detail->>'batch' = $1::text) as audits`, [id])).rows[0];
    assert.deepEqual([Number(rows.items), Number(rows.audits)], [3, 1]);
    leaseRounds += 1;
  }
  pass(`L3 batch lease (${ROUNDS} rounds x ${CONNECTIONS} simultaneous opens of one new batch): one holder each time (${leaseRounds}), the rest CN_BATCH_BUSY, items recorded once, one audit row`);

  // L4. Publishing the same selection from 25 connections: each product is published once and audited once; the rest report 'already'.
  step('L4');
  await setup.query(`update public.consent_documents set status = 'active' where id in ('test-buy', 'test-get') and not exists
    (select 1 from public.consent_documents d where d.status = 'active' and d.kind = consent_documents.kind and d.id <> consent_documents.id)`);
  const ready = [];
  for (let n = 0; n < 3; n += 1) {
    const slug = `test-publish-${n}`;
    const id = (await setup.query(`insert into public.products (slug, title, price_krw, description, cover_path) values ($1, 'TEST ONLY publish', 1500, 'TEST ONLY', '/covers/test.jpg') returning id`, [slug])).rows[0].id;
    const asset = (await setup.query(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, $2, 10, $3, 'v1') returning id`,
      [id, `test/${slug}.pdf`, 'a'.repeat(64)])).rows[0].id;
    await setup.query(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [asset]);
    await setup.query(`update public.products set current_asset_version_id = $1 where id = $2`, [asset, id]);
    ready.push(slug);
  }
  const statusAudits = await audits('product_status');
  const published = await Promise.all(clients.map((client) => operator(client, bound, `select * from public.studio_publish_products($1)`, [ready])));
  for (const slug of ready) {
    const outcomes = published.map((rows) => rows.find((r) => r.slug === slug).outcome);
    assert.deepEqual([outcomes.filter((o) => o === 'published').length, outcomes.filter((o) => o === 'already').length], [1, CONNECTIONS - 1], `${slug}: published once`);
  }
  assert.equal(await audits('product_status') - statusAudits, ready.length, 'one status audit per product');
  pass(`L4 selective publication (${CONNECTIONS} simultaneous calls for the same ${ready.length} products): each published once and audited once, ${CONNECTIONS - 1} calls report 'already'`);

  // L5. Product-list status changes (DEC-072): the same products named in opposite orders from many connections, half
  // archiving and half setting drafts, never deadlock (rows are locked in id order) and every product ends in exactly one
  // of the two states with one audit row per real change; a price removed while a publish runs blocks that product only.
  step('L5');
  const before5 = await audits('product_status');
  const forward = [...ready];
  const backward = [...ready].reverse();
  const flips = await Promise.all(clients.map((client, i) => operator(client, bound, `select * from public.studio_set_products_status($1, $2)`,
    [i % 2 ? backward : forward, i % 2 ? 'archived' : 'draft'])));
  let changed5 = 0;
  for (const rows of flips) {
    assert.equal(rows.length, ready.length, 'one outcome per product');
    for (const row of rows) assert.ok(['changed', 'already'].includes(row.outcome), `outcome ${row.outcome}`);
    changed5 += rows.filter((r) => r.outcome === 'changed').length;
  }
  const finals = (await setup.query(`select status from public.products where slug = any($1)`, [ready])).rows.map((r) => r.status);
  for (const status of finals) assert.ok(['draft', 'archived'].includes(status), `final ${status}`);
  assert.equal(await audits('product_status') - before5, changed5, 'one audit per real change');
  // The price is removed in a transaction still open when the publish starts: the publish waits for that row lock and
  // then re-checks the committed row (a preview is never trusted).
  await setup.query('begin');
  await setup.query(`update public.products set price_krw = null where slug = $1`, [ready[0]]);
  const publishing = operator(clients[0], bound, `select * from public.studio_set_products_status($1, 'published')`, [ready]);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await setup.query('commit');
  const publishRace = await publishing;
  const raced = publishRace.find((r) => r.slug === ready[0]);
  assert.equal(raced.outcome, 'blocked', 'the product whose price was removed is blocked');
  assert.equal((await setup.query(`select status from public.products where slug = $1`, [ready[0]])).rows[0].status === 'published', false, 'not published');
  for (const slug of ready.slice(1)) assert.equal(publishRace.find((r) => r.slug === slug).outcome, 'changed', `${slug} published`);
  pass(`L5 bulk status (${CONNECTIONS} simultaneous calls, opposite orders, draft vs archived): no deadlock, ${changed5} real changes audited once each, final states ${[...new Set(finals)].join('/')}; a price removal committed while a publish waited → that product blocked, the others published`);

  // M. Language publication (migration 17): simultaneous changes from one revision; the storefront read meanwhile.
  step('M');
  const localeAudits = () => audits('locale_published').then(async (published) => published + await audits('locale_unpublished'));
  const beforeM = await localeAudits();
  const toggles = await Promise.allSettled(clients.map((client, i) =>
    operator(client, bound, 'select public.studio_storefront_locale_set($1, $2, 0) as r', ['en', i % 2 === 0])));
  const toggleWon = toggles.filter((result) => result.status === 'fulfilled').map((result) => result.value[0].r);
  const toggleLost = toggles.filter((result) => result.status === 'rejected');
  // Half the callers ask for the current value (false), which is a no-op that never takes the revision; of the others
  // exactly one publishes; every remaining caller that wanted a change is refused as stale.
  const applied = toggleWon.filter((r) => r.changed);
  assert.equal(applied.length, 1, 'exactly one simultaneous change applies');
  assert.deepEqual(applied[0], { locale: 'en', published: true, revision: 1, changed: true });
  assert.ok(toggleLost.every((result) => /CN_LOCALE_STALE/.test(result.reason.message)), 'the rest are stale');
  assert.ok(toggleWon.filter((r) => !r.changed).every((r) => r.published === false && r.revision === 0), 'no-ops saw the earlier state');
  const localeRow = (await setup.query(`select published, revision from private.storefront_locales where locale = 'en'`)).rows[0];
  assert.deepEqual(localeRow, { published: true, revision: 1 });
  assert.equal(await localeAudits() - beforeM, 1, 'one audit row');
  // While a change is open (row locked, uncommitted), the public read does not wait and sees the committed state.
  const lockHolder = clients[0];
  await lockHolder.query('begin');
  await lockHolder.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: admin, role: 'authenticated', session_id: bound, aal: 'aal2',
    amr: [{ method: 'totp', timestamp: 2 }, { method: 'oauth', timestamp: 1 }], app_metadata: { provider: 'google', providers: ['google'] } })]);
  await lockHolder.query('set local role authenticated');
  await lockHolder.query(`select public.studio_storefront_locale_set('en', false, 1)`);
  const publicReader = clients[1];
  const startedM = Date.now();
  await publicReader.query('begin');
  await publicReader.query('set local role anon');
  const duringM = (await publicReader.query(`select locale, published from public.storefront_locale_publication() order by locale`)).rows;
  await publicReader.query('commit');
  const waitedM = Date.now() - startedM;
  assert.deepEqual(duringM, [{ locale: 'en', published: true }, { locale: 'ja', published: false }, { locale: 'ko', published: true }]);
  assert.ok(waitedM < 1000, `the public read did not wait for the open change (${waitedM} ms)`);
  await lockHolder.query('commit');
  const afterM = (await setup.query(`select locale, published from public.storefront_locale_publication() order by locale`)).rows;
  assert.deepEqual(afterM.find((row) => row.locale === 'en'), { locale: 'en', published: false });
  pass(`M language publication: ${CONNECTIONS} simultaneous changes from revision 0 -> 1 applied, ${toggleLost.length} refused CN_LOCALE_STALE, ${toggleWon.length - 1} no-ops; 1 audit row; the public read never waits for an open change (${waitedM} ms)`);

  step('done');
  console.log(`PostgreSQL ${version}, default isolation ${isolation}, ${CONNECTIONS} connections`);
  console.log(`ALL PASSED (${results.length} checks)`);
} catch (error) {
  // Every failure names its scenario and keeps the assertion's actual/expected values and the stack.
  process.exitCode = 1;
  console.error(`FAIL during ${scenario}: ${error?.message ?? error}`);
  if (error && typeof error === 'object' && 'actual' in error) console.error(`  actual: ${inspect(error.actual, { depth: 6 })}\n  expected: ${inspect(error.expected, { depth: 6 })}`);
  console.error(error?.stack ?? String(error));
  console.error(`Passed before the failure: ${results.length} check(s) (listed above as PASS).`);
} finally {
  // Cleanup problems are reported separately and never replace the original failure.
  const tidy = async (label, work) => { try { await work(); } catch (error) { process.exitCode = 1; console.error(`CLEANUP FAILED (${label}): ${error?.stack ?? error}`); } };
  await tidy('client connections', () => Promise.all(clients.map((client) => client.end())));
  await tidy('setup connection', () => setup.end());
  await tidy(`drop database ${DB}`, () => root.query(`drop database if exists ${DB} with (force)`));
  for (const role of API_ROLES) await tidy(`drop role ${role}`, () => root.query(`drop role if exists ${role}`));
  await tidy('root connection', () => root.end());
  console.log(`EXIT ${process.exitCode ?? 0} after ${scenario}`);
}
