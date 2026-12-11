// Multi-connection check of the studio MFA attempt limit (public.studio_mfa_attempt) on a real
// PostgreSQL server. PGlite has one connection, so tests/database.test.ts cannot show that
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

  console.log(`PostgreSQL ${version}, default isolation ${isolation}, ${CONNECTIONS} connections`);
  for (const line of results) console.log(`PASS ${line}`);
} finally {
  await Promise.all(clients.map((client) => client.end().catch(() => {})));
  await setup.end().catch(() => {});
  await root.query(`drop database if exists ${DB} with (force)`);
  for (const role of API_ROLES) await root.query(`drop role if exists ${role}`);
  await root.end();
}
