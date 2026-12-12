// Multi-connection check of the studio MFA attempt limit (public.studio_mfa_attempt), the
// authenticator replacement (migration 6), bank-transfer checkout (migration 7), operator notifications (migration 8) and
// seller details (migration 9) on a real PostgreSQL server. PGlite has one connection, so tests/database.test.ts cannot show that
// simultaneous attempts from separate connections serialize; this script does.
//
// Run ONLY against a disposable local cluster (see docs/VALIDATION.md, "Studio throttle on real
// PostgreSQL"). Connection settings come from the standard libpq variables (PGHOST, PGPORT, PGUSER,
// PGPASSWORD); PGHOST must be a Unix-socket directory or a loopback address. The script refuses a
// cluster that already has Supabase's API roles (anon, authenticated, service_role), creates its
// own database and those roles from tests/support/supabase-stub.sql, applies every migration in
// order, and drops the database and roles again at the end. Synthetic ids only; no keys or tokens.
//
//   pnpm test:postgres
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const connect = async (database = DB) => { const client = new pg.Client({ database }); await client.connect(); return client; };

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
await root.query(`create database ${DB}`);
const setup = await connect();
let clients = [];
try {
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
  results.push('privileges: anon and authenticated cannot execute studio_mfa_attempt or studio_mfa_register');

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
    results.push(`A ${label}: ${ROUNDS} rounds x ${CONNECTIONS} simultaneous connections -> exactly 5 allowed (attempts 1-5), all ${CONNECTIONS} counted`);
  }

  // B. The row lock serializes callers: a second attempt waits on the first one's uncommitted update.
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
  results.push('B second attempt waited on the row lock (pg_stat_activity wait_event_type=Lock), then counted as attempt 2');

  // C. A committed attempt survives a failure that follows it on another connection.
  await setup.query(`delete from private.studio_throttle`);
  await attempt(first);
  await second.query('begin');
  await second.query('set local role service_role');
  await assert.rejects(second.query('select public.studio_mfa_register($1, $2, $3)', [admin, session, randomUUID()]), /CN_/);
  await second.query('rollback');
  assert.equal((await counts()).attempts, 1, 'committed attempt survives a failed registration');
  results.push('C committed attempt survived a failed registration on another connection');

  // D. Boundary: an attempt is durable once its own transaction commits. Supabase's Data API commits
  //    each RPC request separately and the app never wraps it; a caller that rolls back undoes it.
  await first.query('begin');
  await first.query('set local role service_role');
  await first.query('select public.studio_mfa_attempt($1, $2)', [admin, session]);
  await first.query('rollback');
  assert.equal((await counts()).attempts, 1, 'rolled-back attempt is not kept (PostgreSQL semantics)');
  results.push('D an attempt inside a caller-rolled-back transaction is not kept (documented boundary)');

  // E. Authenticator replacement (migration 6): simultaneous begins open one replacement; simultaneous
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
  results.push(`E replacement: ${CONNECTIONS} simultaneous begins -> 1 open replacement; ${CONNECTIONS} simultaneous revokes -> 1 revocation; ${CONNECTIONS} simultaneous registrations -> 1 approval, completed, 2 approved factors`);

  // F. Bank-transfer checkout (migration 7). Synthetic product, notices and account only.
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
  const buyer = await newCustomer();
  const same = await Promise.all(clients.map((client) => customer(client, buyer.user, buyer.sid, placeSql, [account])));
  assert.equal(new Set(same.map((rows) => rows[0].id)).size, 1, 'one order id for all duplicate submissions');
  assert.equal(Number((await setup.query(`select count(*) from public.order_payments where user_id = $1`, [buyer.user])).rows[0].count), 1);
  // F2. 24 customers order while the operator deactivates the only account, for ${ROUNDS} rounds. Each order either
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
  const confirms = await Promise.all(clients.map((client) => operator(client, bound, 'select public.confirm_payment($1, $2, 1500) as r', [same[0][0].id, 'bank-ref-concurrent'])));
  assert.equal(confirms.filter((rows) => rows[0].r === 'confirmed').length, 1);
  assert.ok(confirms.every((rows) => ['confirmed', 'already_confirmed'].includes(rows[0].r)));
  assert.equal(Number((await setup.query(`select count(*) from public.payment_confirmations where order_id = $1`, [same[0][0].id])).rows[0].count), 1);
  results.push(`F checkout: ${CONNECTIONS} duplicate submissions -> 1 order; ${ROUNDS} free races of ${CONNECTIONS - 1} orders vs a deactivation plus two forced lock orders -> ${committed} committed with snapshots, ${refused} refused CN_NO_PAYMENT_ACCOUNT (incl. all ${lockWaiters} that waited on the deactivation), none after; an order holding its lock made the deactivation wait; ${CONNECTIONS} simultaneous confirmations -> 1`);

  // G. Product URLs (migration 7). Simultaneous registrations with distinct request ids get distinct consecutive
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
  results.push(`G product URLs: ${CONNECTIONS} simultaneous registrations -> ${CONNECTIONS} distinct consecutive diary-000001..; ${CONNECTIONS} simultaneous retries of one request -> 1 product, 1 number`);

  // H. Operator notifications (migration 8). Simultaneous “입금했습니다” presses queue one outbox row; simultaneous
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
  results.push(`H operator notifications: ${CONNECTIONS} simultaneous notices -> 1 outbox row, 1 audit row; ${CONNECTIONS} simultaneous claims -> 1 (attempt 1); ${CONNECTIONS} claims during its lease -> 0; ${CONNECTIONS} repeat notices -> still 1 row, attempts 1; ${CONNECTIONS} outcomes -> 1; ${CONNECTIONS} claims after failure -> 0; ${CONNECTIONS} operator retries -> 1 requeue; ${CONNECTIONS} claims -> 1 (attempt 2); stale attempt-1 outcome refused; ${CONNECTIONS} claims during attempt 2 -> 0`);

  // I. Seller details (migration 9). Simultaneous saves from the same loaded revision: exactly one applies (row lock +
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
  results.push(`I seller details: ${CONNECTIONS} simultaneous saves from one revision -> 1 applied, ${CONNECTIONS - 1} refused CN_SELLER_STALE; 1 audit row with field names only`);

  console.log(`PostgreSQL ${version}, default isolation ${isolation}, ${CONNECTIONS} connections`);
  for (const line of results) console.log(`PASS ${line}`);
} finally {
  await Promise.all(clients.map((client) => client.end().catch(() => {})));
  await setup.end().catch(() => {});
  await root.query(`drop database if exists ${DB} with (force)`);
  for (const role of API_ROLES) await root.query(`drop role if exists ${role}`);
  await root.end();
}
