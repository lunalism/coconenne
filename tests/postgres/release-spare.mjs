// Many connections at once against the twelve-policy release (migration 29) and the spare authenticator (migration 28) on a real
// PostgreSQL server: PGlite has one connection and cannot show locks or deadlocks. Same rules as payments-policies.mjs.
//   node tests/postgres/release-spare.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const repo = join(import.meta.dirname, '..', '..'), host = process.env.PGHOST ?? '';
if (!(host.startsWith('/') || ['127.0.0.1', 'localhost', '::1'].includes(host))) { console.error('Refusing to run: PGHOST must be a disposable local cluster.'); process.exit(2); }
const CONNECTIONS = 24, ROUNDS = 8, DB = `release_spare_${process.pid}`, ROLES = ['anon', 'authenticated', 'service_role'];
const connect = async (database = DB) => { const client = new pg.Client({ database }); await client.connect(); return client; };
const root = await connect('postgres');
if ((await root.query('select 1 from pg_roles where rolname = any($1)', [ROLES])).rows.length) { console.error('Refusing to run: the API roles already exist. Use a fresh cluster.'); await root.end(); process.exit(2); }
let step = 'setup', passed = 0, clients = [], setup;
const pass = (line) => { passed += 1; console.log(`PASS ${line}`); };
const admin = randomUUID(), adminSession = randomUUID(), factor = randomUUID();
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
const one = async (sql, params) => Object.values((await setup.query(sql, params)).rows[0])[0];
/** Runs every call at the same time; only the named refusals are allowed. A deadlock (40P01) always fails. */
const race = async (calls, allowed = /^$/) => {
  const out = await Promise.allSettled(calls.map((call, n) => call(clients[n % clients.length])));
  for (const r of out) if (r.status === 'rejected') { assert.notEqual(r.reason.code, '40P01', `${step}: deadlock`); assert.match(r.reason.message, allowed, step); }
  return out;
};
const done = (out) => out.filter((r) => r.status === 'fulfilled');

try {
  await root.query(`create database ${DB}`);
  setup = await connect();
  await setup.query(readFileSync(join(repo, 'tests/support/supabase-stub.sql'), 'utf8'));
  for (const file of readdirSync(join(repo, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort()) await setup.query(readFileSync(join(repo, 'supabase/migrations', file), 'utf8'));
  await setup.query(`insert into auth.users (id, email) values ($1, 'admin@example.test')`, [admin]);
  await setup.query(`insert into public.admin_grants (user_id, granted_by, enroll_until) values ($1, 'test', now() + interval '10 minutes')`, [admin]);
  await setup.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [factor, admin]);
  await setup.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [adminSession, admin, factor]);
  await service(setup, 'select public.studio_mfa_register($1, $2, $3)', [admin, adminSession, factor]);
  await setup.query(`update public.admin_grants set enroll_until = now() - interval '1 minute'`);
  await setup.query(`insert into private.seller_settings (business_name, representative, business_number, address, support_email, privacy_officer, privacy_email)
    values ('Synthetic', 'Synthetic Person', '000-00-00000', 'TEST ONLY', 'help@example.test', 'Synthetic Person', 'help@example.test')
    on conflict (id) do update set business_name = excluded.business_name, representative = excluded.representative, business_number = excluded.business_number, address = excluded.address,
      support_email = excluded.support_email, privacy_officer = excluded.privacy_officer, privacy_email = excluded.privacy_email`);
  clients = await Promise.all(Array.from({ length: CONNECTIONS }, () => connect()));

  // The release
  const slots = ['terms', 'privacy', 'refund', 'license'].flatMap((slug) => ['ko', 'en', 'ja'].map((locale) => [slug, locale]));
  const text = (title) => JSON.stringify({ title, description: 'About', summary: ['One'], clauses: [{ id: 'purpose', title: 'Purpose', body: ['TEST ONLY text'] }] });
  const lacking = ['support_phone', 'mail_order_number', 'business_name_en', 'representative_en', 'address_en'], day = await one(`select private.seoul_day(now())::text`);
  const start = async (mark) => { for (const [slug, locale] of slots) {
    const made = await operator(setup, 'select public.studio_policy_start($1, $2, null, $3)', [slug, locale, text(`${mark} ${slug} ${locale}`)]);
    await operator(setup, `select public.studio_policy_save($1, 1, $2, 'Round', 'none', null, null)`, [made, text(`${mark} ${slug} ${locale}`)]);
  } };
  const approve = async (client) => { const state = await operator(client, 'select public.studio_policy_release()'); return operator(client, 'select public.studio_policy_release_approve($1)', [JSON.stringify(state.candidates.map(({ document, sha256 }) => ({ document, sha256 })))]); };
  const publish = (client, id) => operator(client, 'select public.studio_policy_release_publish($1, $2, $3, true)', [id, day, lacking]);
  const marks = async (client) => [...new Set((await client.query(`select title from public.policy_index()`)).rows.map(({ title }) => title.split(' ')[0]))];
  const refusals = /CN_POLICY_(RELEASE_STATE|RELEASE_CHANGED|RELEASE_INCOMPLETE|STALE|STATE|DRAFT_EXISTS)/;
  step = 'publishing twice, approving again and reading at the same time';
  let mixed = 0, reads = 0;
  for (let round = 1; round <= ROUNDS; round += 1) {
    await start(`R${round}`);
    const id = await approve(setup);
    let open = true;
    const readers = clients.slice(16).map(async (client) => { while (open) { const seen = await marks(client); reads += 1; if (seen.length > 1) mixed += 1; } });
    const out = await Promise.allSettled([...Array(8)].map((_, n) => publish(clients[n], id)).concat([...Array(4)].map((_, n) => approve(clients[8 + n]))));
    open = false; await Promise.all(readers);
    for (const r of out) if (r.status === 'rejected') { assert.notEqual(r.reason.code, '40P01', 'deadlock'); assert.match(r.reason.message, refusals, step); }
    if ((await marks(setup))[0] !== `R${round}`) await publish(setup, await approve(setup)); // an approval that came first replaced the one being published
    assert.deepEqual(await marks(setup), [`R${round}`]);
    assert.equal(await one(`select count(*)::int from private.policy_documents where version = $1`, [round]), 12);
  }
  assert.equal(mixed, 0, 'a reader saw two sets');
  assert.equal(await one(`select count(*)::int from private.policy_releases where stage = 'published'`), ROUNDS);
  pass(`${ROUNDS} rounds of 8 publications and 4 approvals at once: one publication each, twelve texts, no deadlock`);
  pass(`${reads} readings during publication: never texts of two sets`);

  step = 'a word saved while the twelve are published';
  let changed = 0;
  for (let round = 1; round <= ROUNDS; round += 1) {
    await start(`E${round}`);
    const id = await approve(setup), target = (await setup.query(`select id, revision from private.policy_documents where slug = 'license' and locale = 'ja' and version is null and state in ('draft', 'review')`)).rows[0];
    const later = new Promise((resolve) => setTimeout(resolve, 6)); // the save and the publication are sent first in turn
    const [saved, published] = await Promise.allSettled([(round % 2 ? later : Promise.resolve()).then(() => operator(clients[0], `select public.studio_policy_save($1, $2, $3, 'Round', 'none', null, null)`, [target.id, target.revision, text(`E${round} other words`)])), (round % 2 ? Promise.resolve() : later).then(() => publish(clients[1], id))]);
    for (const r of [saved, published]) if (r.status === 'rejected') { assert.notEqual(r.reason.code, '40P01', 'deadlock'); assert.match(r.reason.message, refusals, step); }
    assert.notEqual(saved.status, published.status, 'exactly one of the two');
    if (saved.status === 'fulfilled') { changed += 1; assert.equal(await one(`select count(*)::int from private.policy_documents where version is null and state in ('draft', 'review')`), 12); await publish(setup, await approve(setup)); }
  }
  pass(`${ROUNDS} saves against publications: either the approved words went out or nothing did (the save came first ${changed} times)`);

  // The spare authenticator
  step = 'windows for a spare';
  const spareSession = adminSession;
  await setup.query(`insert into auth.mfa_amr_claims (session_id, authentication_method, created_at, updated_at, id) values ($1, 'totp', now(), now(), gen_random_uuid())`, [spareSession]);
  for (let round = 1; round <= ROUNDS; round += 1) {
    const out = await race([...Array(CONNECTIONS)].map(() => (client) => service(client, 'select public.studio_spare_begin($1, $2, $3)', [admin, spareSession, factor])), /CN_SPARE_OPEN/);
    assert.equal(done(out).length, 1);
    const id = done(out)[0].value;
    await race([...Array(6)].map(() => (client) => operator(client, 'select public.studio_spare_cancel($1)', [id])));
    assert.equal(await one(`select count(*)::int from private.studio_spares where stage = 'open'`), 0);
  }
  pass(`${ROUNDS} rounds of ${CONNECTIONS} requests at once: one window each, closed once`);
  step = 'two new authenticators in one window';
  await service(setup, 'select public.studio_spare_begin($1, $2, $3)', [admin, spareSession, factor]);
  const fresh = [randomUUID(), randomUUID()];
  for (const id of fresh) await setup.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [id, admin]);
  const attempt = async (client, id) => { await client.query('begin'); try { await client.query('update auth.sessions set factor_id = $1 where id = $2', [id, spareSession]); await client.query('select public.studio_mfa_register($1, $2, $3)', [admin, spareSession, id]); await client.query('commit'); } catch (error) { await client.query('rollback'); throw error; } };
  const both = await race(fresh.map((id) => (client) => attempt(client, id)), /CN_ENROLL_CLOSED/);
  assert.equal(done(both).length, 1);
  assert.equal(await one(`select count(*)::int from private.studio_factors where user_id = $1 and revoked_at is null`, [admin]), 2);
  assert.equal(await one(`select count(*)::int from private.studio_factors where factor_id = $1 and revoked_at is null`, [factor]), 1);
  pass('two authenticators in one window: one is added, the first one stays');
  console.log(`ALL PASSED (${passed} checks), PostgreSQL ${await one('show server_version')}`);
} catch (error) { process.exitCode = 1; console.error(`FAIL during ${step}:`, error); } finally {
  await Promise.allSettled(clients.map((client) => client.end())); await setup?.end();
  await root.query(`drop database if exists ${DB} with (force)`);
  for (const role of ROLES) await root.query(`drop role if exists ${role}`);
  await root.end();
}
