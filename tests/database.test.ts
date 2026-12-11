// Runs the Supabase migrations in PGlite (in-process Postgres) against a
// minimal Supabase stub. Covers RLS, the Google-only rule, administrator
// grants, logged-out (revoked session) tokens, versioned consent and the
// receipt/refund invariants without live credentials.
// All users, products, prices and consent texts below are synthetic fixtures.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { freeWorkbook, issues } from '../lib/catalog.ts';

const root = join(import.meta.dirname, '..');
const stub = readFileSync(join(root, 'tests/support/supabase-stub.sql'), 'utf8');
const migrationFiles = readdirSync(join(root, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
const migrations = migrationFiles
  .map((name) => readFileSync(join(root, 'supabase/migrations', name), 'utf8'));

const reader = randomUUID();
const other = randomUUID();
const admin = randomUUID();
const emailOnly = randomUUID();
const digest = 'a'.repeat(64);
const BUY = 'test-purchase-v1';
const GET = 'test-download-v1';

type Claims = Record<string, unknown>;
const google = (sub: string, session = randomUUID()): Claims => ({
  sub, role: 'authenticated', session_id: session,
  app_metadata: { provider: 'google', providers: ['google'] },
  amr: [{ method: 'oauth', timestamp: 1 }],
});

async function fixture(beforeMigrations = '') {
  const db = new PGlite();
  await db.exec(stub);
  if (beforeMigrations) await db.exec(beforeMigrations);
  for (const sql of migrations) await db.exec(sql);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values
    ($1, 'reader@example.test', '{"full_name":"Synthetic Reader"}'),
    ($2, 'other@example.test', '{}'), ($3, 'admin@example.test', '{}'), ($4, 'email@example.test', '{}')`,
  [reader, other, admin, emailOnly]);
  await db.query(`insert into public.admin_grants (user_id, granted_by) values ($1, 'test-fixture')`, [admin]);
  const product = (await db.query<{ id: string }>(
    `insert into public.products (slug, title, price_krw) values ('test-workbook', 'Synthetic test workbook', 1234) returning id`,
  )).rows[0].id;
  const asset = (await db.query<{ id: string }>(
    `insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
     values ($1, 'test/synthetic.pdf', 10, $2, 'v1') returning id`, [product, digest],
  )).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  await db.query(`insert into public.products (slug, title) values ('test-draft', 'Synthetic draft without price')`);
  await db.query(`insert into public.consent_documents (id, kind, title, body) values
    ($1, 'purchase', 'Synthetic purchase notice', 'TEST ONLY purchase text'),
    ($2, 'download', 'Synthetic download notice', 'TEST ONLY download text'),
    ('test-purchase-draft', 'purchase', 'Synthetic draft', 'TEST ONLY draft text')`, [BUY, GET]);
  await db.query(`update public.consent_documents set status = 'active', approval_note = 'test fixture, not legal approval'
    where id in ($1, $2)`, [BUY, GET]);

  const revoked = new Set<string>();
  async function as<T = Record<string, unknown>>(who: Claims | null, sql: string, params: unknown[] = []) {
    return db.transaction(async (tx) => {
      // Every signed-in caller has a live auth.sessions row unless revoked (signed out).
      if (who?.session_id && !revoked.has(String(who.session_id))) {
        await tx.query(`insert into auth.sessions (id, user_id) values ($1, $2) on conflict do nothing`, [who.session_id, who.sub]);
      }
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [who ? JSON.stringify(who) : '']);
      await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }
  const one = async <T>(who: Claims | null, sql: string, params: unknown[] = []) =>
    Object.values((await as<Record<string, T>>(who, sql, params))[0])[0];
  const signOut = async (who: Claims) => {
    revoked.add(String(who.session_id));
    await db.query(`delete from auth.sessions where id = $1`, [who.session_id]);
  };
  // Secret-key (service_role) calls, as the app's server makes them.
  const service = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    return (await tx.query<T>(sql, params)).rows;
  });
  // What Supabase Auth does on a successful TOTP verification: the factor is verified and the
  // session becomes aal2 with factor_id set; the next access token carries aal2 and a totp amr entry.
  const verifiedSession = async (user: string, factor: string, session = randomUUID()) => {
    await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified') on conflict (id) do nothing`, [factor, user]);
    await db.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [session, user, factor]);
    return { ...google(user, session), aal: 'aal2', amr: [{ method: 'totp', timestamp: 2 }, { method: 'oauth', timestamp: 1 }] } as Claims;
  };
  // An operator session reached the intended way: verified through the app, registered with the secret key.
  const adminFactor = randomUUID();
  const operator = async () => {
    const claims = await verifiedSession(admin, adminFactor);
    if (!(await db.query(`select 1 from private.studio_factors where factor_id = $1`, [adminFactor])).rows.length) {
      await db.query(`update public.admin_grants set enroll_until = now() + interval '1 hour' where user_id = $1`, [admin]);
    }
    await service(`select public.studio_mfa_register($1, $2, $3)`, [admin, claims.session_id, adminFactor]);
    return claims;
  };
  const order = (who: Claims) => one<string>(who, `select public.place_order('test-workbook', $1)`, [BUY]);
  const issue = (who: Claims, id: string) => one<string>(who, `select public.issue_download($1, $2)`, [id, GET]);
  return { db, as, one, signOut, order, issue, asset, service, verifiedSession, operator, adminFactor };
}

const fails = (promise: Promise<unknown>, text: string) =>
  assert.rejects(promise, (error: Error) => error.message.includes(text), `expected ${text}`);

test('RLS: API roles read only what they own and cannot write tables directly', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  assert.equal((await db.query(`select display_name from public.profiles where id = $1`, [reader])).rows.length, 1);
  assert.deepEqual((await as(null, `select slug from public.products`)).map((row) => row.slug), ['test-workbook']);
  assert.deepEqual((await as(null, `select id from public.consent_documents order by id`)).map((row) => row.id), [GET, BUY]);
  await fails(as(null, `select * from public.orders`), 'permission denied');
  await fails(as(null, `select public.place_order('test-workbook', 'x')`), 'permission denied');
  await fails(as(google(reader), `select * from public.admin_grants`), 'permission denied');
  await fails(as(google(reader), `insert into public.admin_grants (user_id, granted_by) values ($1, 'self')`, [reader]), 'permission denied');
  await fails(as(google(reader), `insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw)
    select $1, id, current_asset_version_id, title, 0 from public.products limit 1`, [reader]), 'permission denied');
  await fails(as(google(reader), `insert into public.consent_records (user_id, order_id, document_id, kind, body_sha256, session_id)
    values ($1, gen_random_uuid(), $2, 'purchase', 'x', gen_random_uuid())`, [reader, BUY]), 'permission denied');
  await fails(as(google(admin), `insert into public.asset_verifications (asset_version_id, ok) select id, true from public.asset_versions`), 'permission denied');
  await fails(as(google(reader), `update public.products set price_krw = 0`), 'permission denied');
  assert.equal((await as(google(reader), `select * from public.asset_versions`)).length, 0);
  assert.equal(await one(google(reader), `select public.is_admin()`), false);
  assert.equal(await one(staff, `select public.is_admin()`), true);
  assert.equal((await as(staff, `select * from public.asset_versions`)).length, 1);
  assert.equal((await as(staff, `select * from public.consent_documents`)).length, 3);
  await db.close();
});

test('T02/T03/T12: Google-only orders, server price, ownership and admin grants', async () => {
  const { db, as, one, order, operator } = await fixture();
  const staff = await operator();
  const emailClaims = { ...google(emailOnly), app_metadata: { provider: 'email', providers: ['email'] }, amr: [{ method: 'otp' }] };
  await fails(as(emailClaims, `select public.place_order('test-workbook', $1)`, [BUY]), 'CN_GOOGLE_REQUIRED');
  await fails(as({ ...google(emailOnly), amr: [{ method: 'otp' }] }, `select public.place_order('test-workbook', $1)`, [BUY]), 'CN_GOOGLE_REQUIRED');
  await fails(as(google(reader), `select public.place_order('test-draft', $1)`, [BUY]), 'CN_PRODUCT_UNAVAILABLE');

  const id = await order(google(reader));
  assert.equal(await order(google(reader)), id);
  const [row] = await as(google(reader), `select price_krw, status, order_number from public.orders where id = $1`, [id]);
  assert.equal(row.price_krw, 1234);
  assert.equal(row.status, 'awaiting_payment');
  assert.match(String(row.order_number), /^CN-\d{6}-[0-9A-F]{8}$/);

  assert.equal((await as(google(other), `select id from public.orders where id = $1`, [id])).length, 0);
  await fails(as(google(other), `select public.request_refund($1, 'change')`, [id]), 'CN_ORDER_NOT_FOUND');
  await fails(as(google(reader), `select public.confirm_payment($1, 'evidence')`, [id]), 'CN_ADMIN_REQUIRED');
  // A granted operator without a verified second factor is not an operator for the database.
  await fails(as(google(admin), `select public.confirm_payment($1, 'evidence')`, [id]), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.confirm_payment($1, '  ')`, [id]), 'CN_EVIDENCE_REQUIRED');
  await fails(as(google(reader), `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.set_product_status('test-draft', 'published')`), 'CN_PRODUCT_INCOMPLETE');

  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-1')`, [id]);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-1')`, [id]);
  const counts = (await db.query(`select
      (select count(*) from public.payment_confirmations where order_id = $1)::int as confirmations,
      (select count(*) from public.notification_outbox where order_id = $1)::int as outbox,
      (select count(*) from public.audit_events where order_id = $1 and kind = 'payment_confirmed')::int as audits`, [id])).rows[0];
  assert.deepEqual(counts, { confirmations: 1, outbox: 1, audits: 1 });
  assert.equal((await as(staff, `select id from public.orders`)).length, 1);

  await db.query(`update public.admin_grants set revoked_at = now() where user_id = $1`, [admin]);
  assert.equal(await one(staff, `select public.is_admin()`), false);
  await fails(as(staff, `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await db.close();
});

test('Logged-out tokens: a signed but revoked session can no longer read or change anything', async () => {
  const { db, as, one, signOut, order, issue, operator } = await fixture();
  const me = google(reader);
  const id = await order(me);
  const staff = await operator();
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-r')`, [id]);
  const attempt = await issue(me, id);
  await signOut(me);
  await signOut(staff);
  // Same JWT claims (still signed, not expired): the database now refuses them.
  assert.equal((await as(me, `select id from public.orders`)).length, 0);
  assert.equal((await as(me, `select id from public.download_attempts`)).length, 0);
  assert.equal((await as(me, `select id from public.consent_records`)).length, 0);
  assert.equal((await as(me, `select id from public.profiles`)).length, 0);
  for (const sql of [`select public.place_order('test-workbook', '${BUY}')`, `select public.request_refund('${id}', 'change')`,
    `select public.issue_download('${id}', '${GET}')`, `select * from public.begin_download('${attempt}')`,
    `select public.finish_download('${attempt}', 10, '${digest}', false)`]) {
    await fails(as(me, sql), 'CN_SESSION_REVOKED');
  }
  assert.equal(await one(staff, `select public.is_admin()`), false);
  assert.equal((await as(staff, `select id from public.orders`)).length, 0);
  await fails(as(staff, `select public.confirm_payment('${id}', 'x')`), 'CN_SESSION_REVOKED');
  // Time-boxed sessions (not_after in the past) are refused as well.
  const boxed = google(other);
  await db.query(`insert into auth.sessions (id, user_id, not_after) values ($1, $2, now() - interval '1 second')`, [boxed.session_id, other]);
  await fails(as(boxed, `select public.place_order('test-workbook', '${BUY}')`), 'CN_SESSION_REVOKED');
  // A fresh sign-in (new session) works again and still sees the order.
  assert.equal((await as(google(reader), `select id from public.orders`)).length, 1);
  await db.close();
});

test('Consent: only an owner-activated version is accepted and each acceptance is recorded with its text hash', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const me = google(reader);
  await fails(as(me, `select public.place_order('test-workbook', null)`), 'CN_CONSENT_REQUIRED');
  await fails(as(me, `select public.place_order('test-workbook', 'test-purchase-draft')`), 'CN_CONSENT_INVALID');
  await fails(as(me, `select public.place_order('test-workbook', $1)`, [GET]), 'CN_CONSENT_INVALID');
  const id = await order(me);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-c')`, [id]);
  await fails(as(me, `select public.issue_download($1, $2)`, [id, BUY]), 'CN_CONSENT_INVALID');
  const attempt = await issue(me, id);
  const records = await as(me, `select kind, document_id, body_sha256 from public.consent_records where order_id = $1 order by recorded_at, kind desc`, [id]);
  const hashes = Object.fromEntries((await db.query<{ id: string; body_sha256: string }>(`select id, body_sha256 from public.consent_documents`)).rows.map((row) => [row.id, row.body_sha256]));
  assert.deepEqual(records, [
    { kind: 'purchase', document_id: BUY, body_sha256: hashes[BUY] },
    { kind: 'download', document_id: GET, body_sha256: hashes[GET] },
  ]);
  assert.match(hashes[BUY], /^[0-9a-f]{64}$/);
  assert.ok(await one(me, `select consent_id from public.download_attempts where id = $1`, [attempt]));

  // Accepted texts cannot change; versions move draft -> active -> retired only, one active per kind.
  await fails(db.query(`update public.consent_documents set body = 'edited' where id = $1`, [BUY]), 'CN_IMMUTABLE');
  await fails(db.query(`delete from public.consent_documents where id = $1`, [BUY]), 'CN_IMMUTABLE');
  await fails(db.query(`update public.consent_documents set status = 'active' where id = 'test-purchase-draft'`), 'consent_documents');
  await fails(db.query(`update public.consent_documents set status = 'active', approval_note = 'x' where id = 'test-purchase-draft'`), 'consent_documents_one_active');
  await db.query(`update public.consent_documents set status = 'retired' where id = $1`, [BUY]);
  await fails(db.query(`update public.consent_documents set status = 'active' where id = $1`, [BUY]), 'CN_INVALID_STATUS');
  await fails(as(google(other), `select public.place_order('test-workbook', $1)`, [BUY]), 'CN_CONSENT_INVALID');
  await fails(db.query(`update public.consent_records set kind = 'download'`), 'CN_IMMUTABLE');
  await db.close();
});

test('T06–T08/D05: session-bound attempts; size-based lease; only verified full receipt counts, once', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const session = randomUUID();
  const me = google(reader, session);
  const id = await order(me);
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-2')`, [id]);

  const first = await issue(me, id);
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_ATTEMPT_ACTIVE');
  await fails(as(google(other), `select * from public.begin_download($1)`, [first]), 'CN_ATTEMPT_NOT_FOUND');
  await fails(as(google(reader), `select * from public.begin_download($1)`, [first]), 'CN_ATTEMPT_OTHER_SESSION');
  const [object] = await as<{ object_path: string; byte_length: number; sha256: string; expires_at: Date }>(me, `select * from public.begin_download($1)`, [first]);
  assert.equal(object.object_path, 'test/synthetic.pdf');
  assert.equal(object.byte_length, 10);
  assert.equal(object.sha256, digest);
  const lease = (object.expires_at.getTime() - Date.now()) / 1000;
  assert.ok(lease > 110 && lease <= 121, `lease ${lease}`);
  await fails(as(me, `select * from public.begin_download($1)`, [first]), 'CN_ATTEMPT_UNUSABLE');
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [first, 'b'.repeat(64)]), false);

  const second = await issue(me, id);
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [second, digest]), false);
  const third = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [third]);
  await fails(as(google(reader), `select public.finish_download($1, 10, $2, false)`, [third, digest]), 'CN_ATTEMPT_OTHER_SESSION');
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [third, digest]), true);
  const receivedAt = (await db.query<{ first_receipt_at: Date }>(`select first_receipt_at from public.orders where id = $1`, [id])).rows[0].first_receipt_at;
  assert.ok(receivedAt);
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [third, digest]), true);

  const states = (await as(me, `select state from public.download_attempts where order_id = $1`, [id])).map((row) => row.state);
  assert.deepEqual(states.sort(), ['ambiguous', 'ambiguous', 'receipt_verified']);

  const fourth = await issue(me, id);
  await db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where id = $1`, [fourth]);
  await fails(as(me, `select * from public.begin_download($1)`, [fourth]), 'CN_ATTEMPT_UNUSABLE');
  assert.deepEqual((await db.query(`select first_receipt_at from public.orders where id = $1`, [id])).rows[0], { first_receipt_at: receivedAt });
  await db.close();
});

test('Transfer lease covers the largest candidate PDF (57,033,615 bytes) at 128 KiB/s', async () => {
  const { db, as, issue, operator } = await fixture();
  const me = google(reader);
  const product = (await db.query<{ id: string }>(`insert into public.products (slug, title, price_krw) values ('test-large', 'Synthetic large', 1) returning id`)).rows[0].id;
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    values ($1, 'test/large.pdf', 57033615, $2, 'v1') returning id`, [product, digest])).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  const id = (await as<{ place_order: string }>(me, `select public.place_order('test-large', $1)`, [BUY]))[0].place_order;
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-l')`, [id]);
  const attempt = await issue(me, id);
  const [row] = await as<{ expires_at: Date }>(me, `select expires_at from public.begin_download($1)`, [attempt]);
  const seconds = (row.expires_at.getTime() - Date.now()) / 1000;
  assert.ok(seconds > 120 + 57033615 / 131072 - 5 && seconds <= 120 + Math.ceil(57033615 / 131072) + 1, `lease ${seconds}`);
  await db.close();
});

test('T09/T10/T21: refund locks out transfers; ambiguity keeps refund rights; remedy survives receipt', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const me = google(reader);
  const id = await order(me);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-3')`, [id]);
  const racing = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [racing]);
  assert.equal(await one(me, `select public.finish_download($1, null, null, true)`, [racing]), false);
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy')`, [id]), 'refund_requested');

  const theirs = google(other);
  const second = await order(theirs);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-4')`, [second]);
  const inflight = await issue(theirs, second);
  await as(theirs, `select * from public.begin_download($1)`, [inflight]);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [second]), 'refund_requested');
  assert.equal(await one(theirs, `select public.finish_download($1, 10, $2, false)`, [inflight, digest]), false);
  assert.equal(await one(theirs, `select state from public.download_attempts where id = $1`, [inflight]), 'ambiguous');

  const buyer = await operator();
  const fresh = await order(buyer);
  await as(buyer, `select public.confirm_payment($1, 'bank-ref-test-5')`, [fresh]);
  const ok = await issue(buyer, fresh);
  await as(buyer, `select * from public.begin_download($1)`, [ok]);
  assert.equal(await one(buyer, `select public.finish_download($1, 10, $2, false)`, [ok, digest]), true);
  await fails(as(buyer, `select public.request_refund($1, 'change')`, [fresh]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(buyer, `select public.request_refund($1, 'remedy')`, [fresh]), 'refund_requested');
  await db.close();
});

test('Publishing requires a passing server-side file verification of the current asset', async () => {
  const { db, as, asset, operator } = await fixture();
  const staff = await operator();
  await as(staff, `select public.set_product_status('test-workbook', 'draft')`);
  await fails(as(staff, `select public.set_product_status('test-workbook', 'published')`), 'CN_ASSET_UNVERIFIED');
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes) values ($1, false, 9)`, [asset]);
  await fails(as(staff, `select public.set_product_status('test-workbook', 'published')`), 'CN_ASSET_UNVERIFIED');
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  await as(staff, `select public.set_product_status('test-workbook', 'published')`);
  await fails(db.query(`update public.asset_verifications set ok = false`), 'CN_IMMUTABLE');
  await db.close();
});

test('Project settings: works with automatic grants disabled and automatic RLS enabled', async () => {
  const { db, asset } = await fixture();
  // Every public table has RLS, whether enabled by the migration or the auto-RLS trigger.
  const tables = (await db.query<{ relname: string; relrowsecurity: boolean }>(`select c.relname, c.relrowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows;
  assert.ok(tables.length >= 12);
  assert.deepEqual(tables.filter((row) => !row.relrowsecurity), []);
  // The secret key (service_role) can record a verification without automatic grants.
  await db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    await tx.query(`insert into public.asset_verifications (asset_version_id, ok) values ($1, false)`, [asset]);
  });
  // No table privilege leaks to API roles beyond what the migrations grant.
  const grants = (await db.query<{ grantee: string; table_name: string; privilege_type: string }>(`select grantee, table_name, privilege_type
    from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
    order by 1, 2, 3`)).rows.map((row) => `${row.grantee}:${row.table_name}:${row.privilege_type}`);
  assert.deepEqual(grants.filter((entry) => !entry.endsWith(':SELECT')), ['service_role:asset_verifications:INSERT']);
  assert.deepEqual(grants.filter((entry) => entry.startsWith('anon:')), ['anon:consent_documents:SELECT', 'anon:products:SELECT']);
  await db.close();
});

test('supabase/checks/studio_mfa_state.sql tells "not applied" from "applied" for migration 3', async () => {
  const state = readFileSync(join(root, 'supabase/checks/studio_mfa_state.sql'), 'utf8');
  const read = async (db: PGlite) => {
    const [row] = (await db.query<Record<string, unknown>>(state)).rows;
    return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'boolean' ? value : Number(value)]));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261213000000') await before.exec(sql);
  assert.deepEqual(await read(before), { enroll_column: false, studio_tables: 0, studio_functions: 0, studio_triggers: 0, is_admin_plpgsql: false, label_column: false, admin_grants_rows: 0 });
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261213000000')) await before.exec(sql);
  assert.deepEqual(await read(before), { enroll_column: true, studio_tables: 3, studio_functions: 3, studio_triggers: 3, is_admin_plpgsql: true, label_column: false, admin_grants_rows: 0 });
  await before.close();
  const { db } = await fixture();
  assert.deepEqual(await read(db), { enroll_column: true, studio_tables: 3, studio_functions: 3, studio_triggers: 3, is_admin_plpgsql: true, label_column: true, admin_grants_rows: 1 });
  await db.close();
});

test('supabase/verify.sql returns the documented expected values', async () => {
  const { db } = await fixture();
  const [row] = (await db.query<Record<string, unknown>>(readFileSync(join(root, 'supabase/verify.sql'), 'utf8'))).rows;
  assert.deepEqual({ ...row, tables: Number(row.tables), tables_without_rls: Number(row.tables_without_rls), functions: Number(row.functions), studio_tables: Number(row.studio_tables), api_privileges_on_studio_tables: Number(row.api_privileges_on_studio_tables) }, {
    tables: 12, tables_without_rls: 0, bucket_public: false, functions: 19, anon_reads_orders: false,
    authenticated_writes_orders: false, service_role_inserts_verifications: true, definer_reads_auth_sessions: true,
    studio_tables: 4, definer_reads_mfa_factors: true, authenticated_registers_mfa: false, service_role_registers_mfa: true,
    anon_reads_studio_state: false, authenticated_records_attempts: false, anon_records_attempts: false,
    service_role_records_attempts: true, api_privileges_on_studio_tables: 0, authenticated_renames_factors: true,
    anon_renames_factors: false, authenticated_reads_metrics: true, anon_reads_metrics: false, metrics_security_invoker: true,
    authenticated_begins_replacement: false, service_role_begins_replacement: true, authenticated_revokes_replaced: true,
    anon_revokes_replaced: false,
  });
  await db.close();
});

test('Ledger rows are immutable and the paid bucket is private', async () => {
  const { db } = await fixture();
  await fails(db.query(`update public.asset_versions set byte_length = 11`), 'CN_IMMUTABLE');
  await db.query(`insert into public.audit_events (kind) values ('probe')`);
  await fails(db.query(`update public.audit_events set kind = 'changed'`), 'CN_IMMUTABLE');
  await fails(db.query(`delete from public.audit_events`), 'CN_IMMUTABLE');
  assert.deepEqual((await db.query(`select public from storage.buckets where id = 'paid-workbooks'`)).rows, [{ public: false }]);
  await db.close();
});

test('Draft SQL: 12 monthly issues register as unpriced drafts that cannot be seen, ordered or published', async () => {
  const { db, as, operator } = await fixture();
  const draft = readFileSync(join(root, 'supabase/drafts/monthly_products_draft.sql'), 'utf8');
  await db.exec(draft);
  await db.exec(draft); // idempotent
  const rows = (await db.query<{ slug: string; title: string; status: string; price_krw: number | null }>(
    `select slug, title, status, price_krw from public.products where slug like 'bimoji-monthly-%' order by slug`)).rows;
  // Same slugs and titles as the storefront catalog.
  assert.deepEqual(rows.map(({ slug, title }) => ({ slug, title })), issues.map(({ slug, title }) => ({ slug, title })));
  assert.ok(rows.every((row) => row.status === 'draft' && row.price_krw === null));
  // Customers and anonymous visitors cannot see drafts, so the storefront shows “판매 준비 중”.
  assert.deepEqual((await as(null, `select slug from public.products where slug like 'bimoji-%'`)), []);
  assert.deepEqual((await as(google(reader), `select slug from public.products where slug like 'bimoji-%'`)), []);
  await fails(as(google(reader), `select public.place_order('bimoji-monthly-01', $1)`, [BUY]), 'CN_PRODUCT_UNAVAILABLE');
  await fails(as(await operator(), `select public.set_product_status('bimoji-monthly-01', 'published')`), 'CN_PRODUCT_INCOMPLETE');
  // The free workbook is never a product.
  assert.equal((await db.query(`select 1 from public.products where title = $1`, [freeWorkbook.title])).rows.length, 0);
  await db.close();
});

test('Draft SQL: retitle renames old Japanese draft titles only, keeping slug, status and price', async () => {
  const { db } = await fixture();
  const old = readFileSync(join(root, 'supabase/drafts/monthly_products_draft.sql'), 'utf8')
    .replaceAll('365일 일본어 바른 글씨 습관 — ', '365日の美文字習慣 — ');
  await db.exec(old); // the state applied live on 2026-12-11
  await db.query(`update public.products set title = 'owner edited' where slug = 'bimoji-monthly-12'`);
  const retitle = readFileSync(join(root, 'supabase/drafts/monthly_products_retitle.sql'), 'utf8');
  await db.exec(retitle);
  await db.exec(retitle); // idempotent
  const rows = (await db.query<{ slug: string; title: string; status: string; price_krw: number | null }>(
    `select slug, title, status, price_krw from public.products where slug like 'bimoji-monthly-%' order by slug`)).rows;
  assert.deepEqual(rows.slice(0, 11).map(({ slug, title }) => ({ slug, title })), issues.slice(0, 11).map(({ slug, title }) => ({ slug, title })));
  assert.equal(rows[11].title, 'owner edited', 'a title changed by the owner is left alone');
  assert.ok(rows.every((row) => row.status === 'draft' && row.price_krw === null));
  await db.close();
});

test('Draft SQL: free-workbook bucket is public, PDF-only and sized for the distribution copy', async () => {
  const { db } = await fixture();
  const draft = readFileSync(join(root, 'supabase/drafts/free_workbook_bucket.sql'), 'utf8');
  await db.exec(draft);
  await db.exec(draft);
  const bucket = (await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
    `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'free-workbooks'`)).rows[0];
  assert.equal(bucket.public, true);
  assert.deepEqual(bucket.allowed_mime_types, ['application/pdf']);
  assert.ok(Number(bucket.file_size_limit) >= freeWorkbook.file.bytes && Number(bucket.file_size_limit) < 50 * 1024 * 1024);
  // Paid files stay private.
  assert.equal((await db.query<{ public: boolean }>(`select public from storage.buckets where id = 'paid-workbooks'`)).rows[0].public, false);
  await db.close();
});

// ---------------------------------------------------------------------------
// Studio MFA (aal2), enrolment window, throttle and audit (migration 20261213000000)
// ---------------------------------------------------------------------------

test('STUDIO-01: operator access needs grant + aal2 session verified through the app; aal1, unregistered and stale sessions are refused', async () => {
  const { db, as, one, service, verifiedSession, operator, adminFactor } = await fixture();
  const id = await one<string>(google(reader), `select public.place_order('test-workbook', $1)`, [BUY]);
  // Signed out: no state and no operator rights.
  await fails(as(null, `select public.studio_access()`), 'permission denied');
  assert.equal(await one(null, `select public.is_admin()`), false);
  // Signed-in customer without a grant.
  assert.deepEqual(await one(google(reader), `select public.studio_access()`), { granted: false });
  assert.equal(await one(google(reader), `select public.is_admin()`), false);
  // Granted, but only aal1 (Google sign-in alone): sees its own state, no operator data or actions.
  const aal1 = google(admin);
  const state = await one<Record<string, unknown>>(aal1, `select public.studio_access()`);
  assert.equal(state.granted, true);
  assert.equal(state.admin, false);
  assert.deepEqual(state.approved_factors, []);
  assert.equal(state.enroll_open, false);
  assert.equal((await as(aal1, `select id from public.orders`)).length, 0);
  assert.equal((await as(aal1, `select id from public.audit_events`)).length, 0);
  await fails(as(aal1, `select public.confirm_payment($1, 'x')`, [id]), 'CN_ADMIN_REQUIRED');
  // A JWT that merely claims aal2 (no aal2 session row behind it) is refused.
  assert.equal(await one({ ...aal1, aal: 'aal2' }, `select public.is_admin()`), false);

  // aal2 reached through Supabase's Auth API directly, never registered by the app: refused, recorded once.
  await db.query(`insert into private.studio_factors (factor_id, user_id) values ($1, $2)`, [adminFactor, admin]);
  const direct = await verifiedSession(admin, adminFactor);
  assert.equal(await one(direct, `select public.is_admin()`), false);
  await fails(as(direct, `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await one(direct, `select public.studio_access()`);
  await one(direct, `select public.studio_access()`);
  assert.equal(Number((await db.query<Record<string, number>>(`select count(*) from public.audit_events where kind = 'studio_unregistered_aal2'`)).rows[0].count), 1);

  // Registered through the app: operator.
  const staff = await operator();
  assert.equal(await one(staff, `select public.is_admin()`), true);
  assert.equal((await as(staff, `select id from public.orders`)).length, 1);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-studio')`, [id]);
  // If Supabase downgrades the session (factor removed), access ends even with an aal2 token.
  await db.query(`update auth.sessions set aal = 'aal1' where id = $1`, [staff.session_id]);
  assert.equal(await one(staff, `select public.is_admin()`), false);
  // Registrations expire after 12 hours.
  const later = await operator();
  await db.query(`update private.studio_sessions set registered_at = now() - interval '13 hours' where session_id = $1`, [later.session_id]);
  assert.equal(await one(later, `select public.is_admin()`), false);
  // Revoking the grant ends registered sessions at once.
  const current = await operator();
  assert.equal(await one(current, `select public.is_admin()`), true);
  await db.query(`update public.admin_grants set revoked_at = now() where user_id = $1`, [admin]);
  assert.equal(await one(current, `select public.is_admin()`), false);
  assert.equal(Number((await db.query<Record<string, number>>(`select count(*) from private.studio_sessions where user_id = $1`, [admin])).rows[0].count), 0);
  await fails(service(`select public.studio_mfa_register($1, $2, $3)`, [admin, current.session_id, adminFactor]), 'CN_ADMIN_REQUIRED');
  await db.close();
});

test('STUDIO-02: direct API calls cannot register sessions, read private tables or write audit rows', async () => {
  const { db, as, verifiedSession } = await fixture();
  const factor = randomUUID();
  const direct = await verifiedSession(admin, factor);
  await db.query(`update public.admin_grants set enroll_until = now() + interval '1 hour' where user_id = $1`, [admin]);
  // The registration function is for the secret key only; an aal2 token cannot self-register.
  await fails(as(direct, `select public.studio_mfa_register($1, $2, $3)`, [admin, direct.session_id, factor]), 'permission denied');
  await fails(as(null, `select public.studio_mfa_register($1, $2, $3)`, [admin, direct.session_id, factor]), 'permission denied');
  // Recording or resetting attempts is secret-key only too: no API role can count, reset or forge them.
  for (const who of [null, google(admin), direct]) {
    await fails(as(who, `select public.studio_mfa_attempt($1, $2)`, [admin, direct.session_id]), 'permission denied');
  }
  for (const table of ['studio_factors', 'studio_sessions', 'studio_throttle']) {
    for (const who of [null, direct]) {
      await fails(as(who, `select * from private.${table}`), 'permission denied');
      await fails(as(who, `insert into private.${table} (user_id) values ('${admin}')`), 'permission denied');
      await fails(as(who, `update private.${table} set user_id = user_id`), 'permission denied');
      await fails(as(who, `delete from private.${table}`), 'permission denied');
    }
  }
  for (const fn of ['private.studio_window()', 'private.studio_max_attempts()', 'private.jwt_session_id()']) {
    await fails(as(direct, `select ${fn}`), 'permission denied');
  }
  await fails(as(direct, `truncate public.audit_events`), 'permission denied');
  await fails(as(direct, `insert into public.audit_events (kind) values ('forged')`), 'permission denied');
  await fails(as(direct, `update public.admin_grants set enroll_until = now()`), 'permission denied');
  await fails(as(direct, `select * from public.admin_grants`), 'permission denied');
  await db.close();
});

test('STUDIO-03: new factors are approved only inside a bounded enrolment window; at most two', async () => {
  const { db, as, one, service, verifiedSession } = await fixture();
  const register = (claims: Claims, factor: string) => service(`select public.studio_mfa_register($1, $2, $3)`, [admin, claims.session_id, factor]);
  const first = randomUUID();
  // No window set: closed.
  await fails(register(await verifiedSession(admin, first), first), 'CN_ENROLL_CLOSED');
  // Windows longer than 24 hours are refused; expired windows are closed.
  await fails(db.query(`update public.admin_grants set enroll_until = now() + interval '25 hours' where user_id = $1`, [admin]), 'CN_ENROLL_WINDOW_TOO_LONG');
  await db.query(`update public.admin_grants set enroll_until = now() - interval '1 second' where user_id = $1`, [admin]);
  await fails(register(await verifiedSession(admin, first), first), 'CN_ENROLL_CLOSED');
  // Inside the window: the session's own factor is approved.
  await db.query(`update public.admin_grants set enroll_until = now() + interval '30 minutes' where user_id = $1`, [admin]);
  assert.equal((await one<Record<string, unknown>>(google(admin), `select public.studio_access()`)).enroll_open, true);
  const a = await verifiedSession(admin, first);
  await register(a, first);
  assert.equal(await one(a, `select public.is_admin()`), true);
  // The session must have been upgraded with that factor, belong to the user and be aal2.
  const second = randomUUID();
  await fails(register(a, second), 'CN_MFA_SESSION_INVALID');
  const otherSession = await verifiedSession(other, randomUUID());
  await fails(service(`select public.studio_mfa_register($1, $2, $3)`, [admin, otherSession.session_id, first]), 'CN_MFA_SESSION_INVALID');
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'unverified')`, [second, admin]);
  await db.query(`insert into auth.sessions (id, user_id, aal, factor_id) values ($1, $2, 'aal2', $3)`, [randomUUID(), admin, second]);
  const unverified = (await db.query<{ id: string }>(`select id from auth.sessions where factor_id = $1`, [second])).rows[0].id;
  await fails(service(`select public.studio_mfa_register($1, $2, $3)`, [admin, unverified, second]), 'CN_MFA_FACTOR_INVALID');
  // Second factor inside the window: approved. A third: refused.
  await db.query(`update auth.mfa_factors set status = 'verified' where id = $1`, [second]);
  await register(await verifiedSession(admin, second), second);
  const third = randomUUID();
  await fails(register(await verifiedSession(admin, third), third), 'CN_MFA_FACTOR_LIMIT');
  // After the window closes: approved factors keep working; a factor enrolled meanwhile (for example
  // straight through the Auth API) is reported and cannot be approved.
  await db.query(`update public.admin_grants set enroll_until = null where user_id = $1`, [admin]);
  const again = await verifiedSession(admin, first);
  await register(again, first);
  assert.equal(await one(again, `select public.is_admin()`), true);
  const rogue = randomUUID();
  await fails(register(await verifiedSession(admin, rogue), rogue), 'CN_ENROLL_CLOSED');
  const state = await one<Record<string, unknown>>(google(admin), `select public.studio_access()`);
  assert.deepEqual(state.approved_factors, [first, second]);
  assert.equal(state.unapproved_factors, 2); // the third and the rogue factor
  assert.deepEqual((await db.query(`select kind from public.audit_events where kind like 'studio_mfa_factor%' order by id`)).rows,
    [{ kind: 'studio_mfa_factor_approved' }, { kind: 'studio_mfa_factor_approved' }]);
  await db.close();
});

test('STUDIO-04: attempt throttle locks after 5 attempts per 15 minutes, survives later failures and cannot be outrun', async () => {
  const { db, one, service, operator } = await fixture();
  // As the app's server calls it: secret key, with the verified user and session ids.
  const me = google(admin);
  await db.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [me.session_id, admin]);
  const attempt = async (_who?: Claims, user = admin, session = String(me.session_id)) =>
    (await service<{ r: Record<string, unknown> }>(`select public.studio_mfa_attempt($1, $2) as r`, [user, session]))[0].r;
  // Only granted users have a throttle; the session must be live and belong to that user.
  const readerSession = randomUUID();
  await db.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [readerSession, reader]);
  await fails(attempt(undefined, reader, readerSession), 'CN_ADMIN_REQUIRED');
  await fails(attempt(undefined, admin, readerSession), 'CN_MFA_SESSION_INVALID');
  await fails(attempt(undefined, admin, randomUUID()), 'CN_MFA_SESSION_INVALID');
  const ended = randomUUID();
  await db.query(`insert into auth.sessions (id, user_id, not_after) values ($1, $2, now() - interval '1 second')`, [ended, admin]);
  await fails(attempt(undefined, admin, ended), 'CN_MFA_SESSION_INVALID');
  assert.equal((await db.query(`select 1 from private.studio_throttle`)).rows.length, 0, 'refused calls record nothing');
  // Attempt 1 is committed on its own; a failing registration afterwards does not undo it.
  assert.equal((await attempt(me)).allowed, true);
  await fails(service(`select public.studio_mfa_register($1, $2, $3)`, [admin, me.session_id, randomUUID()]), 'CN_MFA_SESSION_INVALID');
  // A caller that wraps the attempt in its own transaction and then fails is the caller's problem;
  // the app never does that (each RPC is its own transaction). Show the count survived the failure above.
  assert.equal(Number((await db.query<Record<string, number>>(`select attempts from private.studio_throttle where user_id = $1`, [admin])).rows[0].attempts), 1);
  // Parallel attempts (8 at once) consume one slot each: exactly 4 more are allowed.
  const results = await Promise.all(Array.from({ length: 8 }, () => attempt()));
  assert.equal(results.filter((row) => row.allowed).length, 4);
  assert.equal(results.filter((row) => !row.allowed).length, 4);
  const locked = await attempt(me);
  assert.equal(locked.allowed, false);
  assert.ok(new Date(String(locked.retry_after)).getTime() > Date.now());
  assert.ok((await one<Record<string, unknown>>(me, `select public.studio_access()`)).locked_until);
  assert.equal(Number((await db.query<Record<string, number>>(`select count(*) from public.audit_events where kind = 'studio_mfa_locked'`)).rows[0].count), 5);
  // After the window the count starts again.
  await db.query(`update private.studio_throttle set window_started_at = now() - interval '16 minutes' where user_id = $1`, [admin]);
  assert.deepEqual(await attempt(me), { allowed: true, attempt: 1, remaining: 4 });
  // A successful verification through the app resets the count.
  await attempt(me);
  await operator();
  assert.equal(Number((await db.query<Record<string, number>>(`select attempts from private.studio_throttle where user_id = $1`, [admin])).rows[0].attempts), 0);
  await db.close();
});

test('STUDIO-06: with Supabase-style default privileges, API roles still get nothing on studio functions and tables', async () => {
  // Older Supabase projects grant new public functions and tables to the API roles by default; this
  // project has automatic grants disabled, but the migration must not rely on that.
  const { db } = await fixture(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges grant execute on functions to anon, authenticated;`);
  const can = async (role: string, fn: string) => (await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, fn])).rows[0].ok;
  for (const role of ['anon', 'authenticated']) {
    assert.equal(await can(role, 'public.studio_mfa_attempt(uuid, uuid)'), false, `${role} attempt`);
    assert.equal(await can(role, 'public.studio_mfa_register(uuid, uuid, uuid)'), false, `${role} register`);
    for (const fn of ['private.studio_window()', 'private.studio_max_attempts()', 'private.jwt_session_id()', 'private.admin_grants_guard()', 'private.admin_grants_audit()',
      'private.studio_label_valid(text)', 'private.studio_factor_label(text, text)']) {
      assert.equal(await can(role, fn), false, `${role} ${fn}`);
    }
  }
  assert.equal(await can('anon', 'public.studio_access()'), false);
  assert.equal(await can('anon', 'public.studio_factor_rename(uuid, text)'), false);
  assert.equal(await can('authenticated', 'public.studio_factor_rename(uuid, text)'), true);
  assert.equal(await can('authenticated', 'public.studio_access()'), true);
  // Dashboard aggregates: never anon, even with default grants (the function also refuses non-operators).
  assert.equal(await can('anon', 'public.studio_metrics(date, date, text)'), false);
  assert.equal(await can('authenticated', 'public.studio_metrics(date, date, text)'), true);
  // Replacement: begin is secret-key only (it trusts the app's fresh verification); the rest need an operator session.
  for (const role of ['anon', 'authenticated']) assert.equal(await can(role, 'public.studio_replacement_begin(uuid, uuid, uuid, uuid)'), false, `${role} begin`);
  for (const fn of ['studio_replacement_revoke(uuid)', 'studio_replacement_removed(uuid)', 'studio_replacement_cancel(uuid)', 'studio_revoked_factor_removed(uuid)']) {
    assert.equal(await can('anon', `public.${fn}`), false, `anon ${fn}`);
    assert.equal(await can('authenticated', `public.${fn}`), true, `authenticated ${fn}`);
  }
  for (const fn of ['private.studio_replace_ttl()', 'private.studio_replacements_expire(uuid)', 'private.studio_replacement_for_update(uuid)']) {
    for (const role of ['anon', 'authenticated']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
  }
  assert.equal(await can('service_role', 'public.studio_replacement_begin(uuid, uuid, uuid, uuid)'), true);
  assert.equal(await can('service_role', 'public.studio_mfa_attempt(uuid, uuid)'), true);
  assert.equal(await can('service_role', 'public.studio_mfa_register(uuid, uuid, uuid)'), true);
  const tablePrivileges = (await db.query<{ grantee: string; t: string; p: string }>(`select grantee, table_name as t, privilege_type as p
    from information_schema.role_table_grants where table_schema = 'private' and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')`)).rows;
  assert.deepEqual(tablePrivileges, []);
  const schemaUsage = (await db.query<{ role: string; ok: boolean }>(`select r as role, has_schema_privilege(r, 'private', 'usage') as ok
    from unnest(array['anon', 'authenticated']) r`)).rows;
  assert.deepEqual(schemaUsage.filter((row) => row.ok), []);
  await db.close();
});

test('STUDIO-07: authenticator labels: set at enrolment, renamed by id by a fully authenticated owner only', async () => {
  const { db, as, one, service, verifiedSession } = await fixture();
  const register = (claims: Claims, factor: string) => service(`select public.studio_mfa_register($1, $2, $3)`, [admin, claims.session_id, factor]);
  await db.query(`update public.admin_grants set enroll_until = now() + interval '1 hour' where user_id = $1`, [admin]);
  // Two approved factors whose enrolment names are only timestamps (as on the live project before labels).
  const first = randomUUID();
  const second = randomUUID();
  const a = await verifiedSession(admin, first);
  await db.query(`update auth.mfa_factors set friendly_name = 'coconenne studio 2026-12-11T07:51' where id = $1`, [first]);
  await register(a, first);
  const b = await verifiedSession(admin, second);
  await db.query(`update auth.mfa_factors set friendly_name = 'coconenne studio 2026-12-11T07:53' where id = $1`, [second]);
  await register(b, second);
  const labels = async (who: Claims) => ((await one<Record<string, unknown>>(who, `select public.studio_access()`)).factors as { id: string; label: string }[])
    .map(({ id, label }) => ({ id, label }));
  assert.deepEqual(await labels(google(admin)), [{ id: first, label: 'coconenne studio 2026-12-11T07:51' }, { id: second, label: 'coconenne studio 2026-12-11T07:53' }]);
  const rename = (who: Claims, factor: string, label: string) => as(who, `select public.studio_factor_rename($1, $2)`, [factor, label]);
  // Not fully authenticated: refused (signed out, aal1, other user).
  await fails(rename(null as unknown as Claims, first, 'x'), 'permission denied');
  await fails(rename(google(admin), first, '아이폰 · Microsoft Authenticator'), 'CN_ADMIN_REQUIRED');
  await fails(rename(google(reader), first, 'x'), 'CN_ADMIN_REQUIRED');
  // Fully authenticated: rename by id; each factor keeps its own id and only its label changes.
  await rename(a, second, '아이폰 · Oracle Authenticator');
  await rename(a, first, '  아이폰 · Microsoft Authenticator  ');
  assert.deepEqual(await labels(a), [{ id: first, label: '아이폰 · Microsoft Authenticator' }, { id: second, label: '아이폰 · Oracle Authenticator' }]);
  // Labels must be valid and distinct (case-insensitive); renaming to its own label is fine.
  for (const bad of ['', '   ', 'x'.repeat(41), 'tab\there']) await fails(rename(a, first, bad), 'CN_LABEL_INVALID');
  await fails(rename(a, first, '아이폰 · ORACLE authenticator'), 'CN_LABEL_TAKEN');
  await rename(a, first, '아이폰 · Microsoft Authenticator');
  // Unknown, unapproved, revoked or another user's factor ids are refused; nothing else changes.
  await fails(rename(a, randomUUID(), 'x'), 'CN_MFA_FACTOR_INVALID');
  const otherFactor = randomUUID();
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [otherFactor, other]);
  await fails(rename(a, otherFactor, 'x'), 'CN_MFA_FACTOR_INVALID');
  const unapproved = randomUUID();
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [unapproved, admin]);
  await fails(rename(a, unapproved, 'x'), 'CN_MFA_FACTOR_INVALID');
  // Secrets, factor rows and sessions are untouched; access still works with both factors.
  assert.deepEqual((await db.query(`select id, status, friendly_name from auth.mfa_factors where id = any($1) order by friendly_name`, [[first, second]])).rows,
    [{ id: first, status: 'verified', friendly_name: 'coconenne studio 2026-12-11T07:51' }, { id: second, status: 'verified', friendly_name: 'coconenne studio 2026-12-11T07:53' }]);
  assert.equal(await one(a, `select public.is_admin()`), true);
  assert.equal(await one(b, `select public.is_admin()`), true);
  // API roles cannot write labels directly; renames are audited with the factor id only.
  await fails(as(a, `update private.studio_factors set label = 'forged'`), 'permission denied');
  const renamed = (await db.query<{ detail: Record<string, string> }>(`select detail from public.audit_events where kind = 'studio_mfa_factor_renamed' order by id`)).rows;
  assert.deepEqual(renamed.map((row) => row.detail), [{ factor: second }, { factor: first }, { factor: first }]);
  await db.close();
});

test('STUDIO-08: dashboard metrics aggregate every row on Asia/Seoul days, for a verified operator only', async () => {
  const { db, as, one, operator, asset } = await fixture();
  const productId = (await db.query<{ id: string }>(`select id from public.products where slug = 'test-workbook'`)).rows[0].id;
  // Synthetic buyers (one open order per user and product is enforced).
  const buyers = Array.from({ length: 260 }, () => randomUUID());
  await db.query(`insert into auth.users (id, email) select unnest($1::uuid[]), 'buyer@example.test'`, [buyers]);
  let n = 0;
  const addOrder = async (status: string, createdKst: string, extra: { paidKst?: string; amount?: number; refundKst?: string } = {}) => {
    const user = buyers[n++];
    const id = (await db.query<{ id: string }>(`insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw, status, created_at, paid_at, refund_requested_at)
      values ($1, $2, $3, 'Synthetic test workbook', $4, $5, $6::timestamp at time zone 'Asia/Seoul', $7::timestamp at time zone 'Asia/Seoul', $8::timestamp at time zone 'Asia/Seoul') returning id`,
    [user, productId, asset, extra.amount ?? 1234, status, createdKst, extra.paidKst ?? null, extra.refundKst ?? null])).rows[0].id;
    if (extra.paidKst) {
      await db.query(`insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, confirmed_at, evidence_ref)
        values ($1, $2, $3, $4::timestamp at time zone 'Asia/Seoul', 'synthetic')`, [id, extra.amount ?? 1234, admin, extra.paidKst]);
    }
    return { id, user };
  };
  const attempt = async (order: { id: string; user: string }, state: string, createdKst: string, expiresKst: string) => db.query(
    `insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, state, created_at, expires_at, received_at, byte_length, sha256)
     values ($1, $2, gen_random_uuid(), $3, $4, $5::timestamp at time zone 'Asia/Seoul', $6::timestamp at time zone 'Asia/Seoul',
       case when $4 = 'receipt_verified' then $5::timestamp at time zone 'Asia/Seoul' + interval '30 seconds' end, 10, $7)`,
    [order.id, order.user, asset, state, createdKst, expiresKst, digest]);

  // ANALYTICS fixture: 3 confirmations 10000 + 12000 + 8000 in range, plus boundary rows outside it.
  const a = await addOrder('paid', '2026-12-01 10:00', { paidKst: '2026-12-01 12:00', amount: 10000 });     // 2 h wait
  await addOrder('paid', '2026-12-02 00:00', { paidKst: '2026-12-02 00:00', amount: 12000 });                // midnight KST, inside
  await addOrder('refund_requested', '2026-12-03 08:00', { paidKst: '2026-12-03 20:00', amount: 8000, refundKst: '2026-12-04 09:00' }); // 12 h wait
  await addOrder('paid', '2026-11-30 23:59:59', { paidKst: '2026-11-30 23:59:59', amount: 5000 });            // month rollover, outside
  await addOrder('paid', '2026-12-10 09:00', { paidKst: '2026-12-11 00:00:00', amount: 7000 });               // first second after range end
  // 240 awaiting orders created in range: more than any "newest 200 rows" sample.
  for (let i = 0; i < 240; i++) await addOrder('awaiting_payment', `2026-12-0${1 + (i % 9)} 1${i % 10}:00`);
  await addOrder('cancelled', '2026-12-05 10:00');
  // Download attempts on order a: one of each outcome, all created in range.
  await attempt(a, 'receipt_verified', '2026-12-01 13:00', '2026-12-01 13:02');
  await attempt(a, 'receipt_verified', '2026-12-02 13:00', '2026-12-02 13:02');
  await attempt(a, 'failed', '2026-12-02 14:00', '2026-12-02 14:02');
  await attempt(a, 'ambiguous', '2026-12-03 14:00', '2026-12-03 14:02');
  await attempt(a, 'issued', '2026-12-04 14:00', '2026-12-04 14:02');
  await attempt(a, 'transferring', '2026-12-05 14:00', '2026-12-05 14:02');
  await attempt(a, 'receipt_verified', '2026-11-30 23:59', '2026-12-01 00:01'); // outside (previous day KST)
  // Download queue (current state, any date): a paid order whose only attempts ended unverified counts;
  // one with an attempt still in progress does not. Both were created before the range.
  const stuck = await addOrder('paid', '2026-11-20 09:00', { paidKst: '2026-11-20 10:00', amount: 3000 });
  await attempt(stuck, 'failed', '2026-11-20 11:00', '2026-11-20 11:02');
  await attempt(stuck, 'issued', '2026-11-20 12:00', '2026-11-20 12:02'); // expired before starting
  const busy = await addOrder('paid', '2026-11-21 09:00', { paidKst: '2026-11-21 10:00', amount: 3000 });
  await attempt(busy, 'ambiguous', '2026-11-21 11:00', '2026-11-21 11:02');
  await db.query(`insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, state, created_at, expires_at, byte_length, sha256)
    values ($1, $2, gen_random_uuid(), $3, 'transferring', now(), now() + interval '2 minutes', 10, $4)`, [busy.id, busy.user, asset, digest]);

  const metrics = (who: Claims, from = '2026-12-01', to = '2026-12-10', product: string | null = null) =>
    one<Record<string, any>>(who, `select public.studio_metrics($1::date, $2::date, $3)`, [from, to, product]);
  // Authorization: signed out, customers and aal1 operators are refused; no partial aggregates leak.
  await fails(as(null, `select public.studio_metrics('2026-12-01', '2026-12-10')`), 'permission denied');
  await fails(metrics(google(reader)), 'CN_ADMIN_REQUIRED');
  await fails(metrics(google(admin)), 'CN_ADMIN_REQUIRED');
  const staff = await operator();
  const m = await metrics(staff);

  // Range: [Dec 1 00:00 KST, Dec 11 00:00 KST) = [Nov 30 15:00 UTC, Dec 10 15:00 UTC).
  assert.equal(new Date(m.range.start).toISOString(), '2026-11-30T15:00:00.000Z');
  assert.equal(new Date(m.range.end).toISOString(), '2026-12-10T15:00:00.000Z');
  // Payments by confirmed_at: exactly the three in range; refunds are not subtracted but are reported.
  assert.equal(m.payments.count, 3);
  assert.equal(m.payments.amount_krw, 30000);
  assert.equal(m.payments.now_refund_requested, 1);
  assert.equal(m.payments.wait_median_seconds, 2 * 3600);
  assert.equal(m.payments.wait_max_seconds, 12 * 3600);
  assert.equal(m.payments.daily.length, 10);
  assert.deepEqual(m.payments.daily.slice(0, 3).map((d: any) => [d.day, d.count, d.amount_krw]),
    [['2026-12-01', 1, 10000], ['2026-12-02', 1, 12000], ['2026-12-03', 1, 8000]]);
  assert.equal(m.payments.daily.reduce((sum: number, d: any) => sum + d.amount_krw, 0), m.payments.amount_krw);
  // Orders by created_at and current status: all 245 in range, not a 200-row sample.
  assert.deepEqual([m.orders.created, m.orders.awaiting_payment, m.orders.paid, m.orders.refund_requested, m.orders.cancelled], [245, 240, 3, 1, 1]);
  // Same cohort: created in range and since paid (incl. the Dec 10 order paid Dec 11 and the refund-requested one) / created in range.
  assert.equal(m.orders.paid_rate, Number((4 / 245).toFixed(4)));
  // The work queue is current state, independent of the range (the Dec 10 order paid Dec 11 is not waiting).
  assert.equal(m.queue.awaiting_payment, 240);
  assert.equal(m.queue.refund_requested, 1);
  assert.equal(m.queue.download_unresolved, 1); // the Nov 20 order; order a has verified receipts, the Nov 21 one is still in progress
  assert.equal(new Date(m.queue.download_oldest).toISOString(), '2026-11-20T03:00:00.000Z'); // its latest attempt, 12:00 KST
  // Downloads: attempts vs verified completions; expiry derived; pending excluded from the rate's denominator.
  const d = m.downloads;
  assert.deepEqual([d.total, d.verified, d.verified_orders, d.failed, d.ambiguous, d.expired_unstarted, d.expired_transfer, d.pending], [6, 2, 1, 1, 1, 1, 1, 0]);
  assert.equal(d.success_rate, Number((2 / 6).toFixed(4)));
  assert.equal(d.daily.reduce((sum: number, row: any) => sum + row.verified + row.unverified + row.pending, 0), d.total);
  // Products: every product with readiness inputs and range performance; notices from active versions.
  const workbook = m.products.find((p: any) => p.slug === 'test-workbook');
  assert.deepEqual([workbook.confirmed_count, workbook.confirmed_krw, workbook.orders_created, workbook.verified_downloads, workbook.has_asset], [3, 30000, 245, 2, true]);
  assert.equal(workbook.asset_check, null);
  const draft = m.products.find((p: any) => p.slug === 'test-draft');
  assert.deepEqual([draft.price_krw, draft.has_asset, draft.confirmed_count], [null, false, 0]);
  assert.deepEqual([m.notices.purchase.id, m.notices.download.id], [BUY, GET]);
  assert.equal(m.recent_orders.length, 8);
  // A one-day range at the midnight edge, and the product filter.
  const edge = await metrics(staff, '2026-12-02', '2026-12-02');
  assert.deepEqual([edge.payments.count, edge.payments.amount_krw], [1, 12000]);
  assert.deepEqual(edge.queue, m.queue); // queues do not depend on the range
  const none = await metrics(staff, '2026-12-01', '2026-12-10', 'test-draft');
  assert.deepEqual([none.payments.count, none.orders.created, none.downloads.total, none.orders.paid_rate, none.downloads.success_rate], [0, 0, 0, null, null]);
  assert.equal(none.queue.awaiting_payment, 0);
  // Invalid ranges and unknown products are refused.
  await fails(metrics(staff, '2026-12-10', '2026-12-01'), 'CN_RANGE_INVALID');
  await fails(metrics(staff, '2025-01-01', '2026-12-01'), 'CN_RANGE_INVALID');
  await fails(metrics(staff, '2026-12-01', '2026-12-10', 'no-such-product'), 'CN_PRODUCT_NOT_FOUND');
  // Read-only: no audit rows or table changes are written by the function.
  assert.equal(Number((await db.query<Record<string, number>>(`select count(*) from public.audit_events where kind like 'studio_metrics%'`)).rows[0].count), 0);
  await db.close();
});

test('STUDIO-09: authenticator replacement: fresh verification with the kept factor, session-bound, single use, never the last factor', async () => {
  const { db, as, one, service, verifiedSession, operator, adminFactor: first } = await fixture();
  // Two approved factors, then the owner closes the enrolment window.
  await operator();
  const second = randomUUID();
  await service(`select public.studio_mfa_register($1, $2, $3)`, [admin, (await verifiedSession(admin, second)).session_id, second]);
  await db.query(`update public.admin_grants set enroll_until = null where user_id = $1`, [admin]);
  // The operator is signed in with the second factor (session S, registered through the app).
  const s = await verifiedSession(admin, second);
  await service(`select public.studio_mfa_register($1, $2, $3)`, [admin, s.session_id, second]);
  const onSecond = await verifiedSession(admin, second); // another studio session, upgraded with the factor to replace
  await service(`select public.studio_mfa_register($1, $2, $3)`, [admin, onSecond.session_id, second]);
  // A factor enrolled earlier (for example straight through the Auth API) and verified, never approved.
  const early = randomUUID();
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status, created_at) values ($1, $2, 'totp', 'verified', now() - interval '1 minute')`, [early, admin]);
  // What Supabase does when the app verifies a code for a factor in session S.
  const upgrade = (factor: string) => db.query(`update auth.sessions set aal = 'aal2', factor_id = $2 where id = $1`, [s.session_id, factor]);
  const begin = (session: unknown, retained: string, target: string) =>
    service<{ id: string }>(`select public.studio_replacement_begin($1, $2, $3, $4) as id`, [admin, session, retained, target]).then((rows) => rows[0].id);
  const stage = async (id: string) => (await db.query<{ stage: string }>(`select stage from private.studio_replacements where id = $1`, [id])).rows[0].stage;
  const approved = async () => (await one<Record<string, unknown>>(s, `select public.studio_access()`)).approved_factors;

  // Begin is secret-key only, needs a fresh verification of the kept factor in a registered studio session.
  await fails(as(s, `select public.studio_replacement_begin($1, $2, $3, $4)`, [admin, s.session_id, first, second]), 'permission denied');
  await fails(begin(s.session_id, first, second), 'CN_MFA_SESSION_INVALID'); // S is still upgraded with the second factor
  const unregistered = await verifiedSession(admin, first);
  await fails(begin(unregistered.session_id, first, second), 'CN_ADMIN_REQUIRED');
  await upgrade(first);
  await fails(begin(s.session_id, first, first), 'CN_REPLACE_SAME');
  await fails(begin(s.session_id, first, early), 'CN_MFA_FACTOR_INVALID'); // not an approved factor
  await fails(begin(s.session_id, first, randomUUID()), 'CN_MFA_FACTOR_INVALID');
  const id = await begin(s.session_id, first, second);
  assert.equal(await stage(id), 'verified');
  assert.equal(await one(s, `select public.is_admin()`), true); // S stays a studio session, now under the kept factor
  await fails(begin(s.session_id, first, second), 'CN_REPLACE_OPEN');
  await fails(db.query(`insert into private.studio_replacements (user_id, session_id, retained_factor, target_factor, expires_at)
    values ($1, $2, $3, $4, now())`, [admin, s.session_id, first, second]), 'studio_replacements_one_open');

  // Revoke: only the operator, only from the bound session, only while the session is upgraded with the kept factor.
  await fails(as(google(reader), `select public.studio_replacement_revoke($1)`, [id]), 'CN_ADMIN_REQUIRED');
  await fails(as(onSecond, `select public.studio_replacement_revoke($1)`, [id]), 'CN_REPLACE_SESSION');
  assert.equal(await one(s, `select public.studio_replacement_revoke($1)`, [id]), 'revoked');
  assert.equal(await one(s, `select public.studio_replacement_revoke($1)`, [id]), 'revoked'); // retry is harmless
  assert.equal(await one(onSecond, `select public.is_admin()`), false); // sessions on the replaced factor lose access at once
  assert.equal(await one(s, `select public.is_admin()`), true); // the kept factor never stops working
  assert.deepEqual(await approved(), [first]);
  // Removal from Supabase Auth must be real before enrolment opens.
  await fails(as(s, `select public.studio_replacement_removed($1)`, [id]), 'CN_REPLACE_FACTOR_PRESENT');
  await db.query(`delete from auth.mfa_factors where id = $1`, [second]); // what mfa.unenroll does
  assert.equal(await one(s, `select public.studio_replacement_removed($1)`, [id]), 'removed');
  const state = await one<Record<string, Record<string, unknown>>>(s, `select public.studio_access()`);
  assert.equal(state.replacement.can_enroll, true);
  assert.equal((await one<Record<string, Record<string, unknown>>>(unregistered, `select public.studio_access()`)).replacement.can_enroll, false);
  assert.equal(state.enroll_open, false); // the owner's window stays closed

  // One new factor, created after the replacement began, verified in the bound session.
  const register = (claims: Claims, factor: string) => service(`select public.studio_mfa_register($1, $2, $3)`, [admin, claims.session_id, factor]);
  await upgrade(early);
  await fails(register(s, early), 'CN_ENROLL_CLOSED'); // older than the replacement
  const elsewhere = randomUUID();
  await fails(register(await verifiedSession(admin, elsewhere), elsewhere), 'CN_ENROLL_CLOSED'); // other session
  const replacement = randomUUID();
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [replacement, admin]);
  await upgrade(replacement);
  await register(s, replacement);
  assert.equal(await stage(id), 'completed');
  assert.deepEqual(await approved(), [first, replacement]);
  assert.equal(await one(s, `select public.is_admin()`), true);
  const extra = randomUUID();
  await db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status) values ($1, $2, 'totp', 'verified')`, [extra, admin]);
  await upgrade(extra);
  await fails(register(s, extra), 'CN_ENROLL_CLOSED'); // single use
  await upgrade(first);
  await register(s, first);

  // Expiry: an unused authorization closes after 15 minutes, before or after removal.
  const late = await begin(s.session_id, first, replacement);
  await db.query(`update private.studio_replacements set expires_at = now() - interval '1 second' where id = $1`, [late]);
  await fails(as(s, `select public.studio_replacement_revoke($1)`, [late]), 'CN_REPLACE_EXPIRED');
  assert.equal((await one<Record<string, unknown>>(s, `select public.studio_access()`)).replacement, null);
  assert.equal(await stage(late), 'expired');
  assert.deepEqual(await approved(), [first, replacement]); // nothing revoked

  // Partial failure: removal from Supabase Auth fails after revocation. The row stays open (it does not
  // expire), blocks a new replacement, and cancelling keeps the factor revoked.
  const stuck = await begin(s.session_id, first, replacement);
  assert.equal(await one(s, `select public.studio_replacement_revoke($1)`, [stuck]), 'revoked');
  await db.query(`update private.studio_replacements set expires_at = now() - interval '1 second' where id = $1`, [stuck]);
  await one(s, `select public.studio_access()`);
  assert.equal(await stage(stuck), 'revoked');
  await fails(begin(s.session_id, first, replacement), 'CN_MFA_FACTOR_INVALID'); // the replaced factor is no longer approved
  await as(s, `select public.studio_replacement_cancel($1)`, [stuck]);
  assert.equal(await stage(stuck), 'cancelled');
  const after = await one<Record<string, unknown>>(s, `select public.studio_access()`);
  assert.deepEqual(after.approved_factors, [first]);
  assert.equal(after.unapproved_factors, 4); // early, elsewhere, extra, and the revoked factor still registered in Supabase Auth
  assert.deepEqual((after.revoked_factors as { id: string }[]).map((row) => row.id), [replacement]);
  // A revoked factor is never approved again, even inside an owner-opened window.
  await db.query(`update public.admin_grants set enroll_until = now() + interval '10 minutes' where user_id = $1`, [admin]);
  await upgrade(replacement);
  await fails(register(s, replacement), 'CN_MFA_FACTOR_INVALID');
  await db.query(`update public.admin_grants set enroll_until = null where user_id = $1`, [admin]);
  await upgrade(first);
  await register(s, first);
  await fails(as(s, `select public.studio_revoked_factor_removed($1)`, [replacement]), 'CN_REPLACE_FACTOR_PRESENT');
  await db.query(`delete from auth.mfa_factors where id = $1`, [replacement]);
  await as(s, `select public.studio_revoked_factor_removed($1)`, [replacement]);
  await fails(as(s, `select public.studio_revoked_factor_removed($1)`, [first]), 'CN_MFA_FACTOR_INVALID'); // approved factors cannot go this way

  // The last approved factor cannot be replaced: there is nothing to keep.
  await fails(begin(s.session_id, first, randomUUID()), 'CN_MFA_FACTOR_INVALID');
  assert.deepEqual(await approved(), [first]);
  assert.equal(await one(s, `select public.is_admin()`), true);
  // Cancel needs an operator; audit rows carry ids only.
  await fails(as(google(reader), `select public.studio_replacement_cancel($1)`, [stuck]), 'CN_ADMIN_REQUIRED');
  const kinds = (await db.query<{ kind: string; detail: Record<string, unknown> }>(
    `select kind, detail from public.audit_events where kind like 'studio_mfa_replacement%' or kind in ('studio_mfa_factor_revoked', 'studio_mfa_factor_unenrolled') order by id`)).rows;
  assert.deepEqual(kinds.map((row) => row.kind), ['studio_mfa_replacement_started', 'studio_mfa_factor_revoked', 'studio_mfa_factor_unenrolled',
    'studio_mfa_replacement_completed', 'studio_mfa_replacement_started', 'studio_mfa_replacement_expired', 'studio_mfa_replacement_started',
    'studio_mfa_factor_revoked', 'studio_mfa_replacement_cancelled', 'studio_mfa_factor_unenrolled']);
  for (const row of kinds) assert.deepEqual(Object.keys(row.detail).filter((key) => !['replacement', 'retained', 'target', 'factor', 'replaced', 'stage'].includes(key)), []);
  await db.close();
});

test('STUDIO-05: audit is append-only, records grant changes and is readable only by a verified operator', async () => {
  const { db, as, operator } = await fixture();
  // The fixture's grant insert was recorded.
  assert.deepEqual((await db.query(`select kind, detail ->> 'user' as target from public.audit_events where kind like 'admin_grant%'`)).rows,
    [{ kind: 'admin_grant_insert', target: admin }]);
  await db.query(`update public.admin_grants set enroll_until = now() + interval '1 hour' where user_id = $1`, [admin]);
  const kinds = (await db.query<{ kind: string }>(`select kind from public.audit_events order by id`)).rows.map((row) => row.kind);
  assert.deepEqual(kinds, ['admin_grant_insert', 'admin_grant_update']);
  // Not even the table owner can rewrite, delete or truncate it.
  await fails(db.query(`update public.audit_events set kind = 'changed'`), 'CN_IMMUTABLE');
  await fails(db.query(`delete from public.audit_events`), 'CN_IMMUTABLE');
  await fails(db.query(`truncate public.audit_events`), 'CN_IMMUTABLE');
  // Readable by a verified operator only.
  const staff = await operator();
  assert.ok((await as(staff, `select kind from public.audit_events`)).length >= 4);
  assert.equal((await as(google(admin), `select kind from public.audit_events`)).length, 0);
  assert.equal((await as(google(reader), `select kind from public.audit_events`)).length, 0);
  assert.equal((await as(null, `select 1 from public.audit_events`).catch(() => [])).length, 0);
  // Audit details carry ids, never emails or codes.
  const details = (await db.query<{ detail: unknown }>(`select detail from public.audit_events`)).rows.map((row) => JSON.stringify(row.detail));
  assert.ok(details.every((text) => !/@|code|secret|token/i.test(text)));
  await db.close();
});

test('supabase/checks/studio_metrics_state.sql: false before migration 5, documented values after (usable before migration 6)', async () => {
  const check = readFileSync(join(root, 'supabase/checks/studio_metrics_state.sql'), 'utf8');
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261215000000') await db.exec(sql);
  assert.deepEqual((await db.query(check)).rows, [{ applied: false, authenticated_reads_metrics: null, anon_reads_metrics: null, metrics_security_invoker: null }]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261215')) await db.exec(sql);
  const expected = [{ applied: true, authenticated_reads_metrics: true, anon_reads_metrics: false, metrics_security_invoker: true }];
  assert.deepEqual((await db.query(check)).rows, expected);
  await assert.rejects(db.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')), /studio_replacement_begin/); // verify.sql needs migration 6
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261216')) await db.exec(sql);
  assert.deepEqual((await db.query(check)).rows, expected);
  await db.close();
});
