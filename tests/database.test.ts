// Runs the Supabase migrations in PGlite (in-process Postgres) against a
// minimal Supabase stub. Covers RLS, the Google-only rule, administrator
// grants, logged-out (revoked session) tokens, versioned consent and the
// receipt/refund invariants without live credentials.
// All users, products, prices and consent texts below are synthetic fixtures.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { freeWorkbook, issues, issueSummary } from '../lib/catalog.ts';
import { noticeTemplates, suggestNoticeId } from '../lib/commerce/notice-templates.ts';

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
// Synthetic payment account (TEST ONLY; never a real bank account).
const ACCOUNT = '0a0a0a0a-0000-4000-8000-00000000a001';
const PAYER = 'Synthetic Payer';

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
    `insert into public.products (slug, title, price_krw, description, cover_path) values ('test-workbook', 'Synthetic test workbook', 1234, 'TEST ONLY description', '/covers/test.jpg') returning id`,
  )).rows[0].id;
  const asset = (await db.query<{ id: string }>(
    `insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
     values ($1, 'test/synthetic.pdf', 10, $2, 'v1') returning id`, [product, digest],
  )).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  await db.query(`insert into public.products (slug, title) values ('test-draft', 'Synthetic draft without price')`);
  await db.query(`insert into private.payment_accounts (id, bank_name, account_number, account_holder, status, sort_order)
    values ($1, 'Synthetic Bank', '000-0000-0000', 'Synthetic Payee', 'active', 1)`, [ACCOUNT]);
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
  const order = (who: Claims) => one<string>(who, `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]);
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
  await fails(as(null, `select public.place_order('test-workbook', 'x', '${ACCOUNT}', '${PAYER}', 1234)`), 'permission denied');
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
  await fails(as(emailClaims, `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_GOOGLE_REQUIRED');
  await fails(as({ ...google(emailOnly), amr: [{ method: 'otp' }] }, `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_GOOGLE_REQUIRED');
  await fails(as(google(reader), `select public.place_order('test-draft', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_PRODUCT_UNAVAILABLE');

  const id = await order(google(reader));
  assert.equal(await order(google(reader)), id);
  const [row] = await as(google(reader), `select price_krw, status, order_number from public.orders where id = $1`, [id]);
  assert.equal(row.price_krw, 1234);
  assert.equal(row.status, 'awaiting_payment');
  assert.match(String(row.order_number), /^CN-\d{6}-[0-9A-F]{8}$/);

  assert.equal((await as(google(other), `select id from public.orders where id = $1`, [id])).length, 0);
  await fails(as(google(other), `select public.request_refund($1, 'change')`, [id]), 'CN_ORDER_NOT_FOUND');
  await fails(as(google(reader), `select public.confirm_payment($1, 'evidence', 1234)`, [id]), 'CN_ADMIN_REQUIRED');
  // A granted operator without a verified second factor is not an operator for the database.
  await fails(as(google(admin), `select public.confirm_payment($1, 'evidence', 1234)`, [id]), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.confirm_payment($1, '  ', 1234)`, [id]), 'CN_EVIDENCE_REQUIRED');
  await fails(as(google(reader), `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.set_product_status('test-draft', 'published')`), 'CN_PRODUCT_INCOMPLETE');

  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-1', 1234)`, [id]);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-1', 1234)`, [id]);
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
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-r', 1234)`, [id]);
  const attempt = await issue(me, id);
  await signOut(me);
  await signOut(staff);
  // Same JWT claims (still signed, not expired): the database now refuses them.
  assert.equal((await as(me, `select id from public.orders`)).length, 0);
  assert.equal((await as(me, `select id from public.download_attempts`)).length, 0);
  assert.equal((await as(me, `select id from public.consent_records`)).length, 0);
  assert.equal((await as(me, `select id from public.profiles`)).length, 0);
  for (const sql of [`select public.place_order('test-workbook', '${BUY}', '${ACCOUNT}', '${PAYER}', 1234)`, `select public.request_refund('${id}', 'change')`,
    `select public.issue_download('${id}', '${GET}')`, `select * from public.begin_download('${attempt}')`,
    `select public.finish_download('${attempt}', 10, '${digest}', false)`]) {
    await fails(as(me, sql), 'CN_SESSION_REVOKED');
  }
  assert.equal(await one(staff, `select public.is_admin()`), false);
  assert.equal((await as(staff, `select id from public.orders`)).length, 0);
  await fails(as(staff, `select public.confirm_payment('${id}', 'x', 1234)`), 'CN_SESSION_REVOKED');
  // Time-boxed sessions (not_after in the past) are refused as well.
  const boxed = google(other);
  await db.query(`insert into auth.sessions (id, user_id, not_after) values ($1, $2, now() - interval '1 second')`, [boxed.session_id, other]);
  await fails(as(boxed, `select public.place_order('test-workbook', '${BUY}', '${ACCOUNT}', '${PAYER}', 1234)`), 'CN_SESSION_REVOKED');
  // A fresh sign-in (new session) works again and still sees the order.
  assert.equal((await as(google(reader), `select id from public.orders`)).length, 1);
  await db.close();
});

test('Consent: only an owner-activated version is accepted and each acceptance is recorded with its text hash', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const me = google(reader);
  await fails(as(me, `select public.place_order('test-workbook', null, '${ACCOUNT}', '${PAYER}', 1234)`), 'CN_CONSENT_REQUIRED');
  await fails(as(me, `select public.place_order('test-workbook', 'test-purchase-draft', '${ACCOUNT}', '${PAYER}', 1234)`), 'CN_CONSENT_INVALID');
  await fails(as(me, `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [GET]), 'CN_CONSENT_INVALID');
  const id = await order(me);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-c', 1234)`, [id]);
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
  await fails(as(google(other), `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_CONSENT_INVALID');
  await fails(db.query(`update public.consent_records set kind = 'download'`), 'CN_IMMUTABLE');
  await db.close();
});

test('T06–T08/D05: session-bound attempts; size-based lease; only verified full receipt counts, once', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const session = randomUUID();
  const me = google(reader, session);
  const id = await order(me);
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-2', 1234)`, [id]);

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
  const product = (await db.query<{ id: string }>(`insert into public.products (slug, title, price_krw, description, cover_path) values ('test-large', 'Synthetic large', 1, 'TEST ONLY', '/covers/test.jpg') returning id`)).rows[0].id;
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    values ($1, 'test/large.pdf', 57033615, $2, 'v1') returning id`, [product, digest])).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  await db.query(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [asset]);
  const id = (await as<{ place_order: string }>(me, `select public.place_order('test-large', $1, '${ACCOUNT}', '${PAYER}', 1)`, [BUY]))[0].place_order;
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-l', 1)`, [id]);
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
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-3', 1234)`, [id]);
  const racing = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [racing]);
  assert.equal(await one(me, `select public.finish_download($1, null, null, true)`, [racing]), false);
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy')`, [id]), 'refund_requested');

  const theirs = google(other);
  const second = await order(theirs);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-test-4', 1234)`, [second]);
  const inflight = await issue(theirs, second);
  await as(theirs, `select * from public.begin_download($1)`, [inflight]);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [second]), 'refund_requested');
  assert.equal(await one(theirs, `select public.finish_download($1, 10, $2, false)`, [inflight, digest]), false);
  assert.equal(await one(theirs, `select state from public.download_attempts where id = $1`, [inflight]), 'ambiguous');

  const buyer = await operator();
  const fresh = await order(buyer);
  await as(buyer, `select public.confirm_payment($1, 'bank-ref-test-5', 1234)`, [fresh]);
  const ok = await issue(buyer, fresh);
  await as(buyer, `select * from public.begin_download($1)`, [ok]);
  assert.equal(await one(buyer, `select public.finish_download($1, 10, $2, false)`, [ok, digest]), true);
  await fails(as(buyer, `select public.request_refund($1, 'change')`, [fresh]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(buyer, `select public.request_refund($1, 'remedy')`, [fresh]), 'refund_requested');
  await db.close();
});

test('Publishing requires a passing server-side file verification of the current asset', async () => {
  const { db, as, operator } = await fixture();
  const staff = await operator();
  // A new file version (the fixture's first one is already verified) must be verified before publishing.
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    select id, 'test/synthetic-v2.pdf', 10, $1, 'v2' from public.products where slug = 'test-workbook' returning id`, [digest])).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1 where slug = 'test-workbook'`, [asset]);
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
  // product_languages (migration 14) is public catalog vocabulary, like category names.
  assert.deepEqual(grants.filter((entry) => entry.startsWith('anon:')), ['anon:consent_documents:SELECT', 'anon:product_categories:SELECT', 'anon:product_languages:SELECT', 'anon:products:SELECT']);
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
  const numeric = ['tables', 'tables_without_rls', 'functions', 'studio_tables', 'api_privileges_on_studio_tables', 'checkout_tables',
    'api_privileges_on_payment_accounts', 'old_checkout_signatures', 'starting_categories', 'products_without_category', 'api_privileges_on_product_requests',
    'api_privileges_on_seller_settings', 'languages'];
  assert.deepEqual({ ...row, ...Object.fromEntries(numeric.map((key) => [key, Number(row[key])])) }, {
    tables: 12, tables_without_rls: 0, bucket_public: false, functions: 19, anon_reads_orders: false,
    authenticated_writes_orders: false, service_role_inserts_verifications: true, definer_reads_auth_sessions: true,
    studio_tables: 4, definer_reads_mfa_factors: true, authenticated_registers_mfa: false, service_role_registers_mfa: true,
    anon_reads_studio_state: false, authenticated_records_attempts: false, anon_records_attempts: false,
    service_role_records_attempts: true, api_privileges_on_studio_tables: 0, authenticated_renames_factors: true,
    anon_renames_factors: false, authenticated_reads_metrics: true, anon_reads_metrics: false, metrics_security_invoker: true,
    authenticated_begins_replacement: false, service_role_begins_replacement: true, authenticated_revokes_replaced: true,
    anon_revokes_replaced: false, checkout_tables: 4, api_privileges_on_payment_accounts: 0, anon_reads_order_payments: false,
    old_checkout_signatures: 0, anon_reads_catalog_sale: true, anon_places_orders: false, authenticated_places_orders: true,
    authenticated_lists_accounts: true, anon_lists_accounts: false, service_role_lists_accounts: false,
    authenticated_confirms_payment: true, authenticated_creates_products: true, anon_creates_products: false, covers_bucket_public: true,
    starting_categories: 3, products_without_category: 0, anon_reads_categories: true, anon_writes_categories: false,
    api_privileges_on_product_requests: 0, authenticated_saves_categories: true, anon_saves_categories: false, authenticated_updates_products: true, issues_without_month: 0,
    authenticated_claims_notifications: false, service_role_claims_notifications: true, authenticated_requeues_notifications: true,
    anon_requeues_notifications: false, authenticated_writes_outbox: false,
    anon_reads_seller_info: true, anon_reads_seller_settings: false, authenticated_saves_seller: true, anon_saves_seller: false,
    api_privileges_on_seller_settings: 0,
    authenticated_saves_notice_drafts: true, anon_saves_notice_drafts: false, authenticated_activates_notices: true,
    anon_activates_notices: false, service_role_activates_notices: false,
    orders_have_deadline: true, authenticated_cancels_unpaid: true, anon_cancels_unpaid: false,
    authenticated_records_late_deposits: true, anon_reads_payment_reviews: false,
    authenticated_runs_expiry: false, service_role_runs_expiry: false,
    catalog_sale_has_series: true, authenticated_sets_series: true, anon_sets_series: false,
    authenticated_prices_series: true, anon_prices_series: false,
    batches_have_rls: true, authenticated_writes_batches: false, anon_reads_batches: false,
    authenticated_publishes_selected: true, anon_publishes_selected: false,
    authenticated_sets_statuses: true, anon_sets_statuses: false,
    languages: 6, anon_reads_languages: true, anon_writes_languages: false, authenticated_sets_language: true, anon_sets_language: false,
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
  await fails(as(google(reader), `select public.place_order('bimoji-monthly-01', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_PRODUCT_UNAVAILABLE');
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

test('Draft SQL: free-workbook page-image bucket is public, JPEG-only, small per file; the PDF bucket is unchanged', async () => {
  const { db } = await fixture();
  const pdfBucket = readFileSync(join(root, 'supabase/drafts/free_workbook_bucket.sql'), 'utf8');
  const draft = readFileSync(join(root, 'supabase/drafts/free_workbook_pages_bucket.sql'), 'utf8');
  await db.exec(pdfBucket);
  await db.exec(draft);
  await db.exec(draft);
  const buckets = (await db.query<{ id: string; public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
    `select id, public, file_size_limit, allowed_mime_types from storage.buckets where id in ('free-workbooks', 'free-workbook-pages') order by id`)).rows;
  assert.deepEqual(buckets.map((b) => [b.id, b.public, Number(b.file_size_limit), b.allowed_mime_types]), [
    ['free-workbook-pages', true, 2097152, ['image/jpeg']],
    ['free-workbooks', true, 26214400, ['application/pdf']],
  ]);
  assert.equal((await db.query<{ public: boolean }>(`select public from storage.buckets where id = 'paid-workbooks'`)).rows[0].public, false);
  await db.close();
});

// ---------------------------------------------------------------------------
// Studio MFA (aal2), enrolment window, throttle and audit (migration 20261213000000)
// ---------------------------------------------------------------------------

test('STUDIO-01: operator access needs grant + aal2 session verified through the app; aal1, unregistered and stale sessions are refused', async () => {
  const { db, as, one, service, verifiedSession, operator, adminFactor } = await fixture();
  const id = await one<string>(google(reader), `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]);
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
  await fails(as(aal1, `select public.confirm_payment($1, 'x', 1234)`, [id]), 'CN_ADMIN_REQUIRED');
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
  await as(staff, `select public.confirm_payment($1, 'bank-ref-studio', 1234)`, [id]);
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
  // Operator notifications (migration 8): claim and outcome are secret-key only; requeue needs an operator session.
  for (const fn of ['public.operator_notification_claim(uuid)', 'public.operator_notification_finish(uuid, integer, text, text)']) {
    for (const role of ['anon', 'authenticated']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
    assert.equal(await can('service_role', fn), true, `service_role ${fn}`);
  }
  assert.equal(await can('anon', 'public.studio_notification_requeue(uuid)'), false);
  assert.equal(await can('authenticated', 'public.studio_notification_requeue(uuid)'), true);
  assert.equal(await can('service_role', 'public.studio_notification_requeue(uuid)'), false);
  for (const role of ['anon', 'authenticated']) assert.equal(await can(role, 'private.notification_lease()'), false, `${role} lease`);
  // Seller details (migration 9): the display read is public; the Studio read and save need an operator session.
  for (const role of ['anon', 'authenticated']) assert.equal(await can(role, 'public.seller_info()'), true, `${role} seller_info`);
  for (const fn of ['public.studio_seller_settings()', 'public.studio_seller_settings_save(jsonb, integer)']) {
    assert.equal(await can('anon', fn), false, `anon ${fn}`);
    assert.equal(await can('authenticated', fn), true, `authenticated ${fn}`);
    assert.equal(await can('service_role', fn), false, `service_role ${fn}`);
  }
  for (const fn of ['private.seller_keys()', 'private.seller_field_valid(text, text)']) {
    for (const role of ['anon', 'authenticated']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
  }
  for (const p of ['insert', 'update', 'delete']) {
    for (const role of ['anon', 'authenticated']) {
      assert.equal((await db.query<{ ok: boolean }>(`select has_table_privilege($1, 'public.notification_outbox', $2) as ok`, [role, p])).rows[0].ok, false, `${role} ${p} outbox`);
    }
  }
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
    // Cancelled rows carry how they were cancelled (migration 11: orders_cancel_recorded).
    const id = (await db.query<{ id: string }>(`insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw, status, created_at, paid_at, refund_requested_at, cancel_reason, cancelled_at)
      values ($1, $2, $3, 'Synthetic test workbook', $4, $5, $6::timestamp at time zone 'Asia/Seoul', $7::timestamp at time zone 'Asia/Seoul', $8::timestamp at time zone 'Asia/Seoul',
        case when $5 = 'cancelled' then 'customer' end, case when $5 = 'cancelled' then $6::timestamp at time zone 'Asia/Seoul' end) returning id`,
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
  assert.equal(workbook.asset_check.ok, true); // the fixture's file version passed verification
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
  await assert.rejects(db.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')), /studio_replacement_begin|product_categories/); // verify.sql needs migrations 6 and 7
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261216')) await db.exec(sql);
  assert.deepEqual((await db.query(check)).rows, expected);
  await db.close();
});

// ---------------------------------------------------------------------------
// Bank-transfer checkout (migration 20261217000000). Every account below is synthetic.
// ---------------------------------------------------------------------------

const place = (slug: string, account: string, price: number | null, depositor = PAYER) =>
  `select public.place_order('${slug}', '${BUY}', '${account}', '${depositor}', ${price ?? 'null'})`;

test('CHECKOUT-01: payment accounts are operator-only, start inactive, audit no details, archive instead of delete', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  // The table has no API privilege at all; the functions re-check full Studio authorization.
  await fails(as(google(reader), `select * from private.payment_accounts`), 'permission denied');
  await fails(as(null, `select * from public.studio_payment_accounts()`), 'permission denied');
  await fails(as(google(reader), `select * from public.studio_payment_accounts()`), 'CN_ADMIN_REQUIRED');
  await fails(as(google(admin), `select * from public.studio_payment_accounts()`), 'CN_ADMIN_REQUIRED'); // granted, aal1
  await fails(as(google(reader), `select public.studio_payment_account_save(null, 'Synthetic Bank B', '111-1111-1111', 'Synthetic Payee B')`), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.studio_payment_account_save(null, 'Synthetic Bank B', 'not-a-number', 'Synthetic Payee B')`), 'CN_ACCOUNT_INVALID');
  await fails(as(staff, `select public.studio_payment_account_save(null, '', '111-1111-1111', 'Synthetic Payee B')`), 'CN_ACCOUNT_INVALID');

  const added = await one<string>(staff, `select public.studio_payment_account_save(null, ' Synthetic Bank B ', '111 1111-1111', 'Synthetic Payee B')`);
  let list = await as<{ id: string; bank_name: string; account_number: string; status: string; sort_order: number }>(staff, `select * from public.studio_payment_accounts()`);
  assert.deepEqual(list.map((row) => [row.id, row.status, row.sort_order]), [[ACCOUNT, 'active', 1], [added, 'inactive', 2]]);
  assert.deepEqual([list[1].bank_name, list[1].account_number], ['Synthetic Bank B', '1111111-1111']);
  // Customers see bank names of active accounts only, never numbers or payees.
  assert.deepEqual(await as(google(reader), `select * from public.checkout_payment_accounts()`), [{ id: ACCOUNT, bank_name: 'Synthetic Bank' }]);
  assert.deepEqual(await as(null, `select * from public.checkout_payment_accounts()`), [{ id: ACCOUNT, bank_name: 'Synthetic Bank' }]);

  await as(staff, `select public.studio_payment_account_set_status($1, 'active')`, [added]);
  await as(staff, `select public.studio_payment_account_move($1, -1)`, [added]);
  await as(staff, `select public.studio_payment_account_move($1, -1)`, [added]); // already first: no change
  assert.deepEqual((await as<{ id: string }>(null, `select * from public.checkout_payment_accounts()`)).map((row) => row.id), [added, ACCOUNT]);
  await as(staff, `select public.studio_payment_account_save($1, 'Synthetic Bank B', '222-2222-2222', 'Synthetic Payee C')`, [added]);

  // Audit rows name the account and the changed fields, never the bank, number or payee.
  const audit = (await db.query<{ kind: string; detail: Record<string, unknown> }>(`select kind, detail from public.audit_events where kind like 'payment_account_%' order by id`)).rows;
  assert.deepEqual(audit.map((row) => row.kind), ['payment_account_created', 'payment_account_status', 'payment_account_reordered', 'payment_account_updated']);
  assert.deepEqual(audit[3].detail, { account: added, fields: ['account_number', 'account_holder'] });
  const text = JSON.stringify(audit);
  for (const secret of ['Synthetic Bank', '1111', '2222', 'Synthetic Payee']) assert.ok(!text.includes(secret), `audit leaks ${secret}`);

  // Delete: refused while active or once any order used the account; archive is final.
  await fails(as(staff, `select public.studio_payment_account_delete($1)`, [added]), 'CN_ACCOUNT_ACTIVE');
  await one(google(reader), place('test-workbook', ACCOUNT, 1234));
  await as(staff, `select public.studio_payment_account_set_status($1, 'inactive')`, [ACCOUNT]);
  await fails(as(staff, `select public.studio_payment_account_delete($1)`, [ACCOUNT]), 'CN_ACCOUNT_REFERENCED');
  await as(staff, `select public.studio_payment_account_set_status($1, 'archived')`, [ACCOUNT]);
  await fails(as(staff, `select public.studio_payment_account_set_status($1, 'active')`, [ACCOUNT]), 'CN_ACCOUNT_ARCHIVED');
  await fails(as(staff, `select public.studio_payment_account_save($1, 'x', '333-3333-3333', 'y')`, [ACCOUNT]), 'CN_ACCOUNT_ARCHIVED');
  await fails(db.query(`delete from private.payment_accounts where id = $1`, [ACCOUNT]), 'order_payments');
  // An unused inactive account can be deleted.
  const unused = await one<string>(staff, `select public.studio_payment_account_save(null, 'Synthetic Bank D', '444-4444-4444', 'Synthetic Payee D')`);
  await as(staff, `select public.studio_payment_account_delete($1)`, [unused]);
  list = await as(staff, `select * from public.studio_payment_accounts()`);
  assert.deepEqual(list.map((row) => [row.id, row.status]), [[added, 'active'], [ACCOUNT, 'archived']]);
  await db.close();
});

test('CHECKOUT-02: one readiness rule; price alone never opens sales; no active account blocks orders clearly', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const sale = async () => (await as<Record<string, unknown>>(null, `select * from public.catalog_sale()`));
  const base = { slug: 'test-workbook', title: 'Synthetic test workbook', description: 'TEST ONLY description', cover_path: '/covers/test.jpg', sort_order: 1000, price_krw: 1234,
    category: 'handwriting', category_name: '손글씨 교재', duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null,
    colour: null, issue_year: null, issue_month: null, series: null };
  const reorder = (rows: Record<string, unknown>[]) => rows.map(({ slug, title, description, cover_path, sort_order, price_krw, orderable, reason, ...rest }) =>
    ({ slug, title, description, cover_path, sort_order, price_krw, ...rest, orderable, reason }));
  assert.deepEqual(reorder(await sale()), [{ ...base, orderable: true, reason: null }]);
  // A published product with a price but an unverified new file is shown as not orderable.
  const v2 = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    select id, 'test/v2.pdf', 10, $1, 'v2' from public.products where slug = 'test-workbook' returning id`, [digest])).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1 where slug = 'test-workbook'`, [v2]);
  assert.deepEqual(reorder(await sale()), [{ ...base, orderable: false, reason: 'file_unverified' }]);
  await fails(as(google(reader), place('test-workbook', ACCOUNT, 1234)), 'CN_PRODUCT_UNAVAILABLE');
  await db.query(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [v2]);
  // No download notice → not orderable (a buyer could never download).
  await db.query(`update public.consent_documents set status = 'retired' where id = $1`, [GET]);
  assert.equal((await sale())[0].reason, 'no_download_notice');
  // Publishing needs both notices too (and stays possible without an active account: catalog_sale gates that).
  await as(staff, `select public.set_product_status('test-workbook', 'draft')`);
  await fails(as(staff, `select public.set_product_status('test-workbook', 'published')`), 'CN_NOTICE_REQUIRED');
  await fails(as(google(reader), place('test-workbook', ACCOUNT, 1234)), 'CN_PRODUCT_UNAVAILABLE');
  await db.query(`insert into public.consent_documents (id, kind, title, body, status, approval_note) values
    ('test-download-v2', 'download', 'Synthetic download notice 2', 'TEST ONLY download text 2', 'active', 'test fixture')`);
  await as(staff, `select public.set_product_status('test-workbook', 'published')`);
  // Drafts with a price stay invisible and unorderable.
  await as(staff, `select public.studio_set_product_price('test-draft', 1500)`);
  assert.deepEqual((await sale()).map((row) => row.slug), ['test-workbook']);
  await fails(as(google(reader), place('test-draft', ACCOUNT, 1500)), 'CN_PRODUCT_UNAVAILABLE');
  // No active account: every product shows why, and ordering is refused with a clear code.
  await as(staff, `select public.studio_payment_account_set_status($1, 'inactive')`, [ACCOUNT]);
  assert.deepEqual(await sale(), [{ ...base, orderable: false, reason: 'no_payment_account' }]);
  assert.deepEqual(await as(null, `select * from public.checkout_payment_accounts()`), []);
  await fails(as(google(reader), place('test-workbook', ACCOUNT, 1234)), 'CN_NO_PAYMENT_ACCOUNT');
  // Another account active, but the chosen one is not: the customer must choose again.
  const spare = await one<string>(staff, `select public.studio_payment_account_save(null, 'Synthetic Bank E', '555-5555-5555', 'Synthetic Payee E')`);
  await as(staff, `select public.studio_payment_account_set_status($1, 'active')`, [spare]);
  await fails(as(google(reader), place('test-workbook', ACCOUNT, 1234)), 'CN_ACCOUNT_UNAVAILABLE');
  await fails(as(google(reader), place('test-workbook', randomUUID(), 1234)), 'CN_ACCOUNT_UNAVAILABLE');
  assert.ok(await one(google(reader), place('test-workbook', spare, 1234)));
  // Price edits: operator-only, whole won within bounds, audited with from/to.
  await fails(as(google(reader), `select public.studio_set_product_price('test-workbook', 1)`), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.studio_set_product_price('test-workbook', 0)`), 'CN_PRICE_INVALID');
  await fails(as(staff, `select public.studio_set_product_price('missing', 1000)`), 'CN_PRODUCT_NOT_FOUND');
  assert.deepEqual((await db.query(`select detail from public.audit_events where kind = 'product_price' order by id`)).rows,
    [{ detail: { slug: 'test-draft', from: null, to: 1500 } }]);
  await db.close();
});

test('CHECKOUT-03: server price, depositor, snapshots that survive title/price/account edits, and owner-only instructions', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const me = google(reader);
  // Tampered or stale prices are refused, never charged.
  await fails(as(me, place('test-workbook', ACCOUNT, 1)), 'CN_PRICE_CHANGED');
  await fails(as(me, place('test-workbook', ACCOUNT, null)), 'CN_PRICE_CHANGED');
  await fails(as(me, place('test-workbook', ACCOUNT, 1234, '  ')), 'CN_DEPOSITOR_REQUIRED');
  await fails(as(me, place('test-workbook', ACCOUNT, 1234, 'x'.repeat(41))), 'CN_DEPOSITOR_REQUIRED');
  const id = await one<string>(me, place('test-workbook', ACCOUNT, 1234));
  const snapshot = `select o.title_snapshot, o.price_krw, p.account_id, p.bank_name, p.account_number, p.account_holder, p.amount_krw, p.depositor_name
    from public.orders o join public.order_payments p on p.order_id = o.id where o.id = $1`;
  const before = await as(me, snapshot, [id]);
  assert.deepEqual(before, [{ title_snapshot: 'Synthetic test workbook', price_krw: 1234, account_id: ACCOUNT, bank_name: 'Synthetic Bank',
    account_number: '000-0000-0000', account_holder: 'Synthetic Payee', amount_krw: 1234, depositor_name: PAYER }]);
  // Others never see the instructions; anonymous visitors cannot read the table at all.
  assert.deepEqual(await as(google(other), `select order_id from public.order_payments`), []);
  await fails(as(null, `select * from public.order_payments`), 'permission denied');
  await fails(as(me, `update public.order_payments set amount_krw = 1`), 'permission denied');
  await fails(db.query(`update public.order_payments set amount_krw = 1`), 'CN_IMMUTABLE');
  // A repeated submission (double click, back button, new price) returns the original order and snapshot.
  await as(staff, `select public.studio_set_product_price('test-workbook', 2000)`);
  await db.query(`update public.products set title = 'Synthetic renamed workbook' where slug = 'test-workbook'`);
  assert.equal(await one(me, place('test-workbook', ACCOUNT, 2000, 'Another Payer')), id);
  await as(staff, `select public.studio_payment_account_save($1, 'Synthetic Bank Renamed', '999-9999-9999', 'Synthetic Payee Renamed')`, [ACCOUNT]);
  await as(staff, `select public.studio_payment_account_set_status($1, 'inactive')`, [ACCOUNT]);
  await as(staff, `select public.studio_payment_account_set_status($1, 'archived')`, [ACCOUNT]);
  assert.deepEqual(await as(me, snapshot, [id]), before);
  assert.equal((await as(me, `select count(*)::int as n from public.order_payments`))[0].n, 1);
  // Operators see every order's instructions (full Studio auth).
  assert.equal((await as(staff, `select order_id from public.order_payments`)).length, 1);

  // “입금했습니다”: recorded once; never confirms payment or unlocks downloads.
  await fails(as(google(other), `select public.report_transfer($1)`, [id]), 'CN_ORDER_NOT_FOUND');
  const reported = await one<Date>(me, `select public.report_transfer($1)`, [id]);
  assert.deepEqual(await one(me, `select public.report_transfer($1)`, [id]), reported);
  assert.equal(await one(me, `select status from public.orders where id = $1`, [id]), 'awaiting_payment');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from public.audit_events where kind = 'transfer_reported'`)).rows[0].n, 1);

  // Confirmation needs the deposited amount to equal the order amount (the snapshot, not today's price).
  await fails(as(staff, `select public.confirm_payment($1, 'bank-ref-x', 2000)`, [id]), 'CN_AMOUNT_MISMATCH');
  await fails(as(staff, `select public.confirm_payment($1, 'bank-ref-x', null)`, [id]), 'CN_AMOUNT_MISMATCH');
  await fails(as(google(admin), `select public.confirm_payment($1, 'bank-ref-x', 1234)`, [id]), 'CN_ADMIN_REQUIRED');
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-x', 1234)`, [id]), 'confirmed');
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-x', 1234)`, [id]), 'already_confirmed');
  await fails(as(me, `select public.report_transfer($1)`, [id]), 'CN_NOT_AWAITING_PAYMENT');
  assert.deepEqual((await db.query(`select amount_krw from public.payment_confirmations where order_id = $1`, [id])).rows, [{ amount_krw: 1234 }]);
  assert.ok(await one(me, `select public.issue_download($1, $2)`, [id, GET]));

  // Cancelled orders can never be confirmed; a new order after cancelling uses today's price and account.
  const theirs = google(other);
  const spare = await one<string>(staff, `select public.studio_payment_account_save(null, 'Synthetic Bank F', '666-6666-6666', 'Synthetic Payee F')`);
  await as(staff, `select public.studio_payment_account_set_status($1, 'active')`, [spare]);
  const second = await one<string>(theirs, place('test-workbook', spare, 2000));
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [second]), 'cancelled');
  await fails(as(staff, `select public.confirm_payment($1, 'bank-ref-y', 2000)`, [second]), 'CN_NOT_AWAITING_PAYMENT');
  const third = await one<string>(theirs, place('test-workbook', spare, 2000));
  assert.notEqual(third, second);
  assert.deepEqual(await as(theirs, `select amount_krw, bank_name from public.order_payments where order_id = $1`, [third]), [{ amount_krw: 2000, bank_name: 'Synthetic Bank F' }]);
  await db.close();
});

test('Draft SQL: pricing sets 12 titles at KRW 1,500 and keeps every issue a draft that cannot be ordered', async () => {
  const { db, as } = await fixture();
  await db.exec(readFileSync(join(root, 'supabase/drafts/monthly_products_draft.sql'), 'utf8'));
  const pricing = readFileSync(join(root, 'supabase/drafts/monthly_products_pricing.sql'), 'utf8');
  await db.exec(pricing);
  await db.exec(pricing); // idempotent
  const rows = (await db.query<{ slug: string; title: string; status: string; price_krw: number }>(
    `select slug, title, status, price_krw from public.products where slug like 'bimoji-monthly-%' order by slug`)).rows;
  assert.deepEqual(rows.map(({ slug, title }) => ({ slug, title })), issues.map(({ slug, title }) => ({ slug, title })));
  assert.ok(rows.every((row) => row.status === 'draft' && row.price_krw === 1500));
  const fields = (await db.query<{ slug: string; description: string; cover_path: string; sort_order: number; issue_month: number; issue_year: number | null }>(
    `select slug, description, cover_path, sort_order, issue_month, issue_year from public.products where slug like 'bimoji-monthly-%' order by slug`)).rows;
  assert.deepEqual(fields.map(({ cover_path, sort_order, issue_month, issue_year }) => [cover_path, sort_order, issue_month, issue_year]),
    issues.map((issue) => [issue.cover, issue.month, issue.month, null]));
  assert.ok(fields.every((row) => row.description === issueSummary));
  assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from public.audit_events where kind = 'product_price_bulk'`)).rows[0].n, 1);
  assert.deepEqual((await as<{ slug: string }>(null, `select slug from public.catalog_sale()`)).map((row) => row.slug), ['test-workbook']);
  await fails(as(google(reader), place('bimoji-monthly-01', ACCOUNT, 1500)), 'CN_PRODUCT_UNAVAILABLE');
  await db.close();
});

test('supabase/checks/checkout_state.sql tells "not applied" from "applied" for migration 7', async () => {
  const state = readFileSync(join(root, 'supabase/checks/checkout_state.sql'), 'utf8');
  const read = async (db: PGlite) => {
    const [row] = (await db.query<Record<string, unknown>>(state)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261217000000') await before.exec(sql);
  assert.deepEqual(await read(before), [false, 0, 0, 2, false]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261217000000')) await before.exec(sql);
  assert.deepEqual(await read(before), [true, 4, 23, 0, true]);
  await before.close();
});

test('NOTIFY-01: a transfer notice queues one operator notification; claim, outcome and retry are server- or operator-only', async () => {
  const { db, as, one, service, operator } = await fixture();
  const staff = await operator();
  const me = google(reader);
  const id = await one<string>(me, place('test-workbook', ACCOUNT, 1234));
  const outbox = async (order = id) => (await db.query<Record<string, unknown>>(
    `select state, attempts, last_error, lease_until is not null as leased, accepted_at is not null as accepted from public.notification_outbox where order_id = $1 and kind = 'transfer_reported'`, [order])).rows;
  const claim = (order = id) => service<Record<string, unknown>>(`select * from public.operator_notification_claim($1)`, [order]);
  const finish = async (attempt: number, outcome: string, error: string | null = null, order = id) =>
    (await service<{ ok: boolean }>(`select public.operator_notification_finish($1, $2, $3, $4) as ok`, [order, attempt, outcome, error]))[0].ok;

  // Nothing is queued before the notice; repeated presses queue exactly one row.
  assert.deepEqual(await outbox(), []);
  const reported = await one<Date>(me, `select public.report_transfer($1)`, [id]);
  assert.deepEqual(await one(me, `select public.report_transfer($1)`, [id]), reported);
  assert.deepEqual(await outbox(), [{ state: 'queued', attempts: 0, last_error: null, leased: false, accepted: false }]);
  // Customers cannot see it or write it; API roles cannot claim, finish or requeue for others.
  assert.deepEqual(await as(me, `select * from public.notification_outbox`), []);
  await fails(as(me, `update public.notification_outbox set state = 'provider_accepted'`), 'permission denied');
  await fails(as(me, `insert into public.notification_outbox (order_id, kind) values ($1, 'library_ready')`, [id]), 'permission denied');
  for (const who of [me, staff, null]) {
    await fails(as(who, `select * from public.operator_notification_claim($1)`, [id]), 'permission denied');
    await fails(as(who, `select public.operator_notification_finish($1, 1, 'accepted', null)`, [id]), 'permission denied');
  }
  await fails(as(null, `select public.studio_notification_requeue($1)`, [id]), 'permission denied');
  await fails(as(me, `select public.studio_notification_requeue($1)`, [id]), 'CN_ADMIN_REQUIRED');
  await fails(as(google(admin), `select public.studio_notification_requeue($1)`, [id]), 'CN_ADMIN_REQUIRED'); // granted, but not aal2
  assert.equal((await as(staff, `select state from public.notification_outbox`)).length, 1); // operators read the state

  // One claim wins; the payload is the order reference, title snapshot and amount only.
  const [first] = await claim();
  assert.deepEqual(Object.keys(first).sort(), ['amount_krw', 'attempt', 'order_number', 'title']);
  assert.equal(first.attempt, 1);
  assert.equal(first.title, 'Synthetic test workbook');
  assert.equal(first.amount_krw, 1234);
  assert.match(String(first.order_number), /^CN-\d{6}-[0-9A-F]{8}$/);
  assert.deepEqual(await claim(), []);
  assert.deepEqual(await outbox(), [{ state: 'attempted', attempts: 1, last_error: null, leased: true, accepted: false }]);
  await fails(as(staff, `select public.studio_notification_requeue($1)`, [id]), 'CN_NOTIFICATION_BUSY');

  // Outcomes apply to the current attempt only; error text is reduced to a short code.
  await fails(service(`select public.operator_notification_finish($1, 1, 'delivered', null)`, [id]), 'CN_INVALID_STATUS');
  assert.equal(await finish(2, 'accepted'), false);
  assert.equal(await finish(1, 'failed', 'timeout'), true);
  assert.equal(await finish(1, 'accepted'), false); // already finished
  assert.deepEqual(await outbox(), [{ state: 'failed', attempts: 1, last_error: 'timeout', leased: false, accepted: false }]);
  // The customer's notice is untouched by delivery problems.
  assert.deepEqual(await one(me, `select transfer_reported_at from public.orders where id = $1`, [id]), reported);
  assert.equal(await one(me, `select status from public.orders where id = $1`, [id]), 'awaiting_payment');

  // Operator retry: requeue, then the server claims attempt 2. A stale lease (outcome unknown) is retryable.
  assert.equal(await one(staff, `select public.studio_notification_requeue($1)`, [id]), 'queued');
  assert.equal(await one(staff, `select public.studio_notification_requeue($1)`, [id]), 'queued'); // queued stays queued, no new audit
  assert.equal((await claim())[0].attempt, 2);
  await db.query(`update public.notification_outbox set lease_until = now() - interval '1 second' where order_id = $1`, [id]);
  assert.equal(await one(staff, `select public.studio_notification_requeue($1)`, [id]), 'queued');
  assert.equal(await finish(2, 'accepted'), false); // the stale attempt cannot overwrite the new state
  assert.equal((await claim())[0].attempt, 3);
  assert.equal(await finish(3, 'failed', `Bad Request: chat 100000001 not found`), true);
  assert.equal((await outbox())[0].last_error, 'unknown');
  await as(staff, `select public.studio_notification_requeue($1)`, [id]);
  assert.equal((await claim())[0].attempt, 4);
  assert.equal(await finish(4, 'accepted'), true);
  assert.deepEqual(await outbox(), [{ state: 'provider_accepted', attempts: 4, last_error: null, leased: false, accepted: true }]);
  await fails(as(staff, `select public.studio_notification_requeue($1)`, [id]), 'CN_NOTIFICATION_SENT');
  assert.deepEqual(await claim(), []);
  // The outbox never approves anything: payment confirmation stays a separate operator step.
  assert.equal(await one(me, `select status from public.orders where id = $1`, [id]), 'awaiting_payment');

  // An order confirmed before its notification is claimed is not announced; retry is refused.
  const theirs = google(other);
  const second = await one<string>(theirs, place('test-workbook', ACCOUNT, 1234));
  await fails(as(staff, `select public.studio_notification_requeue($1)`, [second]), 'CN_NOTIFICATION_NOT_FOUND');
  await as(theirs, `select public.report_transfer($1)`, [second]);
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-n', 1234)`, [second]), 'confirmed');
  assert.deepEqual(await claim(second), []);
  assert.deepEqual(await outbox(second), [{ state: 'failed', attempts: 0, last_error: 'order_not_awaiting', leased: false, accepted: false }]);
  await fails(as(staff, `select public.studio_notification_requeue($1)`, [second]), 'CN_NOT_AWAITING_PAYMENT');
  await fails(as(staff, `select public.studio_notification_requeue($1)`, [randomUUID()]), 'CN_ORDER_NOT_FOUND');

  // Audit: outcome and retry rows carry attempt numbers and codes only.
  const audit = (await db.query<{ kind: string; actor: string | null; detail: Record<string, unknown> }>(
    `select kind, actor, detail from public.audit_events where kind like 'operator_notification_%' order by id`)).rows;
  assert.deepEqual(audit.map((row) => row.kind), ['operator_notification_failed', 'operator_notification_requeued', 'operator_notification_requeued',
    'operator_notification_failed', 'operator_notification_requeued', 'operator_notification_accepted']);
  assert.deepEqual(audit[0], { kind: 'operator_notification_failed', actor: null, detail: { attempt: 1, error: 'timeout' } });
  assert.deepEqual(audit[1], { kind: 'operator_notification_requeued', actor: admin, detail: { from: 'failed', attempts: 1 } });
  assert.deepEqual(audit[2].detail, { from: 'attempted', attempts: 2 });
  assert.doesNotMatch(JSON.stringify(audit), /Payer|Synthetic Bank|000-0000|example\.test|100000001/);
  await db.close();
});

test('supabase/checks/operator_notifications_state.sql tells "not applied" from "applied" for migration 8', async () => {
  const state = readFileSync(join(root, 'supabase/checks/operator_notifications_state.sql'), 'utf8');
  const read = async (db: PGlite) => {
    const [row] = (await db.query<Record<string, unknown>>(state)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261218000000') await before.exec(sql);
  assert.deepEqual(await read(before), [false, 0, 0, false, false, false]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261218000000')) await before.exec(sql);
  assert.deepEqual(await read(before), [true, 6, 3, true, false, true]);
  await before.close();
});

test('PRODUCT-01: Studio registers draft products with allocated URLs; files and covers stay in the product folder; publishing waits for everything', async () => {
  const { db, as, one, operator, service } = await fixture();
  const staff = await operator();
  const create = (request: string, category = 'handwriting', title = 'Synthetic new workbook', price: number | null = 2500,
    description: string | null = 'TEST ONLY new description', order = 5, details = '{}') =>
    `select public.studio_create_product('${request}', '${category}', '${title}', ${description === null ? 'null' : `'${description}'`}, ${price ?? 'null'}, ${order}, '${details}'::jsonb)`;
  const made = async (sql: string) => (await one<{ id: string; slug: string; replayed: boolean }>(staff, sql));
  await fails(as(google(reader), create(randomUUID())), 'CN_ADMIN_REQUIRED');
  await fails(as(google(admin), create(randomUUID())), 'CN_ADMIN_REQUIRED');
  await fails(as(null, create(randomUUID())), 'permission denied');
  await fails(as(staff, create(randomUUID(), 'handwriting', ' ')), 'CN_PRODUCT_FIELDS');
  await fails(as(staff, create(randomUUID(), 'handwriting', 'x', 0)), 'CN_PRICE_INVALID');
  await fails(as(staff, create(randomUUID(), 'nosuch')), 'CN_CATEGORY_NOT_FOUND');
  // Failed attempts allocate nothing (their transaction rolled back).
  const request = randomUUID();
  const first = await made(create(request));
  assert.deepEqual([first.slug, first.replayed], ['handwriting-000001', false]);
  const id = first.id;
  // The same request again (a retried bulk row, a double submit): same product, same URL, no new number.
  assert.deepEqual(await made(create(request, 'diary', 'different')), { id, slug: 'handwriting-000001', replayed: true });
  assert.equal((await made(create(randomUUID()))).slug, 'handwriting-000002');
  assert.equal(Number((await db.query<{ n: string }>(`select count(*) as n from public.products where slug like 'handwriting-%'`)).rows[0].n), 2);
  const [row] = (await db.query(`select status, price_krw, description, cover_path, sort_order from public.products where id = $1`, [id])).rows;
  assert.deepEqual(row, { status: 'draft', price_krw: 2500, description: 'TEST ONLY new description', cover_path: null, sort_order: 5 });
  assert.deepEqual((await as<{ slug: string }>(null, `select slug from public.catalog_sale()`)).map((r) => r.slug), ['test-workbook']);
  const slug = first.slug;
  // Publishing is refused until cover, verified file and notices are all there.
  await fails(as(staff, `select public.set_product_status('${slug}', 'published')`), 'CN_PRODUCT_INCOMPLETE');
  await fails(as(staff, `select public.studio_set_product_cover('${slug}', $1)`, [`products/${randomUUID()}/cover.jpg`]), 'CN_COVER_INVALID');
  await fails(as(staff, `select public.studio_set_product_cover('${slug}', '../etc/passwd')`), 'CN_COVER_INVALID');
  await as(staff, `select public.studio_set_product_cover('${slug}', $1)`, [`products/${id}/cover.jpg`]);
  await fails(as(staff, `select public.set_product_status('${slug}', 'published')`), 'CN_PRODUCT_INCOMPLETE'); // no file yet
  const sha = 'c'.repeat(64);
  await fails(as(staff, `select public.studio_register_asset('${slug}', $1, 10, $2, null)`, [`products/${randomUUID()}/file.pdf`, sha]), 'CN_ASSET_INVALID');
  await fails(as(staff, `select public.studio_register_asset('${slug}', $1, 10, 'nothex', null)`, [`products/${id}/file.pdf`]), 'CN_ASSET_INVALID');
  const asset = await one<string>(staff, `select public.studio_register_asset('${slug}', $1, 10, $2, 'v1')`, [`products/${id}/file.pdf`, sha]);
  await fails(as(staff, `select public.studio_register_asset('${slug}', $1, 10, $2, 'v1')`, [`products/${id}/file.pdf`, sha]), 'CN_ASSET_INVALID');
  assert.equal((await db.query<{ current_asset_version_id: string }>(`select current_asset_version_id from public.products where id = $1`, [id])).rows[0].current_asset_version_id, asset);
  await fails(as(staff, `select public.set_product_status('${slug}', 'published')`), 'CN_ASSET_UNVERIFIED');
  await service(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, sha]);
  await as(staff, `select public.set_product_status('${slug}', 'published')`);
  const listed = await as<Record<string, unknown>>(null, `select * from public.catalog_sale()`);
  assert.deepEqual(listed.map((r) => [r.slug, r.sort_order, r.orderable, r.category]), [[slug, 5, true, 'handwriting'], ['test-workbook', 1000, true, 'handwriting']]);
  assert.equal(listed[0].cover_path, `products/${id}/cover.jpg`);
  // Edits: a published product keeps a description; titles and categories change, the URL does not.
  const update = (category: string, title: string, description: string | null, order: number, details = '{}') =>
    `select public.studio_update_product('${slug}', '${category}', '${title}', ${description === null ? 'null' : `'${description}'`}, ${order}, '${details}'::jsonb)`;
  await fails(as(staff, update('handwriting', 'Synthetic renamed', null, 5)), 'CN_PRODUCT_FIELDS');
  await fails(as(staff, update('font', 'Synthetic renamed', 'TEST ONLY', 5)), 'CN_CATEGORY_NOT_SELLABLE'); // published → never into fonts
  const diaryDetails = JSON.stringify({ duration_months: 12, dated: true, year_from: 2027, year_to: 2027, colour: 'synthetic green' });
  await fails(as(staff, update('handwriting', 'Synthetic renamed', 'TEST ONLY', 5, diaryDetails)), 'CN_DIARY_FIELDS');
  await as(staff, update('diary', 'Synthetic renamed', 'TEST ONLY new description', 7, diaryDetails));
  const [after] = (await db.query(`select slug, title, duration_months, dated, year_from, year_to, colour from public.products where id = $1`, [id])).rows;
  assert.deepEqual(after, { slug, title: 'Synthetic renamed', duration_months: 12, dated: true, year_from: 2027, year_to: 2027, colour: 'synthetic green' });
  await fails(db.query(`update public.products set slug = 'renamed' where id = $1`, [id]), 'CN_SLUG_IMMUTABLE');
  const audit = (await db.query<{ kind: string }>(`select kind from public.audit_events where kind like 'product_%' order by id`)).rows.map((r) => r.kind);
  assert.deepEqual(audit, ['product_created', 'product_created', 'product_cover', 'product_asset', 'product_status', 'product_updated']);
  await db.close();
});

test('DETAILS-01: product details are one validated jsonb object: month ranges, duration consistency, issue month/year by kind, monthly issues get a month and no year', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const create = (category: string, details: unknown) =>
    `select public.studio_create_product('${randomUUID()}', '${category}', 'Synthetic product', 'TEST ONLY', null, null, '${JSON.stringify(details)}'::jsonb)`;
  const made = async (category: string, details: unknown) => (await one<{ slug: string }>(staff, create(category, details))).slug;
  const row = async (slug: string) => (await db.query<Record<string, unknown>>(
    `select duration_months, dated, year_from, month_from, year_to, month_to, colour, issue_year, issue_month from public.products where slug = $1`, [slug])).rows[0];
  // The 12 monthly issues registered before migration 7 (as in production): month from their slug, never a year.
  const earlier = new PGlite();
  await earlier.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261217000000') await earlier.exec(sql);
  await earlier.exec(readFileSync(join(root, 'supabase/drafts/monthly_products_draft.sql'), 'utf8'));
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261217000000')) await earlier.exec(sql);
  const issues = (await earlier.query<{ slug: string; issue_month: number; issue_year: number | null; category: string }>(
    `select p.slug, p.issue_month, p.issue_year, c.code as category from public.products p join public.product_categories c on c.id = p.category_id
      where p.slug like 'bimoji-monthly-%' order by p.slug`)).rows;
  assert.equal(issues.length, 12);
  assert.ok(issues.every((issue, index) => issue.issue_month === index + 1 && issue.issue_year === null && issue.category === 'handwriting'));
  await earlier.close();
  // The documented filename conventions, as final values.
  const fiveYears = await made('diary', { dated: true, year_from: 2027, year_to: 2031, colour: 'sage' });
  assert.deepEqual(await row(fiveYears), { duration_months: null, dated: true, year_from: 2027, month_from: null, year_to: 2031, month_to: null, colour: 'sage', issue_year: null, issue_month: null });
  assert.equal((await row(await made('diary', { dated: false, duration_months: 60, colour: 'sage' }))).duration_months, 60);
  const half = await made('diary', { dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 6, duration_months: 6, colour: 'oatmeal' });
  assert.deepEqual([(await row(half)).month_from, (await row(half)).month_to], [1, 6]);
  assert.deepEqual([(await row(await made('handwriting', { issue_year: 2027, issue_month: 1 }))).issue_year], [2027]);
  const monthOnly = await made('handwriting', { issue_month: 1 });
  assert.deepEqual([(await row(monthOnly)).issue_year], [null]);
  // Duration agrees with the range: exactly with months; within 38–60 for a 2027–2031 year range.
  await fails(as(staff, create('diary', { dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 6, duration_months: 12 })), 'CN_DIARY_FIELDS');
  await fails(as(staff, create('diary', { dated: true, year_from: 2027, year_to: 2031, duration_months: 37 })), 'CN_DIARY_FIELDS');
  await fails(as(staff, create('diary', { dated: true, year_from: 2027, year_to: 2031, duration_months: 61 })), 'CN_DIARY_FIELDS');
  await made('diary', { dated: true, year_from: 2027, year_to: 2031, duration_months: 38 });
  // Months come in pairs, need an end year, stay in order and in range.
  for (const bad of [{ dated: true, year_from: 2027, year_to: 2027, month_from: 3 }, { dated: true, year_from: 2027, month_from: 1, month_to: 6 },
    { dated: true, year_from: 2027, year_to: 2027, month_from: 6, month_to: 1 }, { dated: true, year_from: 2027, year_to: 2027, month_from: 13, month_to: 1 },
    { dated: false, year_from: 2027, year_to: 2027, month_from: 1, month_to: 6 }, { month_from: 1, month_to: 2 }])
    await fails(as(staff, create('diary', bad)), 'CN_DIARY_FIELDS');
  // Issue fields: workbook kind only; a year needs a month.
  await fails(as(staff, create('handwriting', { issue_year: 2027 })), 'CN_ISSUE_FIELDS');
  await fails(as(staff, create('handwriting', { issue_month: 13 })), 'CN_ISSUE_FIELDS');
  await fails(as(staff, create('diary', { issue_month: 1 })), 'CN_ISSUE_FIELDS');
  await fails(as(staff, create('font', { issue_month: 1 })), 'CN_ISSUE_FIELDS');
  // Unknown keys, wrong types, fractions and non-objects are refused outright.
  for (const bad of [{ slug: 'diary-999999' }, { year_from: '2027', dated: true }, { dated: 'yes' }, { duration_months: 1.5 }, { duration_months: -1 }, [1]])
    await fails(as(staff, create('diary', bad)), 'CN_PRODUCT_FIELDS');
  // Direct writes are held to the same shape by table constraints and the category trigger.
  await fails(db.query(`update public.products set month_from = 1 where slug = $1`, [fiveYears]), 'products_years');
  await fails(db.query(`update public.products set issue_month = 1 where slug = $1`, [fiveYears]), 'CN_ISSUE_FIELDS');
  await fails(db.query(`update public.products set issue_year = 2027, issue_month = null where slug = $1`, [monthOnly]), 'products_issue');
  // The storefront exposes the details (published products only).
  const columns = (await db.query<{ column_name: string }>(`select unnest(array['month_from','month_to','issue_year','issue_month']) as column_name
    except select parameter_name from information_schema.parameters where specific_name like 'catalog_sale%' and parameter_mode = 'OUT'`)).rows;
  assert.deepEqual(columns, []);
  // Failed creations allocated nothing: numbers are consecutive over the successful ones only.
  assert.deepEqual((await db.query<{ slug: string }>(`select slug from public.products where slug like 'diary-%' order by slug`)).rows.map((r) => r.slug),
    ['diary-000001', 'diary-000002', 'diary-000003', 'diary-000004']);
  await db.close();
});

test('CATEGORY-01: categories in the database; per-category sequences never reuse or wrap; codes immutable once used; archive instead of delete; diaries and fonts', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const create = (category: string, details: object = {}, request = randomUUID()) =>
    `select public.studio_create_product('${request}', '${category}', 'Synthetic product', 'TEST ONLY', null, null, '${JSON.stringify(details)}'::jsonb)`;
  const slugOf = async (sql: string) => (await one<{ slug: string }>(staff, sql)).slug;
  // Starting categories, public read only.
  assert.deepEqual((await as<{ code: string }>(null, `select code from public.product_categories order by sort_order`)).map((r) => r.code), ['handwriting', 'diary', 'font']);
  await fails(as(null, `insert into public.product_categories (code, name, kind) values ('evil', 'x', 'diary')`), 'permission denied');
  await fails(as(google(reader), `select public.studio_category_save(null, 'sticker', '스티커', 'workbook')`), 'CN_ADMIN_REQUIRED');
  // Every existing product (the 12 issues and the fixture) became a handwriting workbook without changing its slug.
  assert.equal(Number((await db.query<{ n: string }>(`select count(*) as n from public.products p join public.product_categories c on c.id = p.category_id where c.code <> 'handwriting'`)).rows[0].n), 0);
  // Sequences are per category and six digits.
  assert.equal(await slugOf(create('diary')), 'diary-000001');
  assert.equal(await slugOf(create('diary')), 'diary-000002');
  assert.equal(await slugOf(create('handwriting')), 'handwriting-000001');
  // Never wrap at 999999: the number grows.
  await db.query(`update public.product_categories set next_number = 999999 where code = 'diary'`);
  assert.equal(await slugOf(create('diary')), 'diary-999999');
  assert.equal(await slugOf(create('diary')), 'diary-1000000');
  await fails(db.query(`update public.product_categories set next_number = 5 where code = 'diary'`), 'CN_CATEGORY_LOCKED');
  // A hand-registered collision is skipped (gap), never reused.
  await db.query(`insert into public.products (slug, title) values ('handwriting-000002', 'Synthetic manual')`);
  assert.equal(await slugOf(create('handwriting')), 'handwriting-000003');
  // Diary details: only on diaries; years need a dated diary; bounded.
  await fails(as(staff, create('handwriting', { duration_months: 12 })), 'CN_DIARY_FIELDS');
  await fails(as(staff, create('diary', { dated: false, year_from: 2027 })), 'CN_DIARY_FIELDS');
  await fails(as(staff, create('diary', { dated: true, year_from: 2027, year_to: 2026 })), 'CN_DIARY_FIELDS');
  await fails(as(staff, create('diary', { duration_months: 0 })), 'CN_DIARY_FIELDS');
  assert.match(await slugOf(create('diary', { duration_months: 6, dated: false, colour: 'synthetic beige' })), /^diary-\d{7}$/);
  // New categories: unique codes, validated.
  const sticker = await one<string>(staff, `select public.studio_category_save(null, 'sticker', '스티커', 'workbook')`);
  await fails(as(staff, `select public.studio_category_save(null, 'sticker', '다른 이름', 'workbook')`), 'CN_CATEGORY_TAKEN');
  await fails(as(staff, `select public.studio_category_save(null, 'Bad-Code', 'x', 'workbook')`), 'CN_CATEGORY_INVALID');
  await fails(as(staff, `select public.studio_category_save(null, 'okcode', 'x', 'bundle')`), 'CN_CATEGORY_INVALID');
  // Unused: code may still change; the starting three never change code.
  await as(staff, `select public.studio_category_save($1, 'stickers', '스티커', 'workbook')`, [sticker]);
  const diaryId = (await db.query<{ id: string }>(`select id from public.product_categories where code = 'diary'`)).rows[0].id;
  await fails(as(staff, `select public.studio_category_save($1, 'planner', '다이어리 PDF', 'diary')`, [diaryId]), 'CN_CATEGORY_LOCKED');
  await as(staff, `select public.studio_category_save($1, 'diary', '다이어리', 'diary')`, [diaryId]); // renaming is fine
  // Used: code and kind are locked, deletion refused; archive stops new products but keeps old URLs.
  const stickerSlug = await slugOf(create('stickers'));
  assert.equal(stickerSlug, 'stickers-000001');
  await fails(as(staff, `select public.studio_category_save($1, 'sticker', '스티커', 'workbook')`, [sticker]), 'CN_CATEGORY_LOCKED');
  await fails(as(staff, `select public.studio_category_save($1, 'stickers', '스티커', 'diary')`, [sticker]), 'CN_CATEGORY_LOCKED');
  await fails(as(staff, `select public.studio_category_delete($1)`, [sticker]), 'CN_CATEGORY_REFERENCED');
  await as(staff, `select public.studio_category_set_status($1, 'archived')`, [sticker]);
  await fails(as(staff, create('stickers')), 'CN_CATEGORY_ARCHIVED');
  const moved = `select public.studio_update_product('handwriting-000001', 'stickers', 'Synthetic product', 'TEST ONLY', 1000, '{}'::jsonb)`;
  await fails(as(staff, moved), 'CN_CATEGORY_ARCHIVED');
  assert.equal(Number((await db.query<{ n: string }>(`select count(*) as n from public.products where slug = $1`, [stickerSlug])).rows[0].n), 1);
  // An unused category can be deleted; a starting one cannot.
  const unused = await one<string>(staff, `select public.studio_category_save(null, 'temp', '임시', 'workbook')`);
  await as(staff, `select public.studio_category_delete($1)`, [unused]);
  const fontId = (await db.query<{ id: string }>(`select id from public.product_categories where code = 'font'`)).rows[0].id;
  await fails(as(staff, `select public.studio_category_delete($1)`, [fontId]), 'CN_CATEGORY_REFERENCED');
  // Fonts: a draft can exist, but it can never be published or ordered in this release.
  const font = await slugOf(create('font'));
  await fails(as(staff, `select public.set_product_status('${font}', 'published')`), 'CN_CATEGORY_NOT_SELLABLE');
  const blockers = (await db.query<{ b: string[] }>(`select private.product_blockers(id) as b from public.products where slug = $1`, [font])).rows[0].b;
  assert.ok(blockers.includes('not_sellable'));
  const listed = await as<Record<string, unknown>>(staff, `select * from public.studio_categories()`);
  assert.deepEqual(listed.map((r) => [r.code, r.status]), [['handwriting', 'active'], ['diary', 'active'], ['font', 'active'], ['stickers', 'archived']]);
  await db.close();
});

test('supabase/checks/seller_settings_state.sql and seller_settings_rows.sql tell "not applied" from "applied" for migration 9', async () => {
  const state = readFileSync(join(root, 'supabase/checks/seller_settings_state.sql'), 'utf8');
  const rows = readFileSync(join(root, 'supabase/checks/seller_settings_rows.sql'), 'utf8');
  const read = async (db: PGlite, sql: string) => {
    const [row] = (await db.query<Record<string, unknown>>(sql)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261219000000') await before.exec(sql);
  assert.deepEqual(await read(before, state), [false, 0, false, false, false, false]);
  await assert.rejects(before.query(rows), /seller_settings/); // the row check needs migration 9
  await assert.rejects(before.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')), /seller_info|studio_seller_settings/); // so does verify.sql
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261219000000')) await before.exec(sql);
  assert.deepEqual(await read(before, state), [true, 3, true, false, true, false]);
  assert.deepEqual(await read(before, rows), [1, 0, 0, 0]);
  await before.close();
});

test('supabase/checks/compliance_state.sql tells "not applied" from "applied" for migrations 18 to 21, with both switches off', async () => {
  const state = readFileSync(join(root, 'supabase/checks/compliance_state.sql'), 'utf8');
  const db = new PGlite();
  const read = async () => Object.values((await db.query<Record<string, unknown>>(state)).rows[0]);
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261228000000') await db.exec(sql);
  assert.deepEqual(await read(), [false, false, false, false, false, false, false, null, null, null]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] >= '20261228000000') await db.exec(sql);
  assert.deepEqual(await read(), [true, true, true, true, true, false, false, false, false, 0]);
  await db.exec(`update private.feature_switches set enabled = true where name = 'account_closure'`);
  assert.deepEqual((await read()).slice(7, 9), [true, false]);
  await db.close();
});

// Synthetic seller details (TEST ONLY; not a real business, person, number or address).
const SELLER = {
  business_name: '합성상점 코코', representative: '합성 대표자', business_number: '000-00-00001', address: '합성시 예시구 테스트로 1',
  mail_order_number: '제0000-합성-00001호', registration_authority: '합성구청', support_phone: '02-000-0001',
  support_email: 'help@example.test', support_hours: null, confirmation_timing: null, business_name_en: 'Synthetic Shop', representative_en: null,
  address_en: null, closed_days: null, privacy_officer: null, privacy_email: null, privacy_phone: null,
} as Record<string, string | null>;

test('SELLER-01: seller details are private settings; the public read has display fields only; operator-only validated saves audit field names, never values; nothing else changes', async () => {
  const { db, as, one, operator, order } = await fixture();
  const staff = await operator();
  const buyer = google(reader);
  const placed = await order(buyer);
  // Everything a seller-details save must leave untouched: products, prices, notices, consent records, orders, payment snapshots, accounts.
  const untouched = async () => JSON.stringify(await Promise.all([
    'select * from public.products order by slug', 'select * from public.consent_documents order by id', 'select * from public.consent_records order by id',
    'select * from public.orders order by id', 'select * from public.order_payments order by order_id', 'select * from private.payment_accounts order by id',
    'select * from public.notification_outbox order by order_id',
  ].map(async (sql) => (await db.query(sql)).rows)));
  const baseline = await untouched();
  const save = (who: Claims | null, values: unknown, revision: number | null) =>
    one<{ revision: number; changed: string[] }>(who, `select public.studio_seller_settings_save($1::jsonb, $2)`, [values === undefined ? null : JSON.stringify(values), revision]);
  const publicRow = async () => (await as(null, 'select * from public.seller_info()'))[0];
  const auditRows = async () => (await db.query<{ actor: string; detail: Record<string, unknown> }>(`select actor, detail from public.audit_events where kind = 'seller_settings_updated' order by id`)).rows;

  // Empty until the owner saves: every display field null, nothing invented.
  assert.deepEqual(Object.keys(await publicRow()), Object.keys(SELLER));
  assert.ok(Object.values(await publicRow()).every((value) => value === null));
  // The public read never carries internal metadata; the table itself is out of reach for every API role.
  for (const who of [null, buyer, staff]) await fails(as(who, 'select * from private.seller_settings'), 'permission denied');
  await fails(as(staff, `update private.seller_settings set business_name = 'x'`), 'permission denied');
  // Studio read and save: anon has no privilege; signed-in non-operators, an aal1 operator session and a revoked grant are refused in SQL.
  await fails(as(null, 'select public.studio_seller_settings()'), 'permission denied');
  await fails(as(null, `select public.studio_seller_settings_save('{}'::jsonb, 0)`), 'permission denied');
  for (const who of [buyer, google(admin)]) {
    await fails(as(who, 'select public.studio_seller_settings()'), 'CN_ADMIN_REQUIRED');
    await fails(save(who, SELLER, 0), 'CN_ADMIN_REQUIRED');
  }
  const loaded = await one<{ values: Record<string, unknown>; revision: number; updated_at: string }>(staff, 'select public.studio_seller_settings()');
  assert.equal(loaded.revision, 0);
  assert.deepEqual(Object.keys(loaded).sort(), ['revision', 'updated_at', 'values']);
  assert.ok(Object.values(loaded.values).every((value) => value === null));

  // A valid save: all display fields public at once; optional fields stay unset; the audit row names fields only.
  assert.deepEqual(await save(staff, SELLER, 0), { revision: 1, changed: Object.keys(SELLER).filter((key) => SELLER[key] !== null) });
  assert.deepEqual(await publicRow(), SELLER);
  assert.deepEqual((await as(buyer, 'select * from public.seller_info()'))[0], SELLER);
  let audit = await auditRows();
  assert.equal(audit.length, 1);
  assert.equal(audit[0].actor, admin);
  assert.deepEqual(audit[0].detail, { fields: Object.keys(SELLER).filter((key) => SELLER[key] !== null), revision: 1 });
  for (const value of Object.values(SELLER)) if (value) assert.ok(!JSON.stringify(audit).includes(value), `audit must not contain ${value}`);

  // An identical save changes nothing and writes no audit row; a stale revision is refused.
  assert.deepEqual(await save(staff, SELLER, 1), { revision: 1, changed: [] });
  assert.equal((await auditRows()).length, 1);
  await fails(save(staff, { ...SELLER, support_email: 'other@example.test' }, 0), 'CN_SELLER_STALE');
  assert.equal((await publicRow()).support_email, SELLER.support_email);
  // One field changed, then an optional field set and cleared again (unset stays unset).
  assert.deepEqual(await save(staff, { ...SELLER, support_email: 'other@example.test' }, 1), { revision: 2, changed: ['support_email'] });
  assert.deepEqual(await save(staff, { ...SELLER, support_email: 'other@example.test', support_hours: '합성 응대 시간 문구' }, 2), { revision: 3, changed: ['support_hours'] });
  assert.deepEqual(await save(staff, { ...SELLER, support_email: 'other@example.test' }, 3), { revision: 4, changed: ['support_hours'] });
  assert.equal((await publicRow()).support_hours, null);
  audit = await auditRows();
  assert.deepEqual(audit.map((row) => row.detail.fields), [Object.keys(SELLER).filter((key) => SELLER[key] !== null), ['support_email'], ['support_hours'], ['support_hours']]);
  assert.ok(!JSON.stringify(audit).includes('example.test') && !JSON.stringify(audit).includes('합성 응대'));

  // Invalid values: refused as a whole, nothing saved. Only canonical forms are accepted (the app formats first).
  const current: Record<string, string | null> = { ...SELLER, support_email: 'other@example.test' };
  const invalid: [string, string][] = [
    ['business_number', '0000000001'], ['business_number', '000-00-0000'], ['business_number', '000-00-0000a'],
    ['support_phone', '0200000000'], ['support_phone', '02-000-000'], ['support_phone', '+82-2-000-0001'], ['support_phone', 'tel:02-000-0001'],
    // A number made only of zeros is the form's example, never a real number.
    ['support_phone', '02-000-0000'], ['support_phone', '010-0000-0000'], ['privacy_phone', '1500-0000'], ['business_name_en', '한글 상호'], ['privacy_email', 'help@'],
    ['support_email', 'help@'], ['support_email', 'a b@example.test'], ['support_email', 'help@example.test?cc=x@example.test'],
    ['support_email', 'javascript:alert(1)'], ['support_email', `${'a'.repeat(65)}@example.test`],
    ['business_name', ' 앞 공백'], ['business_name', '두  칸'], ['business_name', '줄\n바꿈'], ['business_name', 'a‮b'], ['business_name', 'a​b'],
    ['business_name', 'x'.repeat(101)], ['representative', 'x'.repeat(61)], ['address', 'x'.repeat(201)], ['address', ''],
    ['mail_order_number', '제호'], ['mail_order_number', '<script>1</script>'], ['registration_authority', 'x'.repeat(61)],
    ['support_hours', 'x'.repeat(201)], ['confirmation_timing', '\u0007'],
  ];
  for (const [key, value] of invalid) await fails(save(staff, { ...current, [key]: value }, 4), 'CN_SELLER_INVALID');
  // Wrong shape: missing, unknown or non-string fields, or no object at all.
  const { support_hours: _dropped, ...missing } = current; // one of the ten fields every version sends
  for (const shape of [missing, { ...current, extra: 'x' }, { ...current, support_phone: 2000000 }, { ...current, address: ['x'] }, [current], 'text', null]) {
    await fails(save(staff, shape, 4), 'CN_SELLER_FIELDS');
  }
  assert.deepEqual(await publicRow(), { ...current });
  assert.equal((await auditRows()).length, 4);
  // The table's own checks hold even for a privileged direct write.
  await assert.rejects(db.query(`update private.seller_settings set support_email = 'not an email'`), /check constraint/);
  await assert.rejects(db.query(`insert into private.seller_settings (id) values (false)`), /check constraint|duplicate/);

  // Korean formats accepted: 02 / mobile / area / 15xx numbers, mail-order numbers with Hangul, longer domains.
  let revision = 4;
  for (const [key, value] of [['support_phone', '010-0000-0001'], ['support_phone', '031-000-0001'], ['support_phone', '1500-0001'], ['support_phone', '070-0000-0001'], ['support_phone', '0505-000-0001'],
    ['mail_order_number', '2026-합성테스트-0001'], ['support_email', 'help+orders@mail.example.co.kr']] as const) {
    const result = await save(staff, { ...current, [key]: value }, revision);
    revision = result.revision;
    assert.equal((await publicRow())[key], value);
  }

  // Nothing else moved: products stay unpublished and priced as before, notices and consent records unchanged, the order's snapshots intact.
  assert.equal(await untouched(), baseline);
  assert.equal((await db.query<{ status: string }>(`select status from public.orders where id = $1`, [placed])).rows[0].status, 'awaiting_payment');
  await db.close();
});

test('supabase/checks/consent_studio_state.sql tells "not applied" from "applied" for migration 10; it writes no notice or consent rows', async () => {
  const state = readFileSync(join(root, 'supabase/checks/consent_studio_state.sql'), 'utf8');
  const rows = readFileSync(join(root, 'supabase/checks/consent_notices_rows.sql'), 'utf8');
  const read = async (db: PGlite, sql: string) => {
    const [row] = (await db.query<Record<string, unknown>>(sql)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261220000000') await before.exec(sql);
  assert.deepEqual(await read(before, state), [0, false, false, false, false]);
  assert.deepEqual(await read(before, rows), [0, 0, 0, 0, 0, 0, 0]);
  await assert.rejects(before.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')), /studio_consent/); // verify.sql needs migration 10
  // Existing versions (a draft, an active and a retired one) are untouched by the migration.
  await before.exec(`insert into public.consent_documents (id, kind, title, body) values
    ('syn-p1', 'purchase', 'T', 'TEST ONLY a'), ('syn-p2', 'purchase', 'T', 'TEST ONLY b'), ('syn-d1', 'download', 'T', 'TEST ONLY c');
    update public.consent_documents set status = 'active', approval_note = 'TEST ONLY' where id = 'syn-p1';
    update public.consent_documents set status = 'retired' where id = 'syn-p1';
    update public.consent_documents set status = 'active', approval_note = 'TEST ONLY' where id = 'syn-p2';`);
  const docs = async () => JSON.stringify((await before.query('select * from public.consent_documents order by id')).rows);
  const [countsBefore, docsBefore] = [await read(before, rows), await docs()];
  assert.deepEqual(countsBefore, [0, 1, 1, 1, 0, 0, 0]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261220000000')) await before.exec(sql);
  assert.deepEqual(await read(before, state), [4, true, false, false, false]);
  assert.deepEqual(await read(before, rows), countsBefore);
  assert.equal(await docs(), docsBefore);
  await before.close();
});

test('NOTICE-01: notices are drafted and activated in Studio by operators only; activation is separate, needs the reviewed text hash, an approval note and the current active version; accepted versions and records never change', async () => {
  const { db, as, one, operator, order } = await fixture();
  const staff = await operator();
  const buyer = google(reader);
  const save = (who: Claims | null, id: string, kind: string, title: string, body: string, expected: string | null = null) =>
    one<{ id: string; body_sha256: string; changed: boolean }>(who, 'select public.studio_consent_draft_save($1, $2, $3, $4, $5)', [id, kind, title, body, expected]);
  const activate = (who: Claims | null, id: string, sha: string | null, active: string | null, note: string | null) =>
    one<{ id: string; retired: string | null }>(who, 'select public.studio_consent_activate($1, $2, $3, $4)', [id, sha, active, note]);
  const list = async () => one<Record<string, unknown>[]>(staff, 'select public.studio_consent_documents()');
  const audits = async () => (await db.query<{ kind: string; detail: Record<string, unknown> }>(
    `select kind, detail from public.audit_events where kind like 'consent_%' order by id`)).rows;
  const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

  // An existing accepted version and its record (the fixture's active purchase notice, accepted by an order).
  const placed = await order(buyer);
  const records = async () => JSON.stringify((await db.query('select * from public.consent_records order by id')).rows);
  const accepted = async () => JSON.stringify((await db.query(`select * from public.consent_documents where status <> 'draft' order by id`)).rows);
  const [recordsBefore, acceptedBefore] = [await records(), await accepted()];
  const products = async () => JSON.stringify((await db.query('select id, status, price_krw from public.products order by id')).rows);
  const productsBefore = await products();

  // Authorization: anon has no privilege; customers, an aal1 operator session are refused in SQL.
  for (const sql of ['select public.studio_consent_documents()', `select public.studio_consent_draft_save('syn-x', 'purchase', 'T', 'B', null)`,
    `select public.studio_consent_draft_delete('syn-x', null)`, `select public.studio_consent_activate('syn-x', null, null, 'n')`]) {
    await fails(as(null, sql), 'permission denied');
    for (const who of [buyer, google(admin)]) await fails(as(who, sql), 'CN_ADMIN_REQUIRED');
  }
  // The table itself stays read-only for API roles.
  await fails(as(staff, `insert into public.consent_documents (id, kind, title, body) values ('syn-y', 'purchase', 'T', 'B')`), 'permission denied');

  // Create a draft: hash computed by the database; audit has id, kind and hash, never the text.
  const body1 = 'TEST ONLY 합성 구매 안내 1\n- 둘째 줄';
  const created = await save(staff, 'syn-purchase-2', 'purchase', '합성 제목', body1);
  assert.deepEqual(created, { id: 'syn-purchase-2', body_sha256: sha(body1), changed: true });
  await fails(save(staff, 'syn-purchase-2', 'purchase', '합성 제목', body1), 'CN_CONSENT_ID_TAKEN'); // create never overwrites
  await fails(save(staff, BUY, 'purchase', 'x', 'y'), 'CN_CONSENT_ID_TAKEN');
  // Drafts are invisible to customers and cannot be accepted.
  assert.equal((await as(buyer, `select id from public.consent_documents where id = 'syn-purchase-2'`)).length, 0);
  await fails(one(buyer, `select public.place_order('test-workbook', 'syn-purchase-2', '${ACCOUNT}', '${PAYER}', 1234)`), 'CN_CONSENT_INVALID');
  // Replace the draft text: needs the hash it was loaded with.
  const body2 = 'TEST ONLY 합성 구매 안내 2';
  await fails(save(staff, 'syn-purchase-2', 'purchase', '합성 제목', body2, 'f'.repeat(64)), 'CN_CONSENT_STALE');
  await fails(save(staff, 'syn-purchase-2', 'download', '합성 제목', body2, sha(body1)), 'CN_CONSENT_FIELDS'); // kind never changes
  assert.deepEqual(await save(staff, 'syn-purchase-2', 'purchase', '합성 제목', body1, sha(body1)), { id: 'syn-purchase-2', body_sha256: sha(body1), changed: false });
  assert.equal((await save(staff, 'syn-purchase-2', 'purchase', '합성 제목', body2, sha(body1))).body_sha256, sha(body2));
  // Active or retired versions can never be replaced or deleted through Studio.
  const fixtureSha = (await db.query<{ body_sha256: string }>('select body_sha256 from public.consent_documents where id = $1', [BUY])).rows[0].body_sha256;
  await fails(save(staff, BUY, 'purchase', 'x', 'y', fixtureSha), 'CN_CONSENT_NOT_DRAFT');
  await fails(one(staff, 'select public.studio_consent_draft_delete($1, $2)', [BUY, fixtureSha]), 'CN_CONSENT_NOT_DRAFT');
  // Text validation: ids, lengths, control/invisible characters, untrimmed text; nothing saved.
  for (const [id, kind, title, body] of [['A-bad', 'purchase', 'T', 'B'], ['ok-id', 'refund', 'T', 'B'], ['ok-id', 'purchase', '', 'B'],
    ['ok-id', 'purchase', 'T', ''], ['ok-id', 'purchase', 'T', 'x'.repeat(20001)], ['ok-id', 'purchase', 'x'.repeat(201), 'B'],
    ['ok-id', 'purchase', ' T', 'B'], ['ok-id', 'purchase', 'T\nT', 'B'], ['ok-id', 'purchase', 'T', 'B\r\nC'], ['ok-id', 'purchase', 'T', 'B\u0007'],
    ['ok-id', 'purchase', 'T', 'B‮C'], ['ok-id', 'purchase', 'T', 'B​C'], ['ok-id', 'purchase', 'T', ' B'], ['ok-id', 'purchase', 'T', 'B\n']]) {
    await fails(save(staff, id, kind, title, body), id === 'A-bad' || kind === 'refund' ? 'CN_CONSENT_FIELDS' : 'CN_CONSENT_TEXT');
  }
  assert.equal((await db.query(`select 1 from public.consent_documents where id = 'ok-id'`)).rows.length, 0);

  // Saving drafts changed nothing that customers accepted, and nothing about products.
  assert.equal(await accepted(), acceptedBefore);
  assert.equal(await records(), recordsBefore);

  // Activation: separate call; refused without a note, with a stale hash, or with the wrong current active version.
  await fails(activate(staff, 'syn-purchase-2', sha(body2), BUY, '  '), 'CN_CONSENT_NOTE');
  await fails(activate(staff, 'syn-purchase-2', sha(body2), BUY, 'x'.repeat(501)), 'CN_CONSENT_NOTE');
  await fails(activate(staff, 'syn-purchase-2', sha(body1), BUY, 'TEST ONLY approval'), 'CN_CONSENT_STALE'); // not the reviewed text
  await fails(activate(staff, 'syn-purchase-2', sha(body2), null, 'TEST ONLY approval'), 'CN_CONSENT_STALE'); // saw no active version
  await fails(activate(staff, 'nope-id', sha(body2), BUY, 'TEST ONLY approval'), 'CN_CONSENT_NOT_DRAFT');
  assert.equal((await db.query<{ status: string }>(`select status from public.consent_documents where id = 'syn-purchase-2'`)).rows[0].status, 'draft');
  assert.deepEqual(await activate(staff, 'syn-purchase-2', sha(body2), BUY, '  TEST ONLY   approval  '),
    { id: 'syn-purchase-2', kind: 'purchase', retired: BUY });
  const after = await db.query<{ id: string; status: string; approval_note: string | null; body: string; activated_at: string | null }>(
    `select id, status, approval_note, body, activated_at from public.consent_documents where kind = 'purchase' order by id`);
  assert.deepEqual(after.rows.map((row) => [row.id, row.status]), [['syn-purchase-2', 'active'], ['test-purchase-draft', 'draft'], [BUY, 'retired']]);
  assert.equal(after.rows[0].approval_note, 'TEST ONLY approval');
  assert.ok(after.rows[0].activated_at);
  // Activating twice, or activating the retired one, is refused; an active version cannot be edited.
  await fails(activate(staff, 'syn-purchase-2', sha(body2), 'syn-purchase-2', 'TEST ONLY'), 'CN_CONSENT_NOT_DRAFT');
  await fails(activate(staff, BUY, fixtureSha, 'syn-purchase-2', 'TEST ONLY'), 'CN_CONSENT_NOT_DRAFT');
  await fails(save(staff, 'syn-purchase-2', 'purchase', 'x', 'y', sha(body2)), 'CN_CONSENT_NOT_DRAFT');
  // The order placed under the old version keeps its record (same document id and hash); its text is unchanged.
  assert.equal(await records(), recordsBefore);
  const kept = (await db.query<{ document_id: string; body_sha256: string }>('select document_id, body_sha256 from public.consent_records where order_id = $1', [placed])).rows;
  assert.deepEqual(kept, [{ document_id: BUY, body_sha256: fixtureSha }]);
  assert.equal((await db.query<{ body: string }>('select body from public.consent_documents where id = $1', [BUY])).rows[0].body, 'TEST ONLY purchase text');
  // A new order now records the new version; the old one can no longer be accepted.
  await fails(one(google(other), `select public.place_order('test-workbook', $1, '${ACCOUNT}', '${PAYER}', 1234)`, [BUY]), 'CN_CONSENT_INVALID');
  const second = await one<string>(google(other), `select public.place_order('test-workbook', 'syn-purchase-2', '${ACCOUNT}', '${PAYER}', 1234)`);
  assert.equal((await db.query<{ document_id: string }>('select document_id from public.consent_records where order_id = $1', [second])).rows[0].document_id, 'syn-purchase-2');

  // Delete a draft: needs its current hash.
  const draftSha = (await db.query<{ body_sha256: string }>(`select body_sha256 from public.consent_documents where id = 'test-purchase-draft'`)).rows[0].body_sha256;
  await fails(one(staff, 'select public.studio_consent_draft_delete($1, $2)', ['test-purchase-draft', 'f'.repeat(64)]), 'CN_CONSENT_STALE');
  await one(staff, 'select public.studio_consent_draft_delete($1, $2)', ['test-purchase-draft', draftSha]);
  assert.equal((await db.query(`select 1 from public.consent_documents where id = 'test-purchase-draft'`)).rows.length, 0);

  // Studio list: every version with acceptance counts; no draft changed products.
  const listed = await list();
  assert.deepEqual(listed.map((row) => [row.id, row.status, Number(row.accepted)]),
    [[GET, 'active', 0], ['syn-purchase-2', 'active', 1], [BUY, 'retired', 1]]);
  assert.equal(await products(), productsBefore);
  // Audit: ids, kinds and hashes only — no title, body or approval note.
  const rows = await audits();
  assert.deepEqual(rows.map((row) => row.kind), ['consent_draft_saved', 'consent_draft_saved', 'consent_activated', 'consent_draft_deleted']);
  assert.deepEqual(rows[2].detail, { id: 'syn-purchase-2', kind: 'purchase', sha256: sha(body2), retired: BUY });
  assert.ok(!JSON.stringify(rows).includes('TEST ONLY'), 'audit holds no notice text or note');
  await db.close();
});

test('NOTICE-02: the ready-made notices (lib/commerce/notice-templates.ts) pass the SQL text check unchanged; SQL accepts the suggested ids; nothing is inserted', async () => {
  const { db } = await fixture();
  const before = (await db.query<{ n: number }>('select count(*)::int as n from public.consent_documents')).rows[0].n;
  for (const kind of ['purchase', 'download'] as const) {
    const { title, body } = noticeTemplates[kind];
    const ok = (await db.query<{ ok: boolean }>('select private.consent_text_valid($1, $2) as ok', [title, body])).rows[0].ok;
    assert.equal(ok, true, kind);
  }
  // The suggested id passes the same id rule as studio_consent_draft_save.
  for (const id of [suggestNoticeId('purchase', []), suggestNoticeId('download', ['download-2027-01-01'], new Date('2026-12-31T15:30:00Z'))])
    assert.match(id, /^[a-z0-9][a-z0-9._-]{2,63}$/);
  assert.equal((await db.query<{ n: number }>('select count(*)::int as n from public.consent_documents')).rows[0].n, before, 'templates are never stored by themselves');
  await db.close();
});


// ---------------------------------------------------------------------------------------------
// Migration 11 (DEC-061): 24-hour payment deadline, scheduled cancellation, late deposits, refunds.

/** Runs `sql` in one transaction in which the order's deadline is now() + offset ms (the same instant), as `who` or as the database owner. */
async function atDeadline<T = Record<string, unknown>>(db: PGlite, id: string, who: Claims | null, sql: string, params: unknown[] = [], offset = 0) {
  return db.transaction(async (tx) => {
    await tx.query(`update public.orders set payment_due_at = now() + make_interval(secs => $2::float8 / 1000) where id = $1`, [id, offset]);
    if (who) {
      await tx.query(`insert into auth.sessions (id, user_id) values ($1, $2) on conflict do nothing`, [who.session_id, who.sub]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who)]);
      await tx.exec('set local role authenticated');
    }
    return (await tx.query<T>(sql, params)).rows;
  });
}
/** The scheduled job, as pg_cron runs it: the database owner, no request, no session, no page visit. */
const sweep = async (db: PGlite) => Number((await db.query<{ n: number }>(`select private.expire_unpaid_orders() as n`)).rows[0].n);
const orderRow = async (db: PGlite, id: string) => (await db.query<{ status: string; cancel_reason: string | null; cancelled_at: Date | null;
  created_at: Date; payment_due_at: Date; transfer_reported_at: Date | null }>(`select * from public.orders where id = $1`, [id])).rows[0];
const auditKinds = async (db: PGlite, id: string) =>
  (await db.query<{ kind: string }>(`select kind from public.audit_events where order_id = $1 order by id`, [id])).rows.map((row) => row.kind);
const pastDue = (db: PGlite, id: string, interval = '1 second') =>
  db.query(`update public.orders set payment_due_at = now() - $2::interval where id = $1`, [id, interval]);

test('EXPIRY-01: the deadline is created_at + 24 h; unpaid orders without a notice are cancelled at (not before) it by the scheduler, without any visit, once', async () => {
  const { db, as, one, order, operator } = await fixture();
  const me = google(reader);
  const id = await order(me);
  const row = await orderRow(db, id);
  assert.equal(row.payment_due_at.getTime() - row.created_at.getTime(), 24 * 3600 * 1000);
  assert.equal(row.status, 'awaiting_payment');
  // Nobody but the database owner can move the deadline or run the job.
  await fails(as(me, `update public.orders set payment_due_at = now() + interval '1 year' where id = $1`, [id]), 'permission denied');
  for (const who of [me, null]) await fails(as(who, `select private.expire_unpaid_orders()`), 'permission denied');
  await fails(db.transaction(async (tx) => { await tx.exec('set local role service_role'); await tx.query(`select private.expire_unpaid_orders()`); }), 'permission denied');

  // Just before the deadline (5 s left): nothing happens.
  await db.query(`update public.orders set payment_due_at = now() + interval '5 seconds' where id = $1`, [id]);
  assert.equal(await sweep(db), 0);
  assert.equal((await orderRow(db, id)).status, 'awaiting_payment');
  // 1 ms before, within one instant: still nothing.
  assert.equal(Number((await atDeadline<{ n: number }>(db, id, null, `select private.expire_unpaid_orders() as n`, [], 1))[0].n), 0);
  // Exactly at the deadline (the same instant): cancelled.
  assert.equal(Number((await atDeadline<{ n: number }>(db, id, null, `select private.expire_unpaid_orders() as n`))[0].n), 1);
  const done = await orderRow(db, id);
  assert.deepEqual([done.status, done.cancel_reason, !!done.cancelled_at], ['cancelled', 'payment_expired', true]);
  // Repeated runs change nothing and audit once; the last run is recorded for Studio.
  assert.equal(await sweep(db), 0);
  assert.equal(await sweep(db), 0);
  assert.deepEqual(await auditKinds(db, id), ['order_created', 'order_expired']);
  const [run] = (await db.query<{ last_cancelled: number; total_cancelled: string }>(`select last_cancelled, total_cancelled from private.order_expiry_runs`)).rows;
  assert.deepEqual([run.last_cancelled, Number(run.total_cancelled)], [0, 1]);
  assert.equal(await one(me, `select status from public.orders where id = $1`, [id]), 'cancelled');
  // After the deadline: a new order for the same product gets its own 24 hours.
  const next = await order(me);
  assert.notEqual(next, id);
  await pastDue(db, next);
  assert.equal(await sweep(db), 1);
  assert.equal((await orderRow(db, next)).cancel_reason, 'payment_expired');
  // Paid orders are never touched, whatever their deadline.
  const theirs = google(other);
  const paid = await order(theirs);
  await as(await operator(), `select public.confirm_payment($1, 'bank-ref-exp-1', 1234)`, [paid]);
  await pastDue(db, paid, '1 day');
  assert.equal(await sweep(db), 0);
  assert.equal((await orderRow(db, paid)).status, 'paid');
  await db.close();
});

test('EXPIRY-02: a customer notice before the deadline holds the order for the operator; at the deadline the notice is refused and the order cancelled', async () => {
  const { db, as, one, order, operator } = await fixture();
  const me = google(reader);
  const held = await order(me);
  // 50 ms before the deadline, within one instant: accepted.
  const [{ report_transfer: at }] = await atDeadline<{ report_transfer: Date | null }>(db, held, me, `select public.report_transfer($1)`, [held], 50);
  assert.ok(at);
  await pastDue(db, held, '1 hour');
  assert.equal(await sweep(db), 0);
  assert.equal((await orderRow(db, held)).status, 'awaiting_payment');
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.notification_outbox where order_id = $1`, [held])).rows[0].n), 1);
  const staff = await operator();
  const status = await one<Record<string, unknown>>(staff, `select public.studio_order_expiry_status()`);
  assert.deepEqual([Number(status.held), Number(status.overdue)], [1, 0]);
  await fails(as(me, `select public.studio_order_expiry_status()`), 'CN_');

  // Exactly at the deadline: refused (null), cancelled in the same call, nothing queued.
  const theirs = google(other);
  const late = await order(theirs);
  const [{ report_transfer: none }] = await atDeadline<{ report_transfer: Date | null }>(db, late, theirs, `select public.report_transfer($1)`, [late]);
  assert.equal(none, null);
  const row = await orderRow(db, late);
  assert.deepEqual([row.status, row.cancel_reason, row.transfer_reported_at], ['cancelled', 'payment_expired', null]);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.notification_outbox where order_id = $1`, [late])).rows[0].n), 0);
  await fails(as(theirs, `select public.report_transfer($1)`, [late]), 'CN_NOT_AWAITING_PAYMENT');

  // The operator found no deposit for the held order: cancelled with evidence, once. Customers cannot.
  await fails(as(me, `select public.studio_cancel_unpaid($1, 'x')`, [held]), 'CN_');
  await fails(as(staff, `select public.studio_cancel_unpaid($1, ' ')`, [held]), 'CN_EVIDENCE_REQUIRED');
  assert.equal(await one(staff, `select public.studio_cancel_unpaid($1, 'statement checked TEST')`, [held]), 'cancelled');
  assert.equal(await one(staff, `select public.studio_cancel_unpaid($1, 'statement checked TEST')`, [held]), 'already_cancelled');
  assert.equal((await orderRow(db, held)).cancel_reason, 'no_deposit');
  assert.deepEqual((await db.query(`select kind, amount_krw from public.payment_reviews where order_id = $1`, [held])).rows, [{ kind: 'no_deposit', amount_krw: null }]);
  const paid = await order(google(admin));
  await as(staff, `select public.confirm_payment($1, 'bank-ref-exp-2', 1234)`, [paid]);
  await fails(as(staff, `select public.studio_cancel_unpaid($1, 'TEST')`, [paid]), 'CN_NOT_AWAITING_PAYMENT');
  await db.close();
});

test('EXPIRY-03: confirmation, a new order and a cancellation apply the deadline inline, so the outcome never depends on the scheduler', async () => {
  const { db, as, one, order, operator } = await fixture();
  const staff = await operator();
  const me = google(reader);
  const early = await order(me);
  await db.query(`update public.orders set payment_due_at = now() + interval '5 seconds' where id = $1`, [early]);
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-exp-3', 1234)`, [early]), 'confirmed');
  // Past the deadline without a notice: 'expired', cancelled, no confirmation row, no download.
  const theirs = google(other);
  const late = await order(theirs);
  await pastDue(db, late, '1 millisecond');
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-exp-4', 1234)`, [late]), 'expired');
  assert.equal((await orderRow(db, late)).cancel_reason, 'payment_expired');
  assert.equal((await db.query(`select 1 from public.payment_confirmations where order_id = $1`, [late])).rows.length, 0);
  await fails(as(staff, `select public.confirm_payment($1, 'bank-ref-exp-4', 1234)`, [late]), 'CN_NOT_AWAITING_PAYMENT');
  await fails(as(theirs, `select public.issue_download($1, $2)`, [late, GET]), 'CN_NOT_PAID');
  // A held order (notice before the deadline) is still confirmed long after it.
  const held = await order(staff);
  await as(staff, `select public.report_transfer($1)`, [held]);
  await pastDue(db, held, '3 hours');
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-exp-5', 1234)`, [held]), 'confirmed');
  // An expired open order (not yet swept) does not block a new order: place_order cancels it and returns a new one.
  const again = await order(theirs);
  assert.notEqual(again, late);
  await pastDue(db, again);
  const replaced = await order(theirs);
  assert.notEqual(replaced, again);
  assert.equal((await orderRow(db, again)).cancel_reason, 'payment_expired');
  // The customer's cancellation after the deadline records the expiry; before it, the customer's cancellation.
  await pastDue(db, replaced);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [replaced]), 'cancelled');
  assert.equal((await orderRow(db, replaced)).cancel_reason, 'payment_expired');
  const own = await order(theirs);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [own]), 'cancelled');
  assert.equal((await orderRow(db, own)).cancel_reason, 'customer');
  await db.close();
});

test('LATE-01: a deposit found after cancellation is recorded, never discarded and never opens downloads by itself', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const staff = await operator();
  const me = google(reader);
  const expired = await order(me);
  await pastDue(db, expired);
  assert.equal(await sweep(db), 1);
  await fails(as(me, `select public.issue_download($1, $2)`, [expired, GET]), 'CN_NOT_PAID');
  await fails(as(me, `select public.studio_late_deposit($1, 1234, 'x', 'reinstate')`, [expired]), 'CN_');
  assert.equal((await as(me, `select * from public.payment_reviews`)).length, 0);
  await fails(as(null, `select * from public.payment_reviews`), 'permission denied');
  await fails(as(staff, `select public.studio_late_deposit($1, 1000, 'bank-ref-late-1', 'reinstate')`, [expired]), 'CN_AMOUNT_MISMATCH');
  await fails(as(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-1', 'accept')`, [expired]), 'CN_INVALID_STATUS');
  // Reinstating is an explicit operator decision: the order becomes paid and downloads open.
  assert.equal(await one(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-1', 'reinstate')`, [expired]), 'late_deposit_reinstated');
  assert.equal(await one(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-1', 'refund')`, [expired]), 'late_deposit_reinstated');
  assert.equal((await orderRow(db, expired)).status, 'paid');
  assert.equal((await db.query(`select 1 from public.payment_confirmations where order_id = $1`, [expired])).rows.length, 1);
  assert.ok(await issue(me, expired));
  assert.deepEqual((await auditKinds(db, expired)).slice(-2), ['order_expired', 'late_deposit_reinstated']);

  // A customer-cancelled order is refunded, not reopened; the refund transfer is recorded once.
  const theirs = google(other);
  const cancelled = await order(theirs);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [cancelled]), 'cancelled');
  await fails(as(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-2', 'reinstate')`, [cancelled]), 'CN_REINSTATE_NOT_ALLOWED');
  await fails(as(staff, `select public.studio_late_deposit_refunded($1, 'bank-ref-out-2')`, [cancelled]), 'CN_NO_REFUND_DUE');
  assert.equal(await one(staff, `select public.studio_late_deposit($1, 2000, 'bank-ref-late-2', 'refund')`, [cancelled]), 'late_deposit_refund_due');
  assert.equal(Number((await one<Record<string, unknown>>(staff, `select public.studio_order_expiry_status()`)).refund_due), 1);
  assert.equal(await one(staff, `select public.studio_late_deposit_refunded($1, 'bank-ref-out-2')`, [cancelled]), 'refunded');
  assert.equal(await one(staff, `select public.studio_late_deposit_refunded($1, 'bank-ref-out-2')`, [cancelled]), 'already_refunded');
  assert.equal((await orderRow(db, cancelled)).status, 'cancelled');
  assert.equal(Number((await one<Record<string, unknown>>(staff, `select public.studio_order_expiry_status()`)).refund_due), 0);
  assert.deepEqual((await db.query(`select kind, amount_krw from public.payment_reviews where order_id = $1 order by id`, [cancelled])).rows,
    [{ kind: 'late_deposit_refund_due', amount_krw: 2000 }, { kind: 'late_deposit_refunded', amount_krw: 2000 }]);
  await fails(db.query(`update public.payment_reviews set amount_krw = 1 where order_id = $1`, [cancelled]), 'CN_');

  // An expired order whose customer already ordered again cannot be reopened (one open order per product).
  const buyer = google(admin);
  const old = await order(buyer);
  await pastDue(db, old);
  const replacement = await order(buyer);
  assert.notEqual(replacement, old);
  await fails(as(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-3', 'reinstate')`, [old]), 'CN_OPEN_ORDER_EXISTS');
  assert.equal(await one(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-3', 'refund')`, [old]), 'late_deposit_refund_due');
  await fails(as(staff, `select public.studio_late_deposit($1, 1234, 'bank-ref-late-4', 'refund')`, [replacement]), 'CN_NOT_CANCELLED');
  await db.close();
});

test('REFUND-01: issued, interrupted, failed, wrong-size and in-flight attempts keep change-of-mind refunds; only a verified receipt ends them', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const staff = await operator();
  const me = google(reader);
  const id = await order(me);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-ref-1', 1234)`, [id]);
  const expire = (attempt: string) => db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where id = $1`, [attempt]);
  const unused = await issue(me, id); // a URL was issued and never used
  await expire(unused);
  const interrupted = await issue(me, id); // transfer started, browser never reported (lease passed)
  await as(me, `select * from public.begin_download($1)`, [interrupted]);
  await expire(interrupted);
  const wrong = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [wrong]);
  assert.equal(await one(me, `select public.finish_download($1, 9, $2, false)`, [wrong, digest]), false);
  const failed = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [failed]);
  assert.equal(await one(me, `select public.finish_download($1, null, null, true)`, [failed]), false);
  const current = await issue(me, id); // in flight now: the storage response may already be on its way
  await as(me, `select * from public.begin_download($1)`, [current]);
  assert.equal((await db.query<{ first_receipt_at: Date | null }>(`select first_receipt_at from public.orders where id = $1`, [id])).rows[0].first_receipt_at, null);
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [current, digest]), false);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.download_attempts where order_id = $1 and state = 'receipt_verified'`, [id])).rows[0].n), 0);

  const theirs = google(other);
  const second = await order(theirs);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-ref-2', 1234)`, [second]);
  const ok = await issue(theirs, second);
  await as(theirs, `select * from public.begin_download($1)`, [ok]);
  assert.equal(await one(theirs, `select public.finish_download($1, 10, $2, false)`, [ok, digest]), true);
  await fails(as(theirs, `select public.request_refund($1, 'change')`, [second]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal((await orderRow(db, second)).status, 'paid');
  assert.equal(await one(theirs, `select public.request_refund($1, 'remedy')`, [second]), 'refund_requested');
  await db.close();
});

test('supabase/checks/order_expiry_*.sql tell "not applied" from "applied" for migration 11; statuses are unchanged and existing unpaid orders get a fresh 24 hours', async () => {
  const state = readFileSync(join(root, 'supabase/checks/order_expiry_state.sql'), 'utf8');
  const rows = readFileSync(join(root, 'supabase/checks/order_expiry_rows.sql'), 'utf8');
  const scheduler = readFileSync(join(root, 'supabase/checks/order_expiry_scheduler.sql'), 'utf8');
  const backfill = readFileSync(join(root, 'supabase/checks/order_expiry_backfill.sql'), 'utf8');
  const read = async (db: PGlite, sql: string) => {
    const [row] = (await db.query<Record<string, unknown>>(sql)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' || value === null ? value : Number(value)));
  };
  const before = new PGlite();
  await before.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261221000000') await before.exec(sql);
  assert.deepEqual(await read(before, state), [false, 0, false, false, false]);
  assert.deepEqual(await read(before, rows), [0, 0, 0, 0, 0, 0]);
  await assert.rejects(before.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')));
  await assert.rejects(before.query(backfill), /payment_due_at/);
  // Synthetic orders created two and three days ago, one per existing state: unpaid, unpaid with a customer
  // notice, paid, refund requested, and two cancelled by the customer.
  const user = randomUUID();
  const others = [randomUUID(), randomUUID(), randomUUID()];
  const [p, a] = ['00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2'];
  await before.exec(`insert into auth.users (id, email) values ('${user}', 'x@example.test');
    insert into public.product_categories (id, code, name, kind) select gen_random_uuid(), 'zz', 'TEST', kind from public.product_categories limit 1;
    insert into public.products (id, slug, title, price_krw, category_id) select '${p}', 'syn', 'TEST ONLY', 1, id from public.product_categories limit 1;
    insert into public.asset_versions (id, product_id, object_path, byte_length, sha256, label) values ('${a}', '${p}', 'x/y.pdf', 1, '${digest}', 'v');
    insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw, status, created_at, refund_requested_at, refund_reason) values
      ('${user}', '${p}', '${a}', 'T', 1, 'awaiting_payment', now() - interval '2 days', null, null),
      ('${user}', '${p}', '${a}', 'T', 1, 'cancelled', now() - interval '2 days', now() - interval '40 hours', 'change'),
      ('${user}', '${p}', '${a}', 'T', 1, 'cancelled', now() - interval '3 days', null, null);
    insert into auth.users (id, email) values ('${others[0]}', 'y1@example.test'), ('${others[1]}', 'y2@example.test'), ('${others[2]}', 'y3@example.test');
    insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw, status, created_at, transfer_reported_at, paid_at, refund_requested_at, refund_reason) values
      ('${others[0]}', '${p}', '${a}', 'T', 1, 'awaiting_payment', now() - interval '3 days', now() - interval '60 hours', null, null, null),
      ('${others[1]}', '${p}', '${a}', 'T', 1, 'paid', now() - interval '4 days', null, now() - interval '90 hours', null, null),
      ('${others[2]}', '${p}', '${a}', 'T', 1, 'refund_requested', now() - interval '5 days', null, now() - interval '110 hours', now() - interval '100 hours', 'change');`);
  const counts = await read(before, rows);
  assert.deepEqual(counts, [6, 2, 1, 1, 2, 1]);
  const statusesBefore = (await before.query(`select id, status from public.orders order by id`)).rows;
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261221000000')) await before.exec(sql);
  assert.deepEqual(await read(before, state), [true, 5, true, false, false]);
  assert.deepEqual(await read(before, rows), counts);
  assert.deepEqual((await before.query(`select id, status from public.orders order by id`)).rows, statusesBefore, 'no order changes status');
  assert.deepEqual(await read(before, backfill), [0, 0, 0, 0, 0, 0]);
  const migrated = (await before.query<{ status: string; reported: boolean; due_in_hours: number; due_after_creation: number; cancel_reason: string | null; cancelled: boolean }>(
    `select status, transfer_reported_at is not null as reported, extract(epoch from payment_due_at - now()) / 3600 as due_in_hours,
       extract(epoch from payment_due_at - created_at) / 3600 as due_after_creation, cancel_reason, cancelled_at is not null as cancelled
     from public.orders order by status, reported`)).rows;
  assert.deepEqual(migrated.map((row) => [row.status, row.reported]), [['awaiting_payment', false], ['awaiting_payment', true],
    ['cancelled', false], ['cancelled', false], ['paid', false], ['refund_requested', false]]);
  for (const row of migrated.slice(0, 2)) {
    assert.ok(Number(row.due_in_hours) > 23.9 && Number(row.due_in_hours) <= 24, 'an existing unpaid order (with or without a notice) gets 24 h from the migration');
    assert.equal(row.cancel_reason, null);
  }
  for (const row of migrated.slice(2)) assert.equal(Number(row.due_after_creation), 24, `${row.status}: deadline is created_at + 24 h`);
  assert.deepEqual(migrated.slice(2).map((row) => [row.status, row.cancel_reason, row.cancelled]),
    [['cancelled', 'customer', true], ['cancelled', 'customer', true], ['paid', null, false], ['refund_requested', null, false]]);
  // Without pg_cron (as here) the scheduler check still runs and says so; after one run it shows the run.
  assert.deepEqual(await read(before, scheduler), [false, 0, false, false, null, 0]);
  await before.query(`select private.expire_unpaid_orders()`);
  assert.deepEqual(await read(before, scheduler), [false, 0, false, false, 0, 0]);
  assert.equal((await before.query(`select 1 from public.orders where status = 'awaiting_payment'`)).rows.length, 2, 'the first scheduler run cancels no existing order');
  assert.deepEqual(await read(before, backfill), [0, 0, 0, 0, 0, 0]);
  await before.close();
});

test('REFUND-ORDER-01: refund ordering on the original-file flow: before a download is authorised, during an unverified transfer, after a verified receipt; remedies stay open', async () => {
  const { db, as, one, order, operator } = await fixture();
  const staff = await operator();
  const paid = async (who: Claims, ref: string) => {
    const id = await order(who);
    await as(staff, `select public.confirm_payment($1, $2, 1234)`, [id, ref]);
    return id;
  };
  const attemptValues = async (attempt: string) => (await db.query<{ byte_length: number; sha256: string; asset_version_id: string }>(
    `select byte_length, sha256, asset_version_id from public.download_attempts where id = $1`, [attempt])).rows[0];
  // 1. Refund committed before any download is authorised: accepted; nothing can be issued afterwards.
  const a = google(reader);
  const first = await paid(a, 'bank-ref-r1');
  assert.equal(await one(a, `select public.request_refund($1, 'change')`, [first]), 'refund_requested');
  await fails(as(a, `select public.issue_download($1, $2)`, [first, GET]), 'CN_NOT_PAID');
  assert.equal((await db.query<{ n: number }>(`select count(*)::int as n from public.download_attempts where order_id = $1`, [first])).rows[0].n, 0);
  // 2. Refund committed during a transfer, before receipt is verified: accepted; the later exact receipt is not
  //    verified; no new attempt; an issued-but-unstarted attempt cannot start.
  const b = google(other);
  const second = await paid(b, 'bank-ref-r2');
  const attempt = await one<string>(b, `select public.issue_download($1, $2)`, [second, GET]);
  const values = await attemptValues(attempt);
  // The attempt carries the registered source asset version's exact size and SHA-256.
  const [registered] = (await db.query<{ byte_length: number; sha256: string }>(`select v.byte_length, v.sha256 from public.asset_versions v
    join public.orders o on o.asset_version_id = v.id where o.id = $1`, [second])).rows;
  assert.deepEqual([Number(values.byte_length), values.sha256], [Number(registered.byte_length), registered.sha256]);
  await as(b, `select * from public.begin_download($1)`, [attempt]);
  assert.equal(await one(b, `select public.request_refund($1, 'change')`, [second]), 'refund_requested');
  assert.equal(await one(b, `select public.finish_download($1, $2, $3, false)`, [attempt, Number(values.byte_length), values.sha256]), false, 'a matching receipt after the refund hold is not verified');
  assert.equal((await db.query<{ state: string }>(`select state from public.download_attempts where id = $1`, [attempt])).rows[0].state, 'ambiguous');
  assert.equal((await db.query<{ first_receipt_at: Date | null }>(`select first_receipt_at from public.orders where id = $1`, [second])).rows[0].first_receipt_at, null);
  await fails(as(b, `select public.issue_download($1, $2)`, [second, GET]), 'CN_NOT_PAID');
  const c = google(randomUUID());
  await db.query(`insert into auth.users (id, email) values ($1, 'c@example.test')`, [c.sub]);
  const third = await paid(c, 'bank-ref-r3');
  const pending = await one<string>(c, `select public.issue_download($1, $2)`, [third, GET]);
  assert.equal(await one(c, `select public.request_refund($1, 'change')`, [third]), 'refund_requested');
  await fails(as(c, `select * from public.begin_download($1)`, [pending]), 'CN_ATTEMPT_UNUSABLE');
  // 3. Verified receipt committed first: change of mind is refused; a remedy request is accepted.
  const d = google(randomUUID());
  await db.query(`insert into auth.users (id, email) values ($1, 'd@example.test')`, [d.sub]);
  const fourth = await paid(d, 'bank-ref-r4');
  const done = await one<string>(d, `select public.issue_download($1, $2)`, [fourth, GET]);
  const [object] = await as<{ object_path: string; byte_length: number; sha256: string }>(d, `select * from public.begin_download($1)`, [done]);
  assert.equal(object.sha256, registered.sha256, 'the signed object is the registered source file');
  assert.equal(await one(d, `select public.finish_download($1, $2, $3, false)`, [done, Number(object.byte_length), object.sha256]), true);
  await fails(as(d, `select public.request_refund($1, 'change')`, [fourth]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(d, `select public.request_refund($1, 'remedy')`, [fourth]), 'refund_requested');
  await db.close();
});

// Diary series (DEC-069, migration 12). Synthetic products only; the series shape matches the owner's 55 editions.
const seriesColours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'];
const seriesEditions = () => {
  const out: { months: number; dated: boolean; from?: number; to?: number; colour: string }[] = [];
  for (const colour of seriesColours) out.push({ months: 6, dated: false, colour });
  for (let y = 1; y <= 5; y += 1) for (const colour of seriesColours) {
    out.push({ months: y * 12, dated: true, from: 2027, to: 2026 + y, colour });
    out.push({ months: y * 12, dated: false, colour });
  }
  return out;
};
const PRICES = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 } as Record<number, number>;

async function seriesFixture() {
  const base = await fixture();
  const { one, operator } = base;
  const staff = await operator();
  const make = async (title: string, details: Record<string, unknown>, category = 'diary') => (await one<{ slug: string }>(staff,
    `select public.studio_create_product($1, $2, $3, 'TEST ONLY', null, null, $4::jsonb)`, [randomUUID(), category, title, JSON.stringify(details)])).slug;
  const slugs: string[] = [];
  for (const e of seriesEditions()) {
    slugs.push(await make(`TEST ONLY diary ${e.months} ${e.dated ? 'dated' : 'undated'} ${e.colour}`, e.dated
      ? { duration_months: e.months, dated: true, year_from: e.from, month_from: 1, year_to: e.to, month_to: 12, colour: e.colour }
      : { duration_months: e.months, dated: false, colour: e.colour }));
  }
  return { ...base, staff, make, slugs };
}

test('SERIES-01: explicit membership — exact products only; other series, non-diaries, incomplete details and duplicate choices are refused atomically', async () => {
  const { db, as, one, staff, make, slugs } = await seriesFixture();
  const set = (who: Claims | null, add: string[], remove: string[] = [], series = 'coconenne-diary') =>
    one<number>(who, `select public.studio_set_series($1, $2, $3)`, [series, add, remove]);
  const members = async (series = 'coconenne-diary') => (await db.query<{ slug: string }>(`select slug from public.products where series = $1 order by slug`, [series])).rows.map((r) => r.slug);
  // An unrelated diary with the same duration/format/colour as a member, and one without a colour.
  const lookalike = await make('TEST ONLY another 1-year undated sage diary', { duration_months: 12, dated: false, colour: 'sage' });
  const incomplete = await make('TEST ONLY diary without colour', { duration_months: 12, dated: false });
  // Nothing is grouped by default: no product has a series after migration 12.
  assert.deepEqual(await members(), []);
  // Only operators: customers are refused in SQL, anonymous callers have no privilege.
  await fails(as(google(reader), `select public.studio_set_series('coconenne-diary', $1, '{}')`, [slugs.slice(0, 1)]), 'CN_ADMIN_REQUIRED');
  await fails(as(null, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [slugs.slice(0, 1)]), 'permission denied');
  // The 55 editions, exactly; repeating changes nothing.
  assert.equal(Number(await set(staff, slugs)), 55);
  assert.equal(Number(await set(staff, slugs)), 0);
  assert.deepEqual(await members(), [...slugs].sort());
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.audit_events where kind = 'product_series'`)).rows[0].n), 1);
  // A second product with an existing member's choice, a product without details, a workbook, an unknown slug: refused, nothing changes.
  await fails(as(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [[lookalike]]), 'CN_SERIES_DUPLICATE');
  await fails(as(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [[incomplete]]), 'CN_SERIES_DETAILS');
  await fails(as(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [['test-workbook']]), 'CN_SERIES_NOT_DIARY');
  await fails(as(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [[slugs[0], 'missing-product']]), 'CN_PRODUCT_NOT_FOUND');
  await fails(as(staff, `select public.studio_set_series('Bad Code', $1, '{}')`, [[lookalike]]), 'CN_SERIES_INVALID');
  // Another series cannot take a member.
  await fails(as(staff, `select public.studio_set_series('other-diary', $1, '{}')`, [[slugs[0]]]), 'CN_SERIES_CONFLICT');
  assert.equal((await members()).length, 55);
  assert.deepEqual(await members('other-diary'), []);
  // A member's details cannot be emptied while it is a member.
  await fails(db.query(`update public.products set colour = null where slug = $1`, [slugs[0]]), 'products_series_member');
  // Removing and re-adding one member (exact slugs only).
  assert.equal(Number(await set(staff, [], [slugs[0]])), 1);
  assert.equal((await members()).length, 54);
  assert.equal(Number(await set(staff, [slugs[0]])), 1);
  // Membership never changes status, price or files.
  assert.deepEqual((await db.query(`select distinct status, price_krw from public.products where series is not null`)).rows, [{ status: 'draft', price_krw: null }]);
  await db.close();
});

test('SERIES-02: series prices apply exactly as previewed — stale previews, missing durations and invalid prices change nothing; retries are safe; nothing is published', async () => {
  const { db, as, one, staff, slugs } = await seriesFixture();
  await one(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [slugs]);
  const prices = (overrides: Record<number, number> = {}) => JSON.stringify({ ...PRICES, ...overrides });
  const expectedNow = async () => JSON.stringify(Object.fromEntries((await db.query<{ slug: string; price_krw: number | null }>(
    `select slug, price_krw from public.products where series = 'coconenne-diary'`)).rows.map((r) => [r.slug, r.price_krw])));
  const apply = (who: Claims | null, p: string, e: string, series = 'coconenne-diary') =>
    one<number>(who, `select public.studio_series_prices($1, $2::jsonb, $3::jsonb)`, [series, p, e]);
  const snapshot = async () => (await db.query<{ slug: string; price_krw: number | null; status: string; duration_months: number }>(
    `select slug, price_krw, status, duration_months from public.products where series = 'coconenne-diary' order by slug`)).rows;
  // One member already priced by hand, as diary-000001 in production (10,000).
  await as(staff, `select public.studio_set_product_price($1, 10000)`, [slugs[5]]); // a 12-month edition
  const seen = await expectedNow();
  // Not for customers or anonymous callers.
  await fails(as(google(reader), `select public.studio_series_prices('coconenne-diary', $1::jsonb, $2::jsonb)`, [prices(), seen]), 'CN_ADMIN_REQUIRED');
  await fails(as(null, `select public.studio_series_prices('coconenne-diary', $1::jsonb, $2::jsonb)`, [prices(), seen]), 'permission denied');
  // Invalid tables and missing durations are refused before anything changes.
  const before = await snapshot();
  await fails(apply(staff, prices({ 12: 0 }), seen), 'CN_PRICE_INVALID');
  await fails(apply(staff, JSON.stringify({ ...PRICES, 12: 1.5 }), seen), 'CN_PRICE_INVALID');
  const { 60: _dropped, ...withoutFive } = PRICES;
  await fails(apply(staff, JSON.stringify(withoutFive), seen), 'CN_SERIES_PRICE_MISSING');
  // A stale preview: a price changed after the preview, or the member set changed.
  await as(staff, `select public.studio_set_product_price($1, 9999)`, [slugs[0]]);
  await fails(apply(staff, prices(), seen), 'CN_STALE_PREVIEW');
  assert.deepEqual((await snapshot()).filter((r) => r.slug !== slugs[0]), before.filter((r) => r.slug !== slugs[0]));
  const fresh = await expectedNow();
  const missingOne = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(fresh)).slice(1)));
  await fails(apply(staff, prices(), missingOne), 'CN_STALE_PREVIEW');
  await fails(apply(staff, prices(), JSON.stringify({ ...JSON.parse(fresh), 'not-a-member': null })), 'CN_STALE_PREVIEW');
  await fails(apply(staff, prices(), fresh, 'missing-series'), 'CN_SERIES_EMPTY');
  // Applying the reviewed preview: 54 change (the hand-priced 12-month edition already has 10,000).
  assert.equal(Number(await apply(staff, prices(), fresh)), 54);
  const after = await snapshot();
  assert.ok(after.every((r) => r.price_krw === PRICES[r.duration_months]));
  assert.ok(after.every((r) => r.status === 'draft'), 'pricing never publishes');
  // A retry of the same request (e.g. a lost response) changes nothing and succeeds.
  assert.equal(Number(await apply(staff, prices(), fresh)), 0);
  const audit = (await db.query<{ kind: string; n: number }>(`select kind, count(*)::int as n from public.audit_events where kind in ('product_price', 'series_prices') group by kind order by kind`)).rows;
  assert.deepEqual(audit, [{ kind: 'product_price', n: 2 + 54 }, { kind: 'series_prices', n: 1 }]);
  // Files, notices and accounts are untouched; catalog_sale still shows no drafts.
  assert.deepEqual((await as(null, `select slug from public.catalog_sale() where series is not null`)), []);
  await db.close();
});

test('SERIES-03: catalog_sale returns the series for published products only; an existing order keeps its price after a series price change', async () => {
  const { db, as, one, staff, slugs, order } = await seriesFixture();
  await one(staff, `select public.studio_set_series('coconenne-diary', $1, '{}')`, [slugs]);
  // Publish one member the way the database allows it to be orderable: cover, verified file, price, notices, account.
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    select id, 'test/diary.pdf', 10, $2, 'v1' from public.products where slug = $1 returning id`, [slugs[5], digest])).rows[0].id;
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  await db.query(`update public.products set current_asset_version_id = $1, cover_path = '/covers/test.jpg' where slug = $2`, [asset, slugs[5]]);
  await as(staff, `select public.studio_set_product_price($1, 10000)`, [slugs[5]]);
  await as(staff, `select public.set_product_status($1, 'published')`, [slugs[5]]);
  const sale = await as<{ slug: string; series: string | null; orderable: boolean; price_krw: number }>(null, `select slug, series, orderable, price_krw from public.catalog_sale()`);
  assert.deepEqual(sale.filter((r) => r.series).map((r) => [r.slug, r.series, r.orderable, r.price_krw]), [[slugs[5], 'coconenne-diary', true, 10000]]);
  assert.equal(sale.find((r) => r.slug === 'test-workbook')?.series, null);
  // An order placed at 10,000 keeps it when the series price changes.
  const id = await one<string>(google(reader), `select public.place_order($1, $2, '${ACCOUNT}', '${PAYER}', 10000)`, [slugs[5], BUY]);
  const seen = JSON.stringify(Object.fromEntries((await db.query<{ slug: string; price_krw: number | null }>(
    `select slug, price_krw from public.products where series = 'coconenne-diary'`)).rows.map((r) => [r.slug, r.price_krw])));
  await one(staff, `select public.studio_series_prices('coconenne-diary', $1::jsonb, $2::jsonb)`, [JSON.stringify({ ...PRICES, 12: 11000 }), seen]);
  assert.equal((await db.query<{ price_krw: number }>(`select price_krw from public.orders where id = $1`, [id])).rows[0].price_krw, 10000);
  assert.equal((await db.query<{ status: string }>(`select status from public.products where slug = $1`, [slugs[5]])).rows[0].status, 'published');
  void order;
  await db.close();
});

test('supabase/checks/diary_series_*.sql tell "not applied" from "applied" for migration 12; it writes no product, price, order or notice row', async () => {
  const state = readFileSync(join(root, 'supabase/checks/diary_series_state.sql'), 'utf8');
  const rows = readFileSync(join(root, 'supabase/checks/diary_series_rows.sql'), 'utf8');
  const read = async (db: PGlite, sql: string) => {
    const [row] = (await db.query<Record<string, unknown>>(sql)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' || value === null ? value : Number(value)));
  };
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261222000000') await db.exec(sql);
  // State before: a published, priced product and a draft diary, as in production.
  await db.query(`insert into public.products (slug, title, price_krw, description, cover_path) values ('test-before', 'Synthetic', 1000, 'TEST ONLY', '/covers/test.jpg')`);
  assert.deepEqual(await read(db, state), [false, 0, false, false, false, true, 0]);
  const counted = await read(db, rows);
  await assert.rejects(db.query(readFileSync(join(root, 'supabase/verify.sql'), 'utf8')), /series|catalog_sale/);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] >= '20261222000000') await db.exec(sql);
  assert.deepEqual(await read(db, state), [true, 2, true, true, false, true, 0]); // migration 13 does not change these
  assert.deepEqual(await read(db, rows), counted);
  await db.close();
});

// Bulk-registration batches and selective publication (DEC-070, migration 13). Synthetic data only.
const batchItem = (position: number, request = randomUUID(), extra: Record<string, unknown> = {}) => ({
  position, request, draft: { title: `TEST ONLY 상품 ${position}`, category: 'diary' },
  pdf_name: `test-${position}.pdf`, pdf_bytes: 10, pdf_sha256: digest, cover_name: `test-${position}.jpg`, cover_bytes: 5, cover_sha256: 'b'.repeat(64), ...extra,
});

test('BATCH-01: a batch records its items once, one tab runs it at a time, and its state is read from the products, covers and verified files', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const batch = randomUUID();
  const tabA = randomUUID();
  const tabB = randomUUID();
  const items = [batchItem(1), batchItem(2), batchItem(3)];
  const open = (tab: string, list = items, id = batch) => one<number>(staff, `select public.studio_import_open($1, 'TEST ONLY batch.csv', $2::jsonb, $3)`, [id, JSON.stringify(list), tab]);
  // Operators only.
  await fails(as(google(reader), `select public.studio_import_open($1, 'x', $2::jsonb, $3)`, [batch, JSON.stringify(items), tabA]), 'CN_ADMIN_REQUIRED');
  await fails(as(null, `select public.studio_import_open($1, 'x', $2::jsonb, $3)`, [batch, JSON.stringify(items), tabA]), 'permission denied');
  await fails(as(google(reader), `select * from public.studio_import_state($1)`, [batch]), 'CN_ADMIN_REQUIRED');
  assert.deepEqual(await as(google(reader), `select * from public.import_batches`), [], 'customers read no batch');
  assert.equal(Number(await open(tabA)), 3);
  // A second tab is refused while the first holds the lease; the same tab may reopen (a reload).
  await fails(open(tabB), 'CN_BATCH_BUSY');
  await fails(as(staff, `select public.studio_import_note($1, $2, null, null, null)`, [batch, tabB]), 'CN_BATCH_BUSY');
  assert.equal(Number(await open(tabA)), 3);
  // The same batch must name exactly the same items; a request id of another batch is refused.
  await fails(open(tabA, items.slice(0, 2)), 'CN_BATCH_CHANGED');
  await fails(open(tabA, [...items.slice(0, 2), batchItem(3)]), 'CN_BATCH_CHANGED');
  await fails(open(randomUUID(), [batchItem(1, items[0].request)], randomUUID()), 'CN_REQUEST_CONFLICT');
  await fails(open(tabA, [batchItem(1, randomUUID(), { pdf_sha256: 'not-a-hash' })], randomUUID()), 'CN_BATCH_INVALID');
  // Nothing exists yet: every item reports no product.
  type State = { item_no: number; slug: string | null; cover_set: boolean; asset_id: string | null; asset_matches: boolean; asset_verified: boolean; last_stage: string | null; last_error: string | null };
  const state = () => as<State>(staff, `select * from public.studio_import_state($1)`, [batch]);
  assert.deepEqual((await state()).map((r) => r.slug), [null, null, null]);
  // Item 1: created, cover set, matching file verified. Item 2: created with a different file (not the recorded one). Item 3: not created.
  const create = async (item: ReturnType<typeof batchItem>) => (await one<{ slug: string }>(staff,
    `select public.studio_create_product($1, 'diary', $2, 'TEST ONLY', null, null, '{}'::jsonb)`, [item.request, item.draft.title])).slug;
  const first = await create(items[0]);
  const second = await create(items[1]);
  const id = async (slug: string) => (await db.query<{ id: string }>(`select id from public.products where slug = $1`, [slug])).rows[0].id;
  await as(staff, `select public.studio_set_product_cover($1, $2)`, [first, `products/${await id(first)}/cover.jpg`]);
  const asset = await one<string>(staff, `select public.studio_register_asset($1, $2, 10, $3, null)`, [first, `products/${await id(first)}/file.pdf`, digest]);
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  await one(staff, `select public.studio_register_asset($1, $2, 11, $3, null)`, [second, `products/${await id(second)}/file.pdf`, 'c'.repeat(64)]);
  await as(staff, `select public.studio_import_note($1, $2, $3, 'pdf', 'CN_ASSET_UNVERIFIED')`, [batch, tabA, items[1].request]);
  const rows = await state();
  assert.deepEqual(rows.map((r) => [r.slug !== null, r.cover_set, r.asset_id !== null, r.asset_matches, r.asset_verified]),
    [[true, true, true, true, true], [true, false, true, false, false], [false, false, false, false, false]]);
  assert.deepEqual([rows[1].last_stage, rows[1].last_error], ['pdf', 'CN_ASSET_UNVERIFIED']);
  // A created item keeps its recorded draft and files on reopen; an uncreated one takes corrections.
  await open(tabA, [batchItem(1, items[0].request, { pdf_name: 'changed.pdf' }), items[1], batchItem(3, items[2].request, { pdf_name: 'fixed.pdf' })]);
  const names = (await db.query<{ pdf_name: string }>(`select pdf_name from public.import_batch_items where batch_id = $1 order by item_no`, [batch])).rows.map((r) => r.pdf_name);
  assert.deepEqual(names, ['test-1.pdf', 'test-2.pdf', 'fixed.pdf']);
  // Closing releases the lease; another tab can then take it. An expired lease can be taken too.
  await as(staff, `select public.studio_import_close($1, $2, 'stopped')`, [batch, tabA]);
  await as(staff, `select public.studio_import_close($1, $2, 'stopped')`, [batch, tabA]);
  assert.equal(Number(await open(tabB)), 3);
  await db.query(`update public.import_batches set lease_until = now() - interval '1 second' where id = $1`, [batch]);
  assert.equal(Number(await open(tabA)), 3);
  // Batches never change product status or prices.
  assert.deepEqual((await db.query(`select distinct status, price_krw from public.products where slug in ($1, $2)`, [first, second])).rows, [{ status: 'draft', price_krw: null }]);
  await db.close();
});

test('BATCH-02: selective publication re-checks each product, reports each outcome, never stops at one blocked product and is safe to repeat', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const make = async (title: string, price: number | null) => (await one<{ slug: string }>(staff,
    `select public.studio_create_product($1, 'diary', $2, 'TEST ONLY description', $3, null, '{}'::jsonb)`, [randomUUID(), title, price])).slug;
  const ready = await make('TEST ONLY ready', 10000);
  const noPrice = await make('TEST ONLY no price', null);
  const unverified = await make('TEST ONLY unverified', 10000);
  const id = async (slug: string) => (await db.query<{ id: string }>(`select id from public.products where slug = $1`, [slug])).rows[0].id;
  for (const slug of [ready, noPrice, unverified]) {
    await as(staff, `select public.studio_set_product_cover($1, $2)`, [slug, `products/${await id(slug)}/cover.jpg`]);
    const asset = await one<string>(staff, `select public.studio_register_asset($1, $2, 10, $3, null)`, [slug, `products/${await id(slug)}/file.pdf`, digest]);
    if (slug !== unverified) await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  }
  const publish = (who: Claims | null, slugs: string[]) => as<{ slug: string; outcome: string; code: string | null }>(who, `select * from public.studio_publish_products($1)`, [slugs]);
  await fails(publish(google(reader), [ready]), 'CN_ADMIN_REQUIRED');
  await fails(publish(null, [ready]), 'permission denied');
  await fails(publish(staff, [ready, ready]), 'CN_BATCH_INVALID');
  const first = await publish(staff, [noPrice, ready, unverified, 'missing-product', 'test-workbook']);
  assert.deepEqual(first.map((r) => [r.slug, r.outcome, r.code]), [
    [noPrice, 'blocked', 'CN_PRODUCT_INCOMPLETE'], [ready, 'published', null], [unverified, 'blocked', 'CN_ASSET_UNVERIFIED'],
    ['missing-product', 'not_found', 'CN_PRODUCT_NOT_FOUND'], ['test-workbook', 'already', null]]);
  // A retry (e.g. after a lost answer) changes nothing more.
  assert.deepEqual((await publish(staff, [ready])).map((r) => r.outcome), ['already']);
  assert.deepEqual((await db.query<{ slug: string; status: string }>(`select slug, status from public.products where slug in ($1, $2, $3) order by slug`, [ready, noPrice, unverified])).rows
    .map((r) => [r.slug, r.status]).sort(), [[noPrice, 'draft'], [ready, 'published'], [unverified, 'draft']].sort());
  // Without an active purchase notice nothing new publishes.
  await db.query(`update public.consent_documents set status = 'retired' where kind = 'purchase' and status = 'active'`);
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256)
    select current_asset_version_id, true, 10, $2 from public.products where slug = $1`, [unverified, digest]);
  assert.deepEqual((await publish(staff, [unverified])).map((r) => [r.outcome, r.code]), [['blocked', 'CN_NOTICE_REQUIRED']]);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.audit_events where kind = 'product_status'`)).rows[0].n), 1);
  await db.close();
});

test('supabase/checks/import_batches_*.sql tell "not applied" from "applied" for migration 13; it writes no product, order or notice row', async () => {
  const state = readFileSync(join(root, 'supabase/checks/import_batches_state.sql'), 'utf8');
  const rows = readFileSync(join(root, 'supabase/checks/diary_series_rows.sql'), 'utf8');
  const read = async (db: PGlite, sql: string) => {
    const [row] = (await db.query<Record<string, unknown>>(sql)).rows;
    return Object.values(row).map((value) => (typeof value === 'boolean' || value === null ? value : Number(value)));
  };
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261223000000') await db.exec(sql);
  await db.query(`insert into public.products (slug, title, price_krw, description, cover_path) values ('test-before', 'Synthetic', 1000, 'TEST ONLY', '/covers/test.jpg')`);
  assert.deepEqual(await read(db, state), [false, 0, false, false, 0]);
  const counted = await read(db, rows);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] === '20261223000000_import_batches.sql') await db.exec(sql);
  assert.deepEqual(await read(db, state), [true, 6, true, false, 0]);
  assert.deepEqual(await read(db, rows), counted);
  await db.close();
});

// ---------------------------------------------------------------------------------------------
// DEC-072: status changes from the product list (migration 13) and workbook languages (migration 14).

/** A product that passes every publish check (price, description, cover, verified file), as a draft. */
async function readyDraft(db: PGlite, one: <T>(who: Claims | null, sql: string, params?: unknown[]) => Promise<T>, as: (who: Claims | null, sql: string, params?: unknown[]) => Promise<unknown[]>, staff: Claims, title: string, category = 'diary') {
  const slug = (await one<{ slug: string }>(staff, `select public.studio_create_product($1, $2, $3, 'TEST ONLY description', 10000, null, '{}'::jsonb)`, [randomUUID(), category, title])).slug;
  const id = (await db.query<{ id: string }>(`select id from public.products where slug = $1`, [slug])).rows[0].id;
  await as(staff, `select public.studio_set_product_cover($1, $2)`, [slug, `products/${id}/cover.jpg`]);
  const asset = await one<string>(staff, `select public.studio_register_asset($1, $2, 10, $3, null)`, [slug, `products/${id}/file.pdf`, digest]);
  await db.query(`insert into public.asset_verifications (asset_version_id, ok, observed_bytes, observed_sha256) values ($1, true, 10, $2)`, [asset, digest]);
  return slug;
}

test('STATUS-01: bulk status changes need a verified operator; anon, customers and aal1 operators get nothing and change nothing', async () => {
  const { db, as, operator, verifiedSession } = await fixture();
  const set = (who: Claims | null, slugs: string[], status: string) => as(who, `select * from public.studio_set_products_status($1, $2)`, [slugs, status]);
  const before = (await db.query(`select slug, status from public.products order by slug`)).rows;
  await fails(set(null, ['test-workbook'], 'archived'), 'permission denied');
  await fails(set(google(reader), ['test-workbook'], 'archived'), 'CN_ADMIN_REQUIRED');
  // The operator's own account without the second factor (aal1), and an aal2 session the app never registered.
  await fails(set(google(admin), ['test-workbook'], 'archived'), 'CN_ADMIN_REQUIRED');
  await fails(set(await verifiedSession(admin, randomUUID()), ['test-workbook'], 'archived'), 'CN_ADMIN_REQUIRED');
  await fails(as(google(reader), `select * from public.studio_set_product_language($1, 'target', 'ja')`, [['test-workbook']]), 'CN_ADMIN_REQUIRED');
  await fails(as(null, `select * from public.studio_set_product_language($1, 'target', 'ja')`, [['test-workbook']]), 'permission denied');
  await fails(as(google(admin), `select * from public.studio_set_product_language($1, 'target', 'ja')`, [['test-workbook']]), 'CN_ADMIN_REQUIRED');
  // The private rule itself is not callable from the API.
  await fails(as(await operator(), `select private.publish_blocker(id) from public.products limit 1`), 'permission denied');
  assert.deepEqual((await db.query(`select slug, status from public.products order by slug`)).rows, before);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.audit_events where kind in ('product_status', 'product_language')`)).rows[0].n), 0);
  await db.close();
});

test('STATUS-02: exact targets, mixed and tampered lists, per-product outcomes, readiness re-checked at apply time, safe retries', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const set = (slugs: unknown, status: string) => as<{ slug: string; outcome: string; code: string | null; from_status: string | null }>(staff,
    `select * from public.studio_set_products_status($1, $2)`, [slugs, status]);
  const ready = await readyDraft(db, one, as, staff, 'TEST ONLY ready');
  const later = await readyDraft(db, one, as, staff, 'TEST ONLY loses its price after preview');
  const third = await readyDraft(db, one, as, staff, 'TEST ONLY published from the batch page');
  // Malformed requests change nothing: unknown status, empty, duplicate, null entries, over 300.
  await fails(set([ready], 'deleted'), 'CN_INVALID_STATUS');
  await fails(set([], 'draft'), 'CN_BATCH_INVALID');
  await fails(set([ready, ready], 'draft'), 'CN_BATCH_INVALID');
  await fails(set([ready, null], 'draft'), 'CN_BATCH_INVALID');
  await fails(set(Array.from({ length: 301 }, (_, i) => `x-${i}`), 'draft'), 'CN_BATCH_INVALID');
  // "Preview": both are publishable now. Then one loses its price before the change is applied.
  assert.deepEqual((await db.query<{ code: string | null }>(`select private.publish_blocker(id) as code from public.products where slug in ($1, $2)`, [ready, later])).rows.map((r) => r.code), [null, null]);
  await db.query(`update public.products set price_krw = null where slug = $1`, [later]);
  const first = await set([ready, later, 'test-draft', 'test-workbook', 'missing-product'], 'published');
  assert.deepEqual(first.map((r) => [r.slug, r.outcome, r.code, r.from_status]), [
    [ready, 'changed', null, 'draft'], [later, 'blocked', 'CN_PRODUCT_INCOMPLETE', 'draft'], ['test-draft', 'blocked', 'CN_PRODUCT_INCOMPLETE', 'draft'],
    ['test-workbook', 'already', null, 'published'], ['missing-product', 'not_found', 'CN_PRODUCT_NOT_FOUND', null]]);
  // A retry after a lost answer changes nothing more and adds no audit row.
  assert.deepEqual((await set([ready], 'published')).map((r) => r.outcome), ['already']);
  // Draft and archive need no readiness; archived products can be restored to draft, and publishing re-checks again.
  assert.deepEqual((await set([ready, later], 'archived')).map((r) => [r.outcome, r.from_status]), [['changed', 'published'], ['changed', 'draft']]);
  assert.deepEqual((await set([later], 'draft')).map((r) => [r.outcome, r.from_status]), [['changed', 'archived']]);
  assert.deepEqual((await set([later], 'published')).map((r) => [r.outcome, r.code]), [['blocked', 'CN_PRODUCT_INCOMPLETE']]);
  // The batch page's publish call uses the same rule and keeps its wording.
  assert.deepEqual((await as<{ outcome: string }>(staff, `select * from public.studio_publish_products($1)`, [[third]])).map((r) => r.outcome), ['published']);
  // Without an active purchase notice nothing publishes, even a product that was published before.
  await db.query(`update public.consent_documents set status = 'retired' where kind = 'purchase' and status = 'active'`);
  assert.deepEqual((await set([ready], 'published')).map((r) => [r.outcome, r.code]), [['blocked', 'CN_NOTICE_REQUIRED']]);
  // Status changes never touch price, series or files.
  const row = (await db.query<{ price_krw: number; series: string | null; current_asset_version_id: string | null }>(`select price_krw, series, current_asset_version_id from public.products where slug = $1`, [ready])).rows[0];
  assert.equal(row.price_krw, 10000); assert.equal(row.series, null); assert.ok(row.current_asset_version_id);
  const audits = (await db.query<{ detail: { slug: string; from: string; to: string; bulk: boolean } }>(`select detail from public.audit_events where kind = 'product_status' order by id`)).rows.map((r) => r.detail);
  assert.deepEqual(audits.map((d) => [d.slug, d.from, d.to, d.bulk]), [[ready, 'draft', 'published', true], [ready, 'published', 'archived', true], [later, 'draft', 'archived', true], [later, 'archived', 'draft', true], [third, 'draft', 'published', true]]);
  await db.close();
});

test('STATUS-03: archiving or unpublishing keeps orders, payment confirmation, purchased access and download history', async () => {
  const { db, as, one, operator, order, issue } = await fixture();
  const staff = await operator();
  const me = google(reader, randomUUID());
  const paid = await order(me);
  const waiting = await order(google(other, randomUUID()));
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-status', 1234)`, [paid]);
  const attempt = await issue(me, paid);
  const history = async () => (await as<{ id: string }>(me, `select id from public.download_attempts where order_id = $1`, [paid])).length;
  assert.equal(await history(), 1);
  for (const status of ['archived', 'draft']) {
    assert.deepEqual((await as<{ outcome: string }>(staff, `select * from public.studio_set_products_status($1, $2)`, [['test-workbook'], status])).map((r) => r.outcome), ['changed']);
    // Not for sale any more: hidden from the catalog and new orders are refused.
    assert.deepEqual((await as<{ slug: string }>(null, `select slug from public.catalog_sale()`)).filter((r) => r.slug === 'test-workbook'), []);
    await fails(order(google(reader, randomUUID())), 'CN_');
    // The buyer still sees the order with its snapshot, keeps the download history and can download again.
    const [mine] = await as<{ title_snapshot: string; price_krw: number; status: string }>(me, `select title_snapshot, price_krw, status from public.orders where id = $1`, [paid]);
    assert.deepEqual([mine.title_snapshot, mine.price_krw, mine.status], ['Synthetic test workbook', 1234, 'paid']);
    assert.ok((await history()) >= 1);
    await db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where order_id = $1`, [paid]);
    assert.ok(await issue(me, paid));
  }
  // An order placed before archiving can still be confirmed (existing policy: confirmation follows the order, not the product).
  assert.equal(await one(staff, `select public.confirm_payment($1, 'bank-ref-test-status-2', 1234)`, [waiting]), 'confirmed');
  assert.ok(attempt);
  await db.close();
});

test('LANG-01: workbook languages — separate target and explanation fields, extensible vocabulary, workbooks only, nothing inferred or backfilled', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  // After migration 14 no product has a language (no backfill), and the vocabulary is public.
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.products where target_language is not null or explanation_language is not null`)).rows[0].n), 0);
  assert.deepEqual((await as<{ code: string }>(null, `select code from public.product_languages order by sort_order`)).map((r) => r.code), ['ja', 'en', 'fr', 'de', 'es', 'ko']);
  await fails(as(staff, `insert into public.product_languages (code, name) values ('it', '이탈리아어')`), 'permission denied');
  const diary = (await one<{ slug: string }>(staff, `select public.studio_create_product($1, 'diary', 'TEST ONLY diary', null, null, null, '{}'::jsonb)`, [randomUUID()])).slug;
  const japanese = (await one<{ slug: string }>(staff, `select public.studio_create_product($1, 'handwriting', 'TEST ONLY 일본어 손글씨', null, null, null, '{}'::jsonb)`, [randomUUID()])).slug;
  const set = (slugs: string[], field: string, code: string | null) => as<{ slug: string; outcome: string; previous: string | null }>(staff,
    `select * from public.studio_set_product_language($1, $2, $3)`, [slugs, field, code]);
  await fails(set([japanese], 'level', 'ja'), 'CN_LANGUAGE_INVALID');
  await fails(set([japanese], 'target', 'jp'), 'CN_LANGUAGE_INVALID');
  await fails(set([japanese, japanese], 'target', 'ja'), 'CN_BATCH_INVALID');
  // Target and explanation are separate: a Japanese workbook with Korean explanations.
  assert.deepEqual((await set([japanese, 'test-workbook', diary, 'missing'], 'target', 'ja')).map((r) => [r.outcome, r.previous]),
    [['changed', null], ['changed', null], ['not_workbook', null], ['not_found', null]]);
  assert.deepEqual((await set([japanese], 'explanation', 'ko')).map((r) => r.outcome), ['changed']);
  assert.deepEqual((await set([japanese], 'explanation', 'ko')).map((r) => r.outcome), ['already']);
  const row = async (slug: string) => (await db.query<{ target_language: string | null; explanation_language: string | null }>(`select target_language, explanation_language from public.products where slug = $1`, [slug])).rows[0];
  assert.deepEqual(await row(japanese), { target_language: 'ja', explanation_language: 'ko' });
  assert.deepEqual(await row('test-workbook'), { target_language: 'ja', explanation_language: null });
  assert.deepEqual(await row(diary), { target_language: null, explanation_language: null });
  // A future Korean workbook explained in English is just another pair of codes; clearing sets 미설정 again.
  assert.deepEqual((await set(['test-workbook'], 'target', null)).map((r) => [r.outcome, r.previous]), [['changed', 'ja']]);
  // A product with languages cannot silently become a diary; the values must be cleared first.
  await fails(db.query(`update public.products set category_id = (select id from public.product_categories where code = 'diary') where slug = $1`, [japanese]), 'CN_LANGUAGE_NOT_WORKBOOK');
  await fails(db.query(`update public.products set target_language = 'ja' where slug = $1`, [diary]), 'CN_LANGUAGE_NOT_WORKBOOK');
  // API roles cannot write the columns directly; only the audited function can.
  await fails(as(staff, `update public.products set target_language = 'en' where slug = $1`, [japanese]), 'permission denied');
  const audits = (await db.query<{ detail: { slug: string; field: string; from: string | null; to: string | null } }>(`select detail from public.audit_events where kind = 'product_language' order by id`)).rows.map((r) => r.detail);
  assert.deepEqual(audits.map((d) => [d.slug, d.field, d.from, d.to]), [[japanese, 'target', null, 'ja'], ['test-workbook', 'target', null, 'ja'], [japanese, 'explanation', null, 'ko'], ['test-workbook', 'target', 'ja', null]]);
  await db.close();
});

test('supabase/checks/workbook_languages_state.sql tells "not applied" from "applied" for migration 14; it writes no product row', async () => {
  const state = readFileSync(join(root, 'supabase/checks/workbook_languages_state.sql'), 'utf8');
  const read = async (db: PGlite) => Object.values((await db.query<Record<string, unknown>>(state)).rows[0]).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261224000000') await db.exec(sql);
  await db.query(`insert into public.products (slug, title) values ('test-before', 'Synthetic workbook')`);
  const before = (await db.query(`select * from public.products order by slug`)).rows;
  assert.deepEqual(await read(db), [false, 0, false, false, 0, 0]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] >= '20261224000000') await db.exec(sql);
  assert.deepEqual(await read(db), [true, 6, true, false, 0, 1]);
  assert.deepEqual((await db.query<Record<string, unknown>>(`select * from public.products order by slug`)).rows.map(({ target_language, explanation_language, ...rest }) => (assert.equal(target_language, null), assert.equal(explanation_language, null), rest)), before);
  await db.close();
});

// DEC-082 (migration 15): who downloaded and how often, for verified operators only. All identities are synthetic.
test('DL-CUSTOMERS-01: download attempts with customer identity, search, result filter, per-customer totals and paging; operator only; read-only', async () => {
  const { db, as, one, operator, asset } = await fixture();
  const product = (await db.query<{ id: string }>(`select id from public.products where slug = 'test-workbook'`)).rows[0].id;
  const second = (await db.query<{ id: string }>(`insert into public.products (slug, title) values ('test-second', 'Synthetic second workbook') returning id`)).rows[0].id;
  const [alpha, beta, gamma, delta] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values
    ($1, 'alpha.synthetic.customer.with.a.long.address@example.test', '{"full_name":"합성 고객 가"}'),
    ($2, 'beta@example.test', '{}'), ($3, null, '{"full_name":"합성 고객 다"}'), ($4, 'delta@example.test', '{"full_name":"합성 고객 라"}')`, [alpha, beta, gamma, delta]);
  // The sign-up trigger made the profiles; beta has no name, gamma no email (both shown as unavailable, never invented).
  const addOrder = async (user: string, productId: string, number: string) => (await db.query<{ id: string }>(
    `insert into public.orders (order_number, user_id, product_id, asset_version_id, title_snapshot, price_krw, status, paid_at)
     values ($1, $2, $3, $4, 'Synthetic test workbook', 1234, 'paid', now()) returning id`, [number, user, productId, asset])).rows[0].id;
  const attempt = (order: string, user: string, state: string, createdKst: string, expires = `$5::timestamp at time zone 'Asia/Seoul' + interval '2 minutes'`) => db.query(
    `insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, state, created_at, expires_at, received_at, byte_length, sha256)
     values ($1, $2, gen_random_uuid(), $3, $4, $5::timestamp at time zone 'Asia/Seoul', ${expires},
       case when $4 = 'receipt_verified' then $5::timestamp at time zone 'Asia/Seoul' + interval '30 seconds' end, 10, $6)`,
    [order, user, asset, state, createdKst, digest]);
  const a1 = await addOrder(alpha, product, 'CN-261201-AAAA0001');
  const a2 = await addOrder(alpha, second, 'CN-261201-AAAA0002');
  const b1 = await addOrder(beta, product, 'CN-261202-BBBB0001');
  const g1 = await addOrder(gamma, product, 'CN-261203-CCCC0001');
  const d1 = await addOrder(delta, product, 'CN-261204-DDDD0001');
  await attempt(a1, alpha, 'receipt_verified', '2026-12-01 10:00');        // one order received twice:
  await attempt(a1, alpha, 'receipt_verified', '2026-12-02 10:00');        //   1 order, 2 attempts, 2 receipts
  await attempt(a2, alpha, 'failed', '2026-12-03 10:00');
  await attempt(a1, alpha, 'receipt_verified', '2026-11-30 23:59');        // outside the range (previous KST day)
  await attempt(b1, beta, 'issued', '2026-12-02 11:00');                   // expired before starting: unverified
  await attempt(b1, beta, 'transferring', '2026-12-04 11:00', `now() + interval '1 day'`); // still pending
  await attempt(g1, gamma, 'receipt_verified', '2026-12-05 12:00');
  for (let i = 0; i < 30; i++) await attempt(d1, delta, i % 3 ? 'failed' : 'ambiguous', `2026-12-0${1 + (i % 9)} 0${i % 10}:${String(10 + i).padStart(2, '0')}`);
  const before = Number((await db.query<{ n: number }>(`select count(*)::int as n from public.download_attempts`)).rows[0].n);

  type Args = { product?: string | null; result?: string | null; search?: string | null; customer?: string | null; asc?: boolean; offset?: number; limit?: number };
  const attempts = (who: Claims, a: Args = {}, from = '2026-12-01', to = '2026-12-10') => one<Record<string, any>>(who,
    `select public.studio_download_attempts($1::date, $2::date, $3, $4, $5, $6::uuid, $7, $8, $9)`,
    [from, to, a.product ?? null, a.result ?? null, a.search ?? null, a.customer ?? null, a.asc ?? false, a.offset ?? 0, a.limit ?? 25]);
  const customers = (who: Claims, a: Args = {}) => one<Record<string, any>>(who,
    `select public.studio_download_customers('2026-12-01'::date, '2026-12-10'::date, $1, $2, $3, $4::uuid, $5, $6)`,
    [a.product ?? null, a.result ?? null, a.search ?? null, a.customer ?? null, a.offset ?? 0, a.limit ?? 25]);

  // Access: signed out, customers and operators without a verified Studio session get nothing; the helper is never callable.
  await fails(as(null, `select public.studio_download_attempts('2026-12-01', '2026-12-10')`), 'permission denied');
  await fails(as(null, `select public.studio_download_customers('2026-12-01', '2026-12-10')`), 'permission denied');
  await fails(attempts(google(alpha)), 'CN_ADMIN_REQUIRED');
  await fails(customers(google(alpha)), 'CN_ADMIN_REQUIRED');
  await fails(attempts(google(admin)), 'CN_ADMIN_REQUIRED');
  await fails(customers(google(admin)), 'CN_ADMIN_REQUIRED');
  const staff = await operator();
  await fails(as(staff, `select * from private.studio_download_scope('2026-12-01', '2026-12-10', null, null, null, null)`), 'permission denied');
  // Customers still cannot read other people's attempts or emails directly.
  assert.equal((await as(google(beta), `select * from public.download_attempts where user_id <> $1`, [beta])).length, 0);
  await fails(as(google(beta), `select email from auth.users`), 'permission denied');

  // Everything in range: 3 + 2 + 1 + 30 attempts (the Nov 30 one is outside), 4 customers, 5 orders, 3 receipts.
  const all = await customers(staff);
  assert.deepEqual(all.totals, { customers: 4, orders: 5, attempts: 36, verified: 3 });
  assert.equal(all.total, 4);
  const row = (list: any, id: string) => list.rows.find((r: any) => r.id === id);
  assert.deepEqual(['name', 'email', 'orders', 'attempts', 'verified'].map((k) => row(all, alpha)[k]),
    ['합성 고객 가', 'alpha.synthetic.customer.with.a.long.address@example.test', 2, 3, 2]);
  assert.equal(new Date(row(all, alpha).last_received_at).toISOString(), '2026-12-02T01:00:30.000Z'); // Dec 2 10:00:30 KST
  // Missing identity is reported as missing.
  assert.deepEqual([row(all, beta).name, row(all, beta).email, row(all, beta).verified, row(all, beta).last_received_at], [null, 'beta@example.test', 0, null]);
  assert.deepEqual([row(all, gamma).name, row(all, gamma).email], ['합성 고객 다', null]);

  // Search: one order number → 1 order, 2 attempts, 2 confirmed receipts (the owner's example).
  const one1 = await customers(staff, { search: 'aaaa0001' });
  assert.deepEqual(one1.totals, { customers: 1, orders: 1, attempts: 2, verified: 2 });
  assert.deepEqual([one1.rows[0].orders, one1.rows[0].attempts, one1.rows[0].verified], [1, 2, 2]);
  // Case-insensitive email and name matches; wildcard characters are literal.
  assert.deepEqual((await customers(staff, { search: 'ALPHA.SYNTHETIC' })).totals, { customers: 1, orders: 2, attempts: 3, verified: 2 });
  assert.deepEqual((await customers(staff, { search: '고객 라' })).totals, { customers: 1, orders: 1, attempts: 30, verified: 0 });
  assert.equal((await customers(staff, { search: '%' })).total, 0);
  assert.equal((await customers(staff, { search: '_' })).total, 0);
  assert.equal((await customers(staff, { search: '   ' })).total, 4); // blank search = no search
  // Search combined with the result filter and the date range.
  assert.deepEqual((await customers(staff, { search: 'alpha', result: 'verified' })).totals, { customers: 1, orders: 1, attempts: 2, verified: 2 });
  assert.deepEqual((await customers(staff, { search: 'alpha', result: 'unverified' })).totals, { customers: 1, orders: 1, attempts: 1, verified: 0 });
  assert.equal((await attempts(staff, { search: 'alpha' }, '2026-12-02', '2026-12-02')).total, 1);
  // Result categories match the dashboard: pending = not yet expired; unverified = failed, ambiguous or expired.
  assert.deepEqual((await customers(staff, { result: 'pending' })).rows.map((r: any) => [r.id, r.attempts]), [[beta, 1]]);
  assert.deepEqual((await customers(staff, { result: 'unverified' })).totals, { customers: 3, orders: 3, attempts: 32, verified: 0 });
  assert.equal((await attempts(staff, { result: 'verified' })).total, 3);
  // Product filter.
  assert.deepEqual((await customers(staff, { product: 'test-second' })).totals, { customers: 1, orders: 1, attempts: 1, verified: 0 });

  // Attempts: identity on every row; paging over the full matching set, both orders, without overlap.
  const page1 = await attempts(staff);
  const page2 = await attempts(staff, { offset: 25 });
  assert.equal(page1.total, 36);
  assert.deepEqual([page1.rows.length, page2.rows.length], [25, 11]);
  const ids = [...page1.rows, ...page2.rows].map((r: any) => r.id);
  assert.equal(new Set(ids).size, 36);
  const times = [...page1.rows, ...page2.rows].map((r: any) => Date.parse(r.created_at));
  assert.ok(times.every((t, i) => i === 0 || t <= times[i - 1]), 'newest first');
  const asc = await attempts(staff, { asc: true, limit: 100 });
  assert.equal(asc.rows.length, 36);
  assert.ok(asc.rows.every((r: any, i: number) => i === 0 || Date.parse(r.created_at) >= Date.parse(asc.rows[i - 1].created_at)), 'oldest first');
  const alphaRow = [...page1.rows, ...page2.rows].find((r: any) => r.order_number === 'CN-261201-AAAA0001');
  assert.deepEqual(alphaRow.customer, { id: alpha, name: '합성 고객 가', email: 'alpha.synthetic.customer.with.a.long.address@example.test' });
  // One customer's attempts (the detail view keeps the other filters).
  const mine = await attempts(staff, { customer: alpha, limit: 100 });
  assert.deepEqual([mine.total, new Set(mine.rows.map((r: any) => r.customer.id)).size], [3, 1]);
  assert.equal((await attempts(staff, { customer: alpha, result: 'verified' })).total, 2);
  const deltaPage2 = await customers(staff, { customer: delta });
  assert.deepEqual([deltaPage2.total, deltaPage2.rows[0].attempts], [1, 30]);
  // Customer list paging.
  const c1 = await customers(staff, { limit: 3 });
  const c2 = await customers(staff, { limit: 3, offset: 3 });
  assert.deepEqual([c1.total, c1.rows.length, c2.rows.length], [4, 3, 1]);
  assert.equal(new Set([...c1.rows, ...c2.rows].map((r: any) => r.id)).size, 4);

  // Invalid input is refused.
  await fails(attempts(staff, { result: 'clicked' }), 'CN_FILTER_INVALID');
  await fails(attempts(staff, { search: 'x'.repeat(101) }), 'CN_FILTER_INVALID');
  await fails(attempts(staff, { limit: 500 }), 'CN_PAGE_INVALID');
  await fails(attempts(staff, { offset: -1 }), 'CN_PAGE_INVALID');
  await fails(attempts(staff, {}, '2026-12-10', '2026-12-01'), 'CN_RANGE_INVALID');
  await fails(customers(staff, { product: 'no-such-product' }), 'CN_PRODUCT_NOT_FOUND');

  // Read-only: no attempt, order or audit row was written.
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.download_attempts`)).rows[0].n), before);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.audit_events where kind like '%download%'`)).rows[0].n), 0);
  await db.close();
});

test('supabase/checks/studio_download_customers_state.sql tells "not applied" from "applied" for migration 15; it changes no order or attempt', async () => {
  const state = readFileSync(join(root, 'supabase/checks/studio_download_customers_state.sql'), 'utf8');
  const read = async (db: PGlite) => Object.values((await db.query<Record<string, unknown>>(state)).rows[0]).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261225000000') await db.exec(sql);
  const tables = async () => JSON.stringify([(await db.query(`select * from public.orders order by id`)).rows, (await db.query(`select * from public.download_attempts order by id`)).rows]);
  const before = await tables();
  assert.deepEqual(await read(db), [false, false, false, false, false, false, 0]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] >= '20261225000000') await db.exec(sql);
  assert.deepEqual(await read(db), [true, true, true, false, false, false, 0]);
  assert.equal(await tables(), before);
  await db.close();
});

// DEC-082 timeline: client-reported PDF 저장 clicks and the Studio activity reader. All identities are synthetic.
test('DL-ACTIVITY-01: PDF 저장 clicks — own verified attempt and session only, retries once, clicks separate, cap; timeline counts and paging; operator only; counts and refund state unchanged', async () => {
  const { db, as, one, order, issue, operator } = await fixture();
  const session = randomUUID();
  const me = google(reader, session);
  const staff = await operator();
  const id = await order(me);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-test-save', 1234)`, [id]);
  const receive = async () => {
    const attempt = await issue(me, id);
    await as(me, `select * from public.begin_download($1)`, [attempt]);
    assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [attempt, digest]), true);
    return attempt;
  };
  const save = (who: Claims | null, attempt: string, event = randomUUID()) => one<boolean>(who, `select public.record_download_save($1, $2)`, [attempt, event]);

  // A pending (not yet verified) attempt cannot be "saved".
  const pending = await issue(me, id);
  await fails(save(me, pending), 'CN_RECEIPT_REQUIRED');
  await one(me, `select public.finish_download($1, null, null, true)`, [pending]); // ends it (failed)
  // Two verified receipts of one order.
  const first = await receive();
  const second = await receive();
  // Distinct, realistic times (the steps above ran within the same millisecond): request, then receipt 30 s later.
  await db.query(`update public.download_attempts set created_at = now() - interval '2 hours', received_at = now() - interval '2 hours' + interval '30 seconds' where id = $1`, [first]);
  await db.query(`update public.download_attempts set created_at = now() - interval '1 hour', received_at = now() - interval '1 hour' + interval '30 seconds' where id = $1`, [second]);
  await db.query(`update public.download_attempts set created_at = now() - interval '3 hours' where id = $1`, [pending]);
  const snapshot = async () => JSON.stringify([
    (await db.query(`select id, status, first_receipt_at, refund_requested_at from public.orders where id = $1`, [id])).rows,
    (await db.query(`select id, state, received_at from public.download_attempts where order_id = $1 order by id`, [id])).rows]);
  const before = await snapshot();

  // Forged and cross-customer reports are refused; nothing is recorded.
  await fails(as(null, `select public.record_download_save($1, $2)`, [second, randomUUID()]), 'permission denied');
  await fails(save(google(other), second), 'CN_ATTEMPT_NOT_FOUND');          // another customer
  await fails(save(google(reader), second), 'CN_ATTEMPT_OTHER_SESSION');      // same customer, another session/device
  await fails(save(me, randomUUID()), 'CN_ATTEMPT_NOT_FOUND');                // no such attempt
  await fails(as(me, `select public.record_download_save($1, null)`, [second]), 'CN_ATTEMPT_NOT_FOUND');
  await fails(as(me, `insert into public.download_save_events (attempt_id, order_id, user_id, client_event) values ($1, $2, $3, gen_random_uuid())`, [second, id, reader]), 'permission denied');
  await fails(as(me, `select * from public.download_save_events`), 'permission denied');
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.download_save_events`)).rows[0].n), 0);

  // One click, retried with the same event id: one row. A second deliberate click: a second row.
  const click = randomUUID();
  assert.equal(await save(me, second, click), true);
  assert.equal(await save(me, second, click), true);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.download_save_events`)).rows[0].n), 1);
  // Rows are append-only and minimal (ids and time only).
  const [row] = (await db.query<Record<string, unknown>>(`select * from public.download_save_events`)).rows;
  assert.deepEqual(Object.keys(row).sort(), ['attempt_id', 'client_event', 'id', 'order_id', 'reported_at', 'user_id']);
  await fails(db.query(`delete from public.download_save_events`), 'CN_APPEND_ONLY');
  await fails(db.query(`update public.download_save_events set reported_at = now()`), 'CN_APPEND_ONLY');
  // Saving changed no order or attempt and created no attempt; refund state is untouched.
  assert.equal(await snapshot(), before);

  const activity = (who: Claims, a: { customer?: string | null; search?: string | null; result?: string | null; asc?: boolean; offset?: number; limit?: number } = {}) =>
    one<Record<string, any>>(who, `select public.studio_download_activity(current_date - 1, current_date + 1, null, $1, $2, $3::uuid, $4, $5, $6)`,
      [a.result ?? null, a.search ?? null, a.customer ?? null, a.asc ?? true, a.offset ?? 0, a.limit ?? 25]);
  const customers = (who: Claims) => one<Record<string, any>>(who, `select public.studio_download_customers(current_date - 1, current_date + 1)`);
  // Access: signed out, customers and aal1 operators get nothing.
  await fails(as(null, `select public.studio_download_activity(current_date, current_date)`), 'permission denied');
  await fails(activity(me), 'CN_ADMIN_REQUIRED');
  await fails(activity(google(admin)), 'CN_ADMIN_REQUIRED');

  // The owner's example: 1 order, 2 verified attempts (+ the failed one), 2 receipts, and a separate save-click event.
  const c = await customers(staff);
  const mine = c.rows.find((r: any) => r.id === reader);
  assert.deepEqual([mine.orders, mine.attempts, mine.verified], [1, 3, 2]);
  const verifiedOnly = await one<Record<string, any>>(staff, `select public.studio_download_customers(current_date - 1, current_date + 1, null, 'verified')`);
  assert.deepEqual(verifiedOnly.totals, { customers: 1, orders: 1, attempts: 2, verified: 2 });
  const timeline = await activity(staff, { result: 'verified' });
  assert.deepEqual(timeline.counts, { events: 5, requests: 2, receipts: 2, saves: 1 });
  assert.deepEqual(timeline.rows.map((r: any) => r.kind), ['request', 'receipt', 'request', 'receipt', 'save']);
  assert.ok(timeline.rows.every((r: any, i: number) => i === 0 || Date.parse(r.at) >= Date.parse(timeline.rows[i - 1].at)), 'chronological');
  assert.equal(timeline.rows[4].attempt_id, second);
  assert.equal(timeline.rows[4].customer.id, reader);
  assert.ok(timeline.saves_since);
  // All results: the failed attempt adds its request only.
  assert.deepEqual((await activity(staff)).counts, { events: 6, requests: 3, receipts: 2, saves: 1 });
  // Repeated clicks are separate events; newest first on request; paging covers every event without overlap.
  for (let i = 0; i < 24; i++) assert.equal(await save(me, first), true);
  const all = await activity(staff);
  assert.deepEqual(all.counts, { events: 30, requests: 3, receipts: 2, saves: 25 });
  const p1 = await activity(staff, { limit: 25 });
  const p2 = await activity(staff, { offset: 25, limit: 25 });
  assert.deepEqual([p1.rows.length, p2.rows.length], [25, 5]);
  assert.equal(new Set([...p1.rows, ...p2.rows].map((r: any) => `${r.kind}:${r.id}`)).size, 30);
  const desc = await activity(staff, { asc: false, limit: 100 });
  assert.deepEqual(desc.rows.map((r: any) => `${r.kind}:${r.id}`), [...p1.rows, ...p2.rows].map((r: any) => `${r.kind}:${r.id}`).reverse());
  // Filters: customer and search apply; another customer's search finds nothing.
  assert.equal((await activity(staff, { customer: reader })).total, 30);
  assert.equal((await activity(staff, { customer: other })).total, 0);
  assert.equal((await activity(staff, { search: 'no-such-customer' })).total, 0);
  // Cap: at most 50 clicks per attempt; beyond that the report is refused quietly (false), not an error.
  for (let i = 0; i < 26; i++) await save(me, first);
  assert.equal(await save(me, first), false);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*)::int as n from public.download_save_events where attempt_id = $1`, [first])).rows[0].n), 50);
  // Still: no new attempt, and the order and attempts are unchanged.
  assert.equal(await snapshot(), before);
  await db.close();
});

// ---- Migration 17: storefront language publication (Studio → 설정 → 언어 관리, DEC-086) ----

test('LOCALES-01: migration 17 state check reads the expected values before and after; it needs nothing from migration 16', async () => {
  const check = readFileSync(join(root, 'supabase/checks/storefront_locales_state.sql'), 'utf8');
  const rowsCheck = readFileSync(join(root, 'supabase/checks/storefront_locales_rows.sql'), 'utf8');
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261226000000') await db.exec(sql);
  assert.deepEqual((await db.query(check)).rows[0], {
    locales_table: false, locale_functions: 0, anon_reads_publication: false, anon_sets_locale: false, authenticated_sets_locale: false,
    service_role_sets_locale: false, api_privileges_on_locales: false, korean_published: null,
  });
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index].startsWith('20261227000000')) await db.exec(sql);
  assert.deepEqual((await db.query(check)).rows[0], {
    locales_table: true, locale_functions: 3, anon_reads_publication: true, anon_sets_locale: false, authenticated_sets_locale: true,
    service_role_sets_locale: false, api_privileges_on_locales: false, korean_published: true,
  });
  const results = await db.exec(rowsCheck);
  assert.deepEqual(results[0].rows, [
    { locale: 'en', published: false, revision: 0, changed_by_operator: false },
    { locale: 'ja', published: false, revision: 0, changed_by_operator: false },
    { locale: 'ko', published: true, revision: 0, changed_by_operator: false },
  ]);
  assert.deepEqual(results[1].rows, []);
  await db.close();
});

test('LOCALES-02: language publication: everyone reads it; only an MFA operator changes it; Korean stays public; stale and invalid changes are refused; every change is audited; nothing else changes', async () => {
  const { db, as, one, operator, order, verifiedSession } = await fixture();
  const staff = await operator();
  const buyer = google(reader);
  await order(buyer);
  const untouched = async () => JSON.stringify(await Promise.all([
    'select * from public.products order by slug', 'select * from public.asset_versions order by id', 'select * from public.consent_documents order by id',
    'select * from public.consent_records order by id', 'select * from public.orders order by id', 'select * from public.download_attempts order by id',
  ].map(async (sql) => (await db.query(sql)).rows)));
  const baseline = await untouched();
  const publication = async (who: Claims | null) => Object.fromEntries((await as<{ locale: string; published: boolean }>(who, 'select * from public.storefront_locale_publication()'))
    .map((row) => [row.locale, row.published]));
  const set = (who: Claims | null, locale: string | null, published: boolean | null, revision: number | null) =>
    one<{ locale: string; published: boolean; revision: number; changed: boolean }>(who, 'select public.studio_storefront_locale_set($1, $2, $3)', [locale, published, revision]);
  const audit = async () => (await db.query<{ actor: string; kind: string; detail: Record<string, unknown> }>(
    `select actor, kind, detail from public.audit_events where kind like 'locale_%' order by id`)).rows;

  // Everyone (anon, customer, operator) reads the same publication state: Korean only at first.
  for (const who of [null, buyer, staff]) assert.deepEqual(await publication(who), { en: false, ja: false, ko: true });
  // The table is out of reach for every API role, reading or writing.
  for (const who of [null, buyer, staff]) await fails(as(who, 'select * from private.storefront_locales'), 'permission denied');
  await fails(as(staff, `update private.storefront_locales set published = true where locale = 'en'`), 'permission denied');
  // Studio read and change: anon has no privilege; customers, an aal1 session of the operator and a stranger's aal2 are refused in SQL.
  await fails(as(null, 'select public.studio_storefront_locales()'), 'permission denied');
  await fails(set(null, 'en', true, 0), 'permission denied');
  const strangerFactor = randomUUID();
  const strangerAal2 = await verifiedSession(other, strangerFactor);
  for (const who of [buyer, google(admin), strangerAal2]) {
    await fails(as(who, 'select public.studio_storefront_locales()'), 'CN_ADMIN_REQUIRED');
    await fails(set(who, 'en', true, 0), 'CN_ADMIN_REQUIRED');
  }
  assert.deepEqual(await publication(null), { en: false, ja: false, ko: true });
  assert.deepEqual(await audit(), []);

  // The operator's view: every row, no change recorded yet.
  const rows = await one<{ locale: string; published: boolean; revision: number; updated_by: unknown }[]>(staff, 'select public.studio_storefront_locales()');
  assert.deepEqual(rows.map(({ locale, published, revision, updated_by }) => ({ locale, published, revision, updated_by })), [
    { locale: 'en', published: false, revision: 0, updated_by: null },
    { locale: 'ja', published: false, revision: 0, updated_by: null },
    { locale: 'ko', published: true, revision: 0, updated_by: null },
  ]);

  // Publish English: public at once for everyone; one audit row with before/after; Japanese untouched.
  assert.deepEqual(await set(staff, 'en', true, 0), { locale: 'en', published: true, revision: 1, changed: true });
  for (const who of [null, buyer]) assert.deepEqual(await publication(who), { en: true, ja: false, ko: true });
  let log = await audit();
  assert.deepEqual(log, [{ actor: admin, kind: 'locale_published', detail: { locale: 'en', before: false, after: true, revision: 1 } }]);
  const en = (await one<{ locale: string; updated_by: { id: string; email: string | null; name: string | null } }[]>(staff, 'select public.studio_storefront_locales()'))
    .find((row) => row.locale === 'en')!;
  assert.deepEqual(en.updated_by, { id: admin, name: null, email: 'admin@example.test' });

  // The same value again changes nothing and writes no audit row; a stale revision is refused and changes nothing.
  assert.deepEqual(await set(staff, 'en', true, 1), { locale: 'en', published: true, revision: 1, changed: false });
  await fails(set(staff, 'en', false, 0), 'CN_LOCALE_STALE');
  assert.equal((await publication(null)).en, true);
  assert.equal((await audit()).length, 1);
  // Japanese independently; then English off again.
  assert.deepEqual(await set(staff, 'ja', true, 0), { locale: 'ja', published: true, revision: 1, changed: true });
  assert.deepEqual(await publication(null), { en: true, ja: true, ko: true });
  assert.deepEqual(await set(staff, 'en', false, 1), { locale: 'en', published: false, revision: 2, changed: true });
  assert.deepEqual(await publication(null), { en: false, ja: true, ko: true });

  // Korean can be neither unpublished nor changed, through the function or directly (owner SQL).
  await fails(set(staff, 'ko', false, 0), 'CN_LOCALE_DEFAULT');
  await fails(set(staff, 'ko', true, 0), 'CN_LOCALE_DEFAULT');
  await fails(db.query(`update private.storefront_locales set published = false where locale = 'ko'`), 'storefront_locales_default_published');
  await fails(db.query(`delete from private.storefront_locales where locale = 'ko'`), 'CN_LOCALE_DEFAULT');
  await fails(db.query(`truncate private.storefront_locales`), 'CN_LOCALE_DEFAULT');
  assert.equal((await publication(null)).ko, true);

  // Invalid input: refused before anything is written.
  for (const [locale, published, revision] of [[null, true, 0], ['', true, 0], ['EN', true, 0], ['en_US', true, 0], ['e', true, 0], ['en-', true, 0],
    ["en'; drop table x; --", true, 0], ['x'.repeat(20), true, 0], ['en', null, 0], ['en', true, null], ['en', true, -1]] as [string | null, boolean | null, number | null][]) {
    await fails(set(staff, locale, published, revision), 'CN_LOCALE_INVALID');
  }
  // A language the application adds later needs no migration: its row appears with the first change (revision 0 = no row yet).
  assert.deepEqual(await set(staff, 'zh-Hans', true, 0), { locale: 'zh-Hans', published: true, revision: 1, changed: true });
  assert.deepEqual(await publication(null), { en: false, ja: true, ko: true, 'zh-Hans': true });

  log = await audit();
  assert.deepEqual(log.map((row) => [row.kind, row.detail.locale, row.detail.before, row.detail.after]), [
    ['locale_published', 'en', false, true], ['locale_published', 'ja', false, true], ['locale_unpublished', 'en', true, false], ['locale_published', 'zh-Hans', false, true],
  ]);
  assert.ok(log.every((row) => row.actor === admin));
  // Audit rows stay append-only.
  await fails(db.query(`update public.audit_events set detail = '{}' where kind like 'locale_%'`), 'CN_IMMUTABLE');
  // Language publication never touched a product, file, notice, consent record, order or download.
  assert.equal(await untouched(), baseline);
  // A revoked grant ends the operator's power at once.
  await db.query(`update public.admin_grants set revoked_at = now() where user_id = $1`, [admin]);
  await fails(set(staff, 'en', true, 2), 'CN_ADMIN_REQUIRED');
  await db.close();
});

test('LOCALES-03: privileges: the publication read is for everyone; the Studio functions only for signed-in callers (checked inside); helpers and the table for nobody', async () => {
  const { db } = await fixture();
  const can = async (role: string, fn: string) => (await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, fn])).rows[0].ok;
  for (const role of ['anon', 'authenticated']) assert.equal(await can(role, 'public.storefront_locale_publication()'), true, role);
  for (const fn of ['public.studio_storefront_locales()', 'public.studio_storefront_locale_set(text, boolean, integer)']) {
    assert.equal(await can('anon', fn), false, `anon ${fn}`);
    assert.equal(await can('authenticated', fn), true, `authenticated ${fn}`);
    assert.equal(await can('service_role', fn), false, `service_role ${fn}`);
  }
  for (const fn of ['private.storefront_locale_valid(text)', 'private.storefront_locales_guard()']) {
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
  }
  for (const role of ['anon', 'authenticated', 'service_role']) {
    for (const p of ['select', 'insert', 'update', 'delete']) {
      assert.equal((await db.query<{ ok: boolean }>(`select has_table_privilege($1, 'private.storefront_locales', $2) as ok`, [role, p])).rows[0].ok, false, `${role} ${p}`);
    }
  }
  await db.close();
});

// Refund management and manual settlement (migration 16). Synthetic customers, orders and evidence only.
const refundRows = async (db: PGlite, order: string) => (await db.query<{ id: string; state: string; reason: string; amount_krw: number;
  receipts_at_request: number; customer_note: string | null; rejection_reason: string | null; completed_at: Date | null; migrated: boolean }>(
  `select id, state, reason, amount_krw, receipts_at_request, customer_note, rejection_reason, completed_at, migrated
   from public.refund_requests where order_id = $1 order by requested_at, id`, [order])).rows;
const auditKindsFor = async (db: PGlite, order: string) => (await db.query<{ kind: string; detail: Record<string, unknown> }>(
  `select kind, detail from public.audit_events where order_id = $1 order by id`, [order])).rows;

async function refundFixture() {
  const base = await fixture();
  const staff = await base.operator();
  const paid = async (who: Claims, ref = `bank-ref-${randomUUID().slice(0, 8)}`) => {
    const id = await base.order(who);
    await base.as(staff, `select public.confirm_payment($1, $2, 1234)`, [id, ref]);
    return id;
  };
  const receive = async (who: Claims, id: string) => {
    const attempt = await base.issue(who, id);
    await base.as(who, `select * from public.begin_download($1)`, [attempt]);
    assert.equal(await base.one(who, `select public.finish_download($1, 10, $2, false)`, [attempt, digest]), true);
    return attempt;
  };
  const customer = async () => {
    const who = google(randomUUID());
    await base.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{"full_name":"TEST ONLY Refund Customer"}')`,
      [who.sub, `refund-${String(who.sub).slice(0, 8)}@example.test`]);
    return who;
  };
  const refundId = async (order: string) => (await refundRows(base.db, order)).at(-1)!.id;
  const complete = (refund: string, extra: { amount?: number; at?: string; ref?: string; confirmed?: boolean; who?: Claims } = {}) =>
    base.one<string>(extra.who ?? staff, `select public.studio_refund_complete($1, $2, $3::timestamptz, $4, $5, 'TEST ONLY internal note')`,
      [refund, extra.amount ?? 1234, extra.at ?? new Date().toISOString(), extra.ref ?? 'TEST-TRANSFER-REF', extra.confirmed ?? true]);
  return { ...base, staff, paid, receive, customer, refundId, complete };
}

test('REFUND-02: change of mind before a verified receipt → request, review, approval, settlement; downloads stop for good; history and repurchase', async () => {
  const { db, as, one, staff, paid, customer, refundId, complete, issue, order } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  // A failed and an interrupted attempt do not count as receipts.
  const failed = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [failed]);
  assert.equal(await one(me, `select public.finish_download($1, null, null, true)`, [failed]), false);
  const interrupted = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [interrupted]);
  await db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where id = $1`, [interrupted]);
  // PDF 저장 clicks can only exist for verified attempts, and none exists: eligibility reads attempts only.
  assert.equal(await one(me, `select public.request_refund($1, 'change', '  파일이 필요 없어졌습니다.  ')`, [id]), 'refund_requested');
  let rows = await refundRows(db, id);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].state, rows[0].reason, rows[0].amount_krw, rows[0].receipts_at_request, rows[0].customer_note],
    ['requested', 'change', 1234, 0, '파일이 필요 없어졌습니다.']);
  assert.equal((await orderRow(db, id)).status, 'refund_requested');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  // Duplicate requests (any reason, with or without a note) change nothing.
  assert.equal(await one(me, `select public.request_refund($1, 'remedy', 'again')`, [id]), 'refund_requested');
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  assert.equal((await refundRows(db, id)).length, 1);
  const refund = await refundId(id);
  // Settlement before approval is refused; review then approval; repeats are idempotent.
  await fails(complete(refund), 'CN_REFUND_NOT_APPROVED');
  assert.equal(await one(staff, `select public.studio_refund_begin_review($1, null)`, [refund]), 'reviewing');
  assert.equal(await one(staff, `select public.studio_refund_begin_review($1, null)`, [refund]), 'reviewing');
  assert.equal(await one(staff, `select public.studio_refund_approve($1, 'TEST ONLY: approved after checking the order')`, [refund]), 'approved');
  assert.equal(await one(staff, `select public.studio_refund_approve($1, null)`, [refund]), 'approved');
  // Approval is not a refund: the order is still refund_requested, nothing is settled, downloads stay suspended.
  assert.equal((await orderRow(db, id)).status, 'refund_requested');
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.refund_settlements`)).rows[0].n), 0);
  await fails(as(staff, `select public.studio_refund_reject($1, 'too late', null)`, [refund]), 'CN_REFUND_STATE');
  // Settlement checks: explicit confirmation, exact amount, a real transfer time, evidence.
  await fails(complete(refund, { confirmed: false }), 'CN_TRANSFER_CONFIRM_REQUIRED');
  await fails(complete(refund, { amount: 1233 }), 'CN_REFUND_AMOUNT_MISMATCH');
  await fails(complete(refund, { amount: 1235 }), 'CN_REFUND_AMOUNT_MISMATCH');
  await fails(complete(refund, { at: new Date(Date.now() + 3600_000).toISOString() }), 'CN_TRANSFER_TIME_INVALID');
  await fails(complete(refund, { at: '2020-01-01T00:00:00Z' }), 'CN_TRANSFER_TIME_INVALID');
  await fails(complete(refund, { ref: '   ' }), 'CN_EVIDENCE_REQUIRED');
  const transferred = new Date().toISOString();
  assert.equal(await complete(refund, { at: transferred }), 'completed');
  assert.equal(await complete(refund, { at: transferred }), 'already_completed', 'a repeat records nothing');
  assert.equal(await complete(refund, { amount: 1, ref: 'other' }), 'already_completed');
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.refund_settlements where order_id = $1`, [id])).rows[0].n), 1);
  const [o] = (await db.query<{ status: string; refunded_at: Date }>(`select status, refunded_at from public.orders where id = $1`, [id])).rows;
  assert.equal(o.status, 'refunded');
  assert.equal(o.refunded_at.toISOString(), transferred);
  rows = await refundRows(db, id);
  assert.equal(rows[0].state, 'completed');
  assert.equal(rows[0].completed_at!.toISOString(), transferred);
  // Final: no reopening by any operator function or by the customer; no downloads.
  for (const sql of [`select public.studio_refund_reject($1, 'x', null)`, `select public.studio_refund_begin_review($1, null)`]) {
    await fails(as(staff, sql, [refund]), 'CN_REFUND_STATE');
  }
  assert.equal(await one(staff, `select public.studio_refund_approve($1, null)`, [refund]).catch((e: Error) => e.message.includes('CN_REFUND_STATE') ? 'refused' : e.message), 'refused');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy')`, [id]), 'refunded');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  await fails(as(me, `select * from public.begin_download($1)`, [failed]), 'CN_ATTEMPT_UNUSABLE');
  // Direct changes are refused even for the table owner (immutable settlement and final request).
  await fails(db.query(`update public.refund_settlements set amount_krw = 1 where order_id = $1`, [id]), 'CN_IMMUTABLE');
  await fails(db.query(`update public.refund_requests set state = 'approved' where id = $1`, [refund]), 'CN_REFUND_IMMUTABLE');
  await fails(db.query(`delete from public.refund_requests where id = $1`, [refund]), 'CN_REFUND_IMMUTABLE');
  // Audit: decisions and settlement, with ids and amounts only (no notes or evidence text).
  const kinds = await auditKindsFor(db, id);
  assert.deepEqual(kinds.map((k) => k.kind).filter((k) => k.startsWith('refund')),
    ['refund_requested', 'refund_review_started', 'refund_approved', 'refund_completed']);
  assert.ok(!JSON.stringify(kinds).includes('TEST-TRANSFER-REF') && !JSON.stringify(kinds).includes('internal note') && !JSON.stringify(kinds).includes('필요 없어'));
  // Notes are separate and operator-only.
  assert.equal((await as(staff, `select body from public.refund_notes where refund_id = $1 order by id`, [refund])).length, 2);
  assert.equal((await as(me, `select * from public.refund_notes`)).length, 0);
  assert.equal((await as(me, `select * from public.refund_settlements`)).length, 0);
  // The customer reads their own request (customer columns only).
  const mine = await as<{ state: string; amount_krw: number }>(me, `select state, amount_krw, completed_at from public.refund_requests where order_id = $1`, [id]);
  assert.deepEqual(mine.map((r) => [r.state, r.amount_krw]), [['completed', 1234]]);
  await fails(as(me, `select approved_by from public.refund_requests`), 'permission denied');
  await fails(as(me, `select * from public.refund_requests`), 'permission denied');
  const stranger = await customer();
  assert.equal((await as(stranger, `select id from public.refund_requests`)).length, 0);
  // Receipt history stays: attempts unchanged.
  assert.deepEqual((await db.query<{ state: string }>(`select state from public.download_attempts where order_id = $1 order by created_at`, [id])).rows.map((r) => r.state),
    ['failed', 'transferring']);
  // Repurchase of the same product after the refund: a new order, a new payment, downloads again.
  const again = await order(me);
  assert.notEqual(again, id);
  await as(staff, `select public.confirm_payment($1, 'bank-ref-again', 1234)`, [again]);
  assert.equal((await orderRow(db, again)).status, 'paid');
  assert.equal(typeof await issue(me, again), 'string');
  // The refunded order is untouched by the new purchase.
  assert.equal((await orderRow(db, id)).status, 'refunded');
  await db.close();
});

test('REFUND-03: after a verified receipt change of mind is refused, a remedy is reviewed and rejected with a reason; downloads reopen; a later remedy is a new request', async () => {
  const { db, as, one, staff, paid, receive, customer, refundId, complete, issue } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  await receive(me, id);
  const [before] = (await db.query<{ first_receipt_at: Date }>(`select first_receipt_at from public.orders where id = $1`, [id])).rows;
  await fails(as(me, `select public.request_refund($1, 'change', null)`, [id]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal((await refundRows(db, id)).length, 0, 'a refused request leaves no row');
  await fails(as(me, `select public.request_refund($1, 'remedy', $2)`, [id, 'x'.repeat(501)]), 'CN_REFUND_NOTE_INVALID');
  await fails(as(me, `select public.request_refund($1, 'remedy', $2)`, [id, 'bad\u0007bell']), 'CN_REFUND_NOTE_INVALID');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy', '12쪽부터 페이지가 비어 있습니다.')`, [id]), 'refund_requested');
  const first = await refundId(id);
  assert.equal((await refundRows(db, id))[0].receipts_at_request, 1);
  // Rejection needs a customer-facing reason.
  for (const reason of [null, '', '   ', 'y'.repeat(501)]) {
    await fails(as(staff, `select public.studio_refund_reject($1, $2, null)`, [first, reason]), 'CN_REJECTION_REASON_REQUIRED');
  }
  assert.equal(await one(staff, `select public.studio_refund_reject($1, $2, 'TEST ONLY: file re-verified')`, [first,
    '파일 전체를 다시 확인했으나 손상이 없었습니다. 다른 PDF 앱으로 열어 보시고, 계속 문제가 있으면 문의해 주세요.']), 'rejected');
  assert.equal(await one(staff, `select public.studio_refund_reject($1, 'again', null)`, [first]), 'rejected', 'a repeat of the same decision changes nothing');
  await fails(as(staff, `select public.studio_refund_approve($1, null)`, [first]), 'CN_REFUND_STATE');
  await fails(complete(first), 'CN_REFUND_NOT_APPROVED');
  assert.equal((await orderRow(db, id)).status, 'paid');
  // Downloads reopen under the usual rules; receipts and the first receipt time are untouched.
  assert.equal(typeof await issue(me, id), 'string');
  const [after] = (await db.query<{ first_receipt_at: Date }>(`select first_receipt_at from public.orders where id = $1`, [id])).rows;
  assert.equal(after.first_receipt_at.toISOString(), before.first_receipt_at.toISOString());
  // The customer sees the reason.
  const seen = await as<{ state: string; rejection_reason: string }>(me, `select state, rejection_reason from public.refund_requests where order_id = $1`, [id]);
  assert.equal(seen[0].state, 'rejected');
  assert.match(seen[0].rejection_reason, /손상이 없었습니다/);
  // A later legitimate remedy request is a new row; the rejected one stays as history.
  await db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where order_id = $1 and state = 'issued'`, [id]);
  await fails(as(me, `select public.request_refund($1, 'change')`, [id]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy', '다른 앱에서도 12쪽이 비어 있습니다.')`, [id]), 'refund_requested');
  const rows = await refundRows(db, id);
  assert.deepEqual(rows.map((r) => r.state), ['rejected', 'requested']);
  const second = rows[1].id;
  assert.equal(await one(staff, `select public.studio_refund_approve($1, null)`, [second]), 'approved');
  assert.equal(await complete(second), 'completed');
  assert.deepEqual((await refundRows(db, id)).map((r) => r.state), ['rejected', 'completed']);
  assert.equal((await orderRow(db, id)).status, 'refunded');
  // The rejected request's reason is unchanged.
  assert.match((await refundRows(db, id))[0].rejection_reason!, /손상이 없었습니다/);
  await db.close();
});

test('REFUND-04: only verified operators decide; customers act only on their own orders; anon and aal1 get nothing', async () => {
  const { db, as, one, staff, paid, customer, refundId, verifiedSession, signOut } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  const other = await customer();
  await fails(as(other, `select public.request_refund($1, 'change')`, [id]), 'CN_ORDER_NOT_FOUND');
  await fails(as(null, `select public.request_refund($1, 'change')`, [id]), 'permission denied');
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  const refund = await refundId(id);
  const aal1 = google(admin); // the operator's account before the second factor
  const unregistered = await verifiedSession(admin, randomUUID()); // aal2 but not verified through this app
  const calls = [
    [`select public.studio_refund_begin_review($1, null)`, [refund]],
    [`select public.studio_refund_approve($1, null)`, [refund]],
    [`select public.studio_refund_reject($1, 'reason', null)`, [refund]],
    [`select public.studio_refund_complete($1, 1234, now(), 'ref', true, null)`, [refund]],
    [`select public.studio_refund_note($1, 'note')`, [refund]],
    [`select public.studio_refunds('open', null, null, null, 0, 50)`, []],
    [`select public.studio_refund_detail($1)`, [id]],
    [`select public.studio_refund_metrics(current_date, current_date, null)`, []],
  ] as const;
  for (const [sql, params] of calls) {
    await fails(as(null, sql, [...params]), 'permission denied');
    for (const who of [me, other, aal1, unregistered]) await fails(as(who, sql, [...params]), 'CN_ADMIN_REQUIRED');
  }
  // Direct table writes are refused for every API role.
  for (const who of [me, staff]) {
    await fails(as(who, `update public.refund_requests set state = 'completed' where id = $1`, [refund]), 'permission denied');
    await fails(as(who, `insert into public.refund_settlements (refund_id, order_id, amount_krw, transferred_at, evidence_ref, recorded_by)
      values ($1, $2, 1234, now(), 'x', $3)`, [refund, id, admin]), 'permission denied');
    await fails(as(who, `insert into public.refund_notes (refund_id, order_id, body, written_by) values ($1, $2, 'x', $3)`, [refund, id, admin]), 'permission denied');
  }
  assert.deepEqual((await refundRows(db, id)).map((r) => r.state), ['requested']);
  // Signed-out customers read nothing.
  await signOut(me);
  await fails(as(me, `select public.request_refund($1, 'change')`, [id]), 'CN_SESSION_REVOKED');
  await db.close();
});

test('REFUND-05: Studio list, search, filters, detail and refund metrics; gross payment metrics unchanged; approved is never counted as completed', async () => {
  const { db, as, one, staff, paid, receive, customer, refundId, complete, issue } = await refundFixture();
  const [a, b, c, d] = [await customer(), await customer(), await customer(), await customer()];
  const ia = await paid(a); const ib = await paid(b); const ic = await paid(c); const id = await paid(d);
  await receive(b, ib);
  const today = (await db.query<{ d: string }>(`select to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD') as d`)).rows[0].d;
  const metrics = async () => (await one<Record<string, unknown>>(staff, `select public.studio_metrics($1::date, $1::date, null)`, [today])) as { payments: { count: number; amount_krw: number } };
  const gross = await metrics();
  assert.equal(await one(a, `select public.request_refund($1, 'change', 'TEST ONLY a')`, [ia]), 'refund_requested');
  assert.equal(await one(b, `select public.request_refund($1, 'remedy', 'TEST ONLY b')`, [ib]), 'refund_requested');
  assert.equal(await one(c, `select public.request_refund($1, 'change')`, [ic]), 'refund_requested');
  await as(staff, `select public.studio_refund_begin_review($1, null)`, [await refundId(ib)]);
  await as(staff, `select public.studio_refund_approve($1, null)`, [await refundId(ic)]);
  assert.equal(await one(d, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  await as(staff, `select public.studio_refund_approve($1, null)`, [await refundId(id)]);
  assert.equal(await complete(await refundId(id)), 'completed');
  type ListOut = { total: number; counts: Record<string, number>; rows: { order_number: string; state: string; receipts: number; attempts: number;
    customer: { name: string | null; email: string | null }; amount_krw: number; paid_amount_krw: number; first_receipt_at: string | null; colour: string | null; customer_note: string | null }[] };
  const list = async (state: string | null, search: string | null = null, from: string | null = null, to: string | null = null) =>
    (await one<ListOut>(staff, `select public.studio_refunds($1, $2::date, $3::date, $4, 0, 50)`, [state, from, to, search]));
  const open = await list('open');
  assert.equal(open.total, 3);
  assert.deepEqual(open.counts, { requested: 1, reviewing: 1, approved: 1, rejected: 0, completed: 1, all: 4, due_today: 0, due_next: 0, overdue: 0, needs_check: 1 });
  const bRow = open.rows.find((r) => r.state === 'reviewing')!;
  assert.deepEqual([bRow.receipts, bRow.attempts, bRow.amount_krw, bRow.paid_amount_krw, bRow.customer_note], [1, 1, 1234, 1234, 'TEST ONLY b']);
  assert.ok(bRow.first_receipt_at);
  assert.equal(bRow.customer.name, 'TEST ONLY Refund Customer');
  assert.equal((await list('completed')).total, 1);
  assert.equal((await list('all', String(b.sub).slice(0, 8))).total, 1, 'search by email');
  const orderNumber = (await db.query<{ n: string }>(`select order_number as n from public.orders where id = $1`, [ia])).rows[0].n;
  assert.equal((await list('all', orderNumber.toLowerCase())).rows[0].order_number, orderNumber);
  assert.equal((await list('all', '%')).total, 0, 'wildcards are literal');
  assert.equal((await list('all', null, today, today)).total, 4);
  assert.equal((await list('all', null, '2020-01-01', '2020-01-02')).total, 0);
  await fails(as(staff, `select public.studio_refunds('bogus', null, null, null, 0, 50)`), 'CN_FILTER_INVALID');
  await fails(as(staff, `select public.studio_refunds('all', $1::date, null, null, 0, 50)`, [today]), 'CN_RANGE_INVALID');
  // Detail: attempts and receipts apart, consents, history and settlement.
  const detail = await one<{ downloads: { attempts: number; receipts: number }; consents: { kind: string }[]; requests: { state: string; settlement: unknown }[] }>(
    staff, `select public.studio_refund_detail($1)`, [ib]);
  assert.deepEqual([detail.downloads.attempts, detail.downloads.receipts], [1, 1]);
  assert.deepEqual(detail.consents.map((x) => x.kind).sort(), ['download', 'purchase']);
  assert.deepEqual(detail.requests.map((r) => r.state), ['reviewing']);
  const settled = await one<{ requests: { settlement: { amount_krw: number; evidence_ref: string } }[] }>(staff, `select public.studio_refund_detail($1)`, [id]);
  assert.deepEqual([settled.requests[0].settlement.amount_krw, settled.requests[0].settlement.evidence_ref], [1234, 'TEST-TRANSFER-REF']);
  // Refund metrics: queues now, completed in the range (approved never counts as completed).
  const rm = await one<Record<string, number>>(staff, `select public.studio_refund_metrics($1::date, $1::date, null)`, [today]);
  assert.deepEqual([rm.awaiting_review, rm.approved_waiting, rm.completed_count, rm.completed_amount_krw, rm.rejected_count].map(Number), [2, 1, 1, 1234, 0]);
  const old = await one<Record<string, number>>(staff, `select public.studio_refund_metrics('2020-01-01', '2020-01-02', null)`);
  assert.deepEqual([old.completed_count, old.completed_amount_krw].map(Number), [0, 0]);
  assert.equal(Number((await one<Record<string, number>>(staff, `select public.studio_refund_metrics($1::date, $1::date, 'test-draft')`, [today])).awaiting_review), 0);
  // Gross payment confirmations keep their meaning: refunds do not reduce them.
  const after = await metrics();
  assert.deepEqual([after.payments.count, after.payments.amount_krw], [gross.payments.count, gross.payments.amount_krw]);
  void issue;
  await db.close();
});

test('REFUND-06: transfers in progress, approval races and the request lock', async () => {
  const { db, as, one, staff, paid, customer, refundId, complete, issue } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  const inflight = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [inflight]);
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  const refund = await refundId(id);
  assert.equal(await one(staff, `select public.studio_refund_approve($1, null)`, [refund]), 'approved');
  // The transfer that began before the request may still be receiving bytes: settlement waits.
  await fails(complete(refund), 'CN_REFUND_TRANSFER_ACTIVE');
  // Its matching report after the request is not verified (the order is no longer paid).
  assert.equal(await one(me, `select public.finish_download($1, 10, $2, false)`, [inflight, digest]), false);
  assert.equal(await one(me, `select state from public.download_attempts where id = $1`, [inflight]), 'ambiguous');
  assert.equal(await complete(refund), 'completed');
  // Second scenario: the lease simply expires.
  const other = await customer();
  const second = await paid(other);
  const slow = await issue(other, second);
  await as(other, `select * from public.begin_download($1)`, [slow]);
  assert.equal(await one(other, `select public.request_refund($1, 'change')`, [second]), 'refund_requested');
  const r2 = await refundId(second);
  await as(staff, `select public.studio_refund_approve($1, null)`, [r2]);
  await fails(complete(r2), 'CN_REFUND_TRANSFER_ACTIVE');
  await db.query(`update public.download_attempts set expires_at = now() - interval '1 second' where id = $1`, [slow]);
  assert.equal(await complete(r2), 'completed');
  // Conflicting decisions: whichever commits first wins; the other is refused, never applied on top.
  const third = await customer();
  const t = await paid(third);
  assert.equal(await one(third, `select public.request_refund($1, 'remedy')`, [t]), 'refund_requested');
  const r3 = await refundId(t);
  assert.equal(await one(staff, `select public.studio_refund_reject($1, 'TEST ONLY reason', null)`, [r3]), 'rejected');
  await fails(as(staff, `select public.studio_refund_approve($1, null)`, [r3]), 'CN_REFUND_STATE');
  await fails(as(staff, `select public.studio_refund_begin_review($1, null)`, [r3]), 'CN_REFUND_STATE');
  assert.equal((await orderRow(db, t)).status, 'paid');
  await db.close();
});

test('supabase/checks/refund_settlement_state.sql tells "not applied" from "applied" for migration 16; orders, receipts, consents and payments are unchanged', async () => {
  const state = readFileSync(join(root, 'supabase/checks/refund_settlement_state.sql'), 'utf8');
  const read = async (db: PGlite) => Object.values((await db.query<Record<string, unknown>>(state)).rows[0]).map((value) => (typeof value === 'boolean' ? value : Number(value)));
  const db = new PGlite();
  await db.exec(stub);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] < '20261226000000') await db.exec(sql);
  // Synthetic history: a paid order with a verified receipt, one already refund_requested (change), one cancelled, one
  // late-deposit refund, all written directly as an older database would hold them.
  const [u1, u2, u3] = [randomUUID(), randomUUID(), randomUUID()];
  await db.query(`insert into auth.users (id, email) values ($1, 'h1@example.test'), ($2, 'h2@example.test'), ($3, 'h3@example.test')`, [u1, u2, u3]);
  const product = (await db.query<{ id: string }>(`insert into public.products (slug, title, price_krw) values ('history-item', 'TEST ONLY history', 1500) returning id`)).rows[0].id;
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, 'h/x.pdf', 10, $2, 'v1') returning id`, [product, digest])).rows[0].id;
  const insertOrder = async (user: string, status: string, extra = '') => (await db.query<{ id: string }>(`insert into public.orders
    (user_id, product_id, asset_version_id, title_snapshot, price_krw, status, paid_at, refund_reason, refund_requested_at, cancel_reason, cancelled_at, order_number)
    values ($1, $2, $3, 'TEST ONLY history', 1500, $4, case when $4 in ('paid', 'refund_requested') then now() - interval '2 days' end,
      case when $4 = 'refund_requested' then 'change' end, case when $4 = 'refund_requested' then now() - interval '1 day' end,
      case when $4 = 'cancelled' then 'customer' end, case when $4 = 'cancelled' then now() end, $5) returning id`, [user, product, asset, status, extra])).rows[0].id;
  const kept = await insertOrder(u1, 'paid', 'CN-261213-TESTHIST');
  const waiting = await insertOrder(u2, 'refund_requested', 'CN-261213-TESTWAIT');
  await insertOrder(u3, 'cancelled', 'CN-261213-TESTCANC');
  for (const o of [kept, waiting]) await db.query(`insert into public.payment_confirmations (order_id, amount_krw, confirmed_by, evidence_ref) values ($1, 1500, $2, 'synthetic')`, [o, u3]);
  await db.query(`insert into public.download_attempts (order_id, user_id, session_id, asset_version_id, state, expires_at, received_at, byte_length, sha256)
    values ($1, $2, gen_random_uuid(), $3, 'receipt_verified', now(), now(), 10, $4)`, [kept, u1, asset, digest]);
  const snapshot = async () => JSON.stringify(await Promise.all(['orders', 'download_attempts', 'consent_records', 'order_payments', 'payment_confirmations',
    'payment_reviews', 'notification_outbox'].map(async (t) => (await db.query(`select * from public.${t} order by 1`)).rows)));
  const before = await snapshot();
  assert.deepEqual(await read(db), [false, 0, false, false, false, false, false, 1, 0, false]);
  for (const [index, sql] of migrations.entries()) if (migrationFiles[index] >= '20261226000000') await db.exec(sql);
  assert.deepEqual(await read(db), [true, 3, true, true, false, false, true, 1, 1, true]);
  // Existing rows unchanged (the new refunded_at column is null everywhere and dropped from the comparison).
  const after = JSON.stringify(JSON.parse(await snapshot()).map((rows: Record<string, unknown>[], i: number) =>
    i === 0 ? rows.map(({ refunded_at, ...rest }) => { assert.equal(refunded_at, null); return rest; }) : rows));
  assert.equal(after, before);
  const migrated = await refundRows(db, waiting);
  assert.deepEqual(migrated.map((r) => [r.state, r.reason, r.amount_krw, r.migrated]), [['requested', 'change', 1500, true]]);
  assert.equal((await refundRows(db, kept)).length, 0);
  await db.close();
});

test('REFUND-07: with Supabase-style default privileges, API roles still get only what migration 16 grants', async () => {
  const { db } = await fixture(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges grant execute on functions to anon, authenticated;`);
  const can = async (role: string, fn: string) => (await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, fn])).rows[0].ok;
  for (const fn of ['public.request_refund(uuid, text, text)', 'public.studio_refund_begin_review(uuid, text)', 'public.studio_refund_approve(uuid, text)',
    'public.studio_refund_reject(uuid, text, text)', 'public.studio_refund_complete(uuid, integer, timestamptz, text, boolean, text)',
    'public.studio_refund_note(uuid, text)', 'public.studio_refunds(text, date, date, text, integer, integer)', 'public.studio_refund_detail(uuid)',
    'public.studio_refund_metrics(date, date, text)']) {
    assert.equal(await can('anon', fn), false, `anon ${fn}`);
    assert.equal(await can('service_role', fn), false, `service_role ${fn}`);
    assert.equal(await can('authenticated', fn), true, `authenticated ${fn}`);
  }
  for (const fn of ['private.refund_text_valid(text, integer)', 'private.refund_for_update(uuid)', 'private.refund_requests_guard()']) {
    for (const role of ['anon', 'authenticated']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
  }
  for (const table of ['refund_requests', 'refund_settlements', 'refund_notes']) {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const p of ['insert', 'update', 'delete']) {
        assert.equal((await db.query<{ ok: boolean }>(`select has_table_privilege($1, $2, $3) as ok`, [role, `public.${table}`, p])).rows[0].ok, false, `${role} ${p} ${table}`);
      }
    }
    assert.equal((await db.query<{ ok: boolean }>(`select has_table_privilege('anon', $1, 'select') as ok`, [`public.${table}`])).rows[0].ok, false, `anon reads ${table}`);
  }
  assert.equal((await db.query<{ ok: boolean }>(`select has_column_privilege('authenticated', 'public.refund_requests', 'approved_by', 'select') as ok`)).rows[0].ok, false);
  assert.equal((await db.query<{ ok: boolean }>(`select has_old as ok from (select to_regprocedure('public.request_refund(uuid, text)') is not null as has_old) x`)).rows[0].ok, false, 'the two-argument signature is replaced, not overloaded');
  await db.close();
});

test('REFUND-08: one dataset, three Studio views — queue 환불 처리 = 검토 대기 + 승인 · 송금 대기 = list 처리 중; outstanding counts ignore the period; completed follow the transfer time; late-deposit returns stay apart', async () => {
  const { db, as, one, staff, paid, receive, customer, refundId, complete, order } = await refundFixture();
  const migration = readFileSync(join(root, 'supabase/migrations/20261226000000_refund_settlement.sql'), 'utf8');
  // Legacy: an order already refund_requested before migration 16, backfilled by the migration's own statement (verbatim).
  const legacyCustomer = await customer();
  const legacy = await paid(legacyCustomer);
  await db.query(`update public.orders set status = 'refund_requested', refund_reason = 'change', refund_requested_at = now() where id = $1`, [legacy]);
  const backfill = /insert into public\.refund_requests \(order_id, user_id, reason, amount_krw, receipts_at_request, requested_at, migrated\)[\s\S]*?;/.exec(migration)![0];
  await db.exec(backfill);
  // requested, reviewing, approved, completed, rejected, rejected then a new remedy request.
  const make = async () => { const who = await customer(); return { who, id: await paid(who) }; };
  const requested = await make();
  assert.equal(await one(requested.who, `select public.request_refund($1, 'change')`, [requested.id]), 'refund_requested');
  const reviewing = await make();
  await one(reviewing.who, `select public.request_refund($1, 'change')`, [reviewing.id]);
  await one(staff, `select public.studio_refund_begin_review($1, null)`, [await refundId(reviewing.id)]);
  const approved = await make();
  await one(approved.who, `select public.request_refund($1, 'change')`, [approved.id]);
  await one(staff, `select public.studio_refund_approve($1, null)`, [await refundId(approved.id)]);
  const completed = await make();
  await one(completed.who, `select public.request_refund($1, 'change')`, [completed.id]);
  const done = await refundId(completed.id);
  await one(staff, `select public.studio_refund_approve($1, null)`, [done]);
  assert.equal(await complete(done), 'completed');
  const rejected = await make();
  await one(rejected.who, `select public.request_refund($1, 'remedy')`, [rejected.id]);
  await one(staff, `select public.studio_refund_reject($1, 'TEST ONLY reason', null)`, [await refundId(rejected.id)]);
  const again = await make();
  await receive(again.who, again.id);
  await one(again.who, `select public.request_refund($1, 'remedy', 'TEST ONLY first')`, [again.id]);
  await one(staff, `select public.studio_refund_reject($1, 'TEST ONLY reason', null)`, [await refundId(again.id)]);
  await fails(as(again.who, `select public.request_refund($1, 'change')`, [again.id]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(again.who, `select public.request_refund($1, 'remedy', 'TEST ONLY second')`, [again.id]), 'refund_requested');
  // A late deposit recorded as owed back: its own payment_reviews path, never a refund request.
  const lateWho = await customer();
  const late = await order(lateWho);
  await pastDue(db, late);
  assert.equal(await sweep(db), 1);
  assert.equal(await one(staff, `select public.studio_late_deposit($1, 1234, 'TEST-late', 'refund')`, [late]), 'late_deposit_refund_due');

  const kstToday = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const shift = (days: number) => new Date(Date.parse(`${kstToday}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const views = async (from: string, to: string) => {
    const metrics = await one<{ queue: { refund_requested: number }; payments: { count: number; amount_krw: number; now_refund_requested: number } }>(staff,
      `select public.studio_metrics($1::date, $2::date, null)`, [from, to]);
    const refunds = await one<{ awaiting_review: number; approved_waiting: number; completed_count: number; completed_amount_krw: number; rejected_count: number }>(staff,
      `select public.studio_refund_metrics($1::date, $2::date, null)`, [from, to]);
    const list = await one<{ total: number; counts: Record<string, number> }>(staff, `select public.studio_refunds(null, null, null, null, 0, 50)`);
    return { metrics, refunds, list };
  };
  const now = await views(kstToday, kstToday);
  // Pending: legacy (migrated), requested, reviewing and the new request after a rejection = 4 awaiting review; approved = 1 awaiting transfer.
  assert.deepEqual([now.refunds.awaiting_review, now.refunds.approved_waiting], [4, 1]);
  assert.equal(now.metrics.queue.refund_requested, now.refunds.awaiting_review + now.refunds.approved_waiting, 'queue = cards');
  assert.equal(now.list.total, now.refunds.awaiting_review + now.refunds.approved_waiting, 'list 처리 중 = cards');
  assert.deepEqual(now.list.counts, { requested: 3, reviewing: 1, approved: 1, rejected: 2, completed: 1, all: 8, due_today: 0, due_next: 0, overdue: 0, needs_check: 1 });
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.orders where status = 'refund_requested'`)).rows[0].n), 5);
  // Completed: by the recorded transfer time in the KST range; gross payments keep counting the refunded order.
  assert.deepEqual([now.refunds.completed_count, now.refunds.completed_amount_krw, now.refunds.rejected_count], [1, 1234, 2]);
  assert.equal(now.metrics.payments.count, 7);
  // A period without activity: outstanding counts unchanged, nothing completed in it.
  const old = await views(shift(-40), shift(-35));
  assert.deepEqual([old.refunds.awaiting_review, old.refunds.approved_waiting, old.metrics.queue.refund_requested], [4, 1, 5]);
  assert.deepEqual([old.refunds.completed_count, old.refunds.completed_amount_krw, old.refunds.rejected_count], [0, 0, 0]);
  // The late deposit is not a refund request and is not counted by any refund view.
  assert.equal((await refundRows(db, late)).length, 0);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.payment_reviews where order_id = $1 and kind = 'late_deposit_refund_due'`, [late])).rows[0].n), 1);
  // Invariant behind the equality: an order is refund_requested exactly when it has one active request.
  const mismatch = await db.query(`select o.id from public.orders o
    where (o.status = 'refund_requested') <> exists (select 1 from public.refund_requests r where r.order_id = o.id and r.state in ('requested', 'reviewing', 'approved'))`);
  assert.equal(mismatch.rows.length, 0);
  await db.close();
});

test('REFUND-09: production order — migration 16 applied after 17 gives the same schema, functions and privileges as the file order', async () => {
  const refund = migrationFiles.findIndex((name) => name.startsWith('20261226000000'));
  const shape = async (order: number[]) => {
    const db = new PGlite();
    await db.exec(stub);
    for (const index of order) await db.exec(migrations[index]);
    const rows = await Promise.all([
      `select n.nspname, p.proname, pg_get_functiondef(p.oid) as def, p.proacl::text as acl from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prokind = 'f' order by 1, 2, 3`,
      `select table_schema, table_name, column_name, data_type, column_default, is_nullable from information_schema.columns
       where table_schema in ('public', 'private') order by 1, 2, 3`,
      `select conrelid::regclass::text as rel, conname, pg_get_constraintdef(oid) as def from pg_constraint order by 1, 2, 3`,
      `select tablename, indexname, indexdef from pg_indexes where schemaname in ('public', 'private') order by 1, 2`,
      `select schemaname, tablename, policyname, roles::text, cmd, qual, with_check from pg_policies order by 1, 2, 3`,
      `select tgrelid::regclass::text as rel, tgname, pg_get_triggerdef(oid) as def from pg_trigger where not tgisinternal order by 1, 2`,
      `select relname, relacl::text, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') order by 1`,
      `select attrelid::regclass::text as rel, attname, attacl::text from pg_attribute where attacl is not null order by 1, 2`,
    ].map(async (sql) => (await db.query(sql)).rows));
    await db.close();
    return rows;
  };
  const files = migrations.map((_, index) => index);
  assert.match(migrationFiles[refund + 1], /^20261227000000/, 'migration 17, already applied in production');
  // Production order: 1–15, 17, then 16 and everything after 17.
  assert.deepEqual(await shape([...files.slice(0, refund), refund + 1, refund, ...files.slice(refund + 2)]), await shape(files));
});

test('REFUND-10: refund text refuses invisible and control characters, keeps line breaks, and the migration file itself contains none', async () => {
  const file = migrations[migrationFiles.findIndex((name) => name.startsWith('20261226000000'))];
  assert.doesNotMatch(file, /[\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/u);
  const { db } = await fixture();
  const valid = async (text: string) => (await db.query<{ ok: boolean }>('select private.refund_text_valid($1, 20) as ok', [text])).rows[0].ok;
  for (const code of [0x01, 0x09, 0x0b, 0x0d, 0x1f, 0x7f, 0x200b, 0x200f, 0x2028, 0x202e, 0x2060, 0x2064, 0xfeff]) {
    assert.equal(await valid(`가${String.fromCharCode(code)}나`), false, code.toString(16));
  }
  for (const text of ['가나다', 'line one\nline two', 'u200b x0b', '—‐ …']) assert.equal(await valid(text), true, text);
  await db.close();
});

// ---------------------------------------------------------------------------
// Migrations 18–21: seller profile, account closure, refund deadlines, retention (DEC-101 … DEC-104)
// ---------------------------------------------------------------------------

const switchOn = (db: PGlite, name: string, on = true) => db.query(`update private.feature_switches set enabled = $2 where name = $1`, [name, on]);
const ACKS = ['access', 'restore', 'records'];
type Overview = { enabled: boolean; operator: boolean; signin_recent: boolean; fingerprint: string; orders: { order_number: string; status: string; received: boolean; transfer_reported: boolean }[] };

test('SELLER-02: the ten earlier fields alone still save (either deploy order); history keeps before and after for operators only', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  const ten = Object.fromEntries(Object.entries(SELLER).slice(0, 10));
  const save = (values: unknown, revision: number) => one<{ revision: number; changed: string[] }>(staff, `select public.studio_seller_settings_save($1::jsonb, $2)`, [JSON.stringify(values), revision]);
  await save({ ...SELLER, privacy_officer: '합성 책임자' }, 0);
  await save({ ...ten, support_phone: '02-000-0002' }, 1);
  const row = (await as<Record<string, string | null>>(null, 'select * from public.seller_info()'))[0];
  assert.deepEqual([row.support_phone, row.privacy_officer, row.business_name_en], ['02-000-0002', '합성 책임자', 'Synthetic Shop'], 'fields that were not sent keep their value');
  const history = await one<{ revision: number; changed: string[]; before: unknown; after: unknown }[]>(staff, 'select public.studio_seller_history(10)');
  assert.deepEqual(history.map((h) => h.revision), [2, 1]);
  assert.deepEqual([history[0].changed, history[0].before, history[0].after], [['support_phone'], { support_phone: '02-000-0001' }, { support_phone: '02-000-0002' }]);
  await fails(as(google(reader), 'select public.studio_seller_history(10)'), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, 'select * from private.seller_history'), 'permission denied');
  await assert.rejects(db.query('delete from private.seller_history'), /CN_IMMUTABLE|immutable/i);
  await db.close();
});

test('CLOSE-01: closing is off by default and refused for operators, old sign-ins, missing confirmations and a changed page', async () => {
  const { db, as, one, staff, paid, customer } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  const overview = () => one<Overview>(me, 'select public.account_closure_overview()');
  const close = (who: Claims, mark: string, acks = ACKS) => one(who, 'select public.close_account($1, $2)', [acks, mark]);
  const first = await overview();
  assert.deepEqual([first.enabled, first.operator, first.signin_recent, first.orders.length], [false, false, true, 1]);
  await fails(close(me, first.fingerprint), 'CN_CLOSURE_DISABLED');
  // No API role can turn it on.
  await fails(as(staff, `update private.feature_switches set enabled = true`), 'permission denied');
  await switchOn(db, 'account_closure');
  await fails(close(me, first.fingerprint, ['access']), 'CN_CLOSURE_ACK_REQUIRED');
  await fails(close(me, 'stale'), 'CN_CLOSURE_CHANGED');
  // The last (or any) operator cannot close the account by accident.
  await fails(close(staff, (await one<Overview>(staff, 'select public.account_closure_overview()')).fingerprint), 'CN_CLOSURE_OPERATOR');
  await db.query(`update auth.sessions set created_at = now() - interval '11 minutes' where id = $1`, [me.session_id]);
  assert.equal((await overview()).signin_recent, false);
  await fails(close(me, first.fingerprint), 'CN_REAUTH_REQUIRED');
  // An order that changed after the page was shown.
  await db.query(`update auth.sessions set created_at = now() where id = $1`, [me.session_id]);
  await one(me, `select public.request_refund($1, 'change')`, [id]);
  await fails(close(me, first.fingerprint), 'CN_CLOSURE_CHANGED');
  assert.equal((await db.query('select 1 from private.account_closures')).rows.length, 0);
  await fails(as(null, `select public.close_account('{}', '')`), 'permission denied');
  await db.close();
});

test('CLOSE-02: a buyer closes the account: every session ends, records stay, contact is kept apart, and the same Google account starts empty', async () => {
  const { db, as, one, service, staff, paid, receive, customer, order } = await refundFixture();
  await switchOn(db, 'account_closure');
  const me = await customer();
  const phone = google(String(me.sub)); // a second device
  const received = await paid(me);
  await receive(me, received);
  const email = (await db.query<{ email: string }>('select email from auth.users where id = $1', [me.sub])).rows[0].email;
  assert.equal((await as(phone, 'select id from public.orders')).length, 1);
  const records = async () => JSON.stringify(await Promise.all(['orders', 'payment_confirmations', 'consent_records', 'download_attempts', 'order_payments']
    .map(async (name) => (await db.query(`select * from public.${name} order by 1`)).rows)));
  const before = await records();
  const view = await one<Overview>(me, 'select public.account_closure_overview()');
  const result = await one<{ state: string }>(me, 'select public.close_account($1, $2)', [ACKS, view.fingerprint]);
  assert.equal(result.state, 'access_ended');
  // Both devices, with tokens that are still signed and sessions that still exist: reads are empty, functions refuse.
  for (const who of [me, phone]) {
    assert.equal((await as(who, 'select id from public.orders')).length, 0);
    assert.equal((await as(who, 'select id from public.download_attempts')).length, 0);
    await fails(as(who, 'select public.issue_download($1, $2)', [received, GET]), 'CN_ACCOUNT_CLOSED');
    await fails(as(who, `select public.request_refund($1, 'remedy')`, [received]), 'CN_ACCOUNT_CLOSED');
    await fails(order(who), 'CN_ACCOUNT_CLOSED');
    assert.equal(await one(who, 'select public.account_closure_state()'), 'access_ended');
  }
  await fails(as(me, 'select public.close_account($1, $2)', [ACKS, view.fingerprint]), 'CN_ACCOUNT_CLOSED');
  assert.equal(await records(), before, 'transaction records are untouched');
  assert.equal((await db.query('select 1 from public.profiles where id = $1', [me.sub])).rows.length, 0);
  assert.deepEqual((await db.query('select email, display_name from private.closed_account_identity where user_id = $1', [me.sub])).rows, [{ email, display_name: 'TEST ONLY Refund Customer' }]);
  // The audit row holds counts only.
  assert.ok(!JSON.stringify((await db.query(`select detail from public.audit_events where kind like 'account_%'`)).rows).includes('@'));
  // Step 2: claimed by the secret key only; a wrong success report is not believed; a retry finishes; repeats are harmless.
  await fails(as(me, 'select public.account_closure_claim($1)', [me.sub]), 'permission denied');
  assert.equal(Object.values((await service('select public.account_closure_claim($1)', [reader]))[0])[0], false, 'an open account is never handed over');
  assert.equal(Object.values((await service('select public.account_closure_claim($1)', [me.sub]))[0])[0], true);
  assert.equal(Object.values((await service(`select public.account_closure_finish($1, null)`, [me.sub]))[0])[0], 'access_ended');
  assert.equal((await one<{ unfinished: number; rows: { last_error: string }[] }>(staff, 'select public.studio_closures()')).rows[0].last_error, 'not_removed');
  await db.query(`update auth.users set deleted_at = now(), email = 'hashed', raw_user_meta_data = '{}' where id = $1`, [me.sub]);
  for (let i = 0; i < 2; i += 1) assert.equal(Object.values((await service('select public.account_closure_finish($1, null)', [me.sub]))[0])[0], 'completed');
  assert.equal(Object.values((await service('select public.account_closure_claim($1)', [me.sub]))[0])[0], false);
  // The same Google account signs in again: a new id with nothing in it, which can order the product again.
  const again = google(randomUUID());
  await db.query('insert into auth.users (id, email) values ($1, $2)', [again.sub, email]);
  assert.equal((await as(again, 'select id from public.orders')).length, 0);
  assert.equal((await as(again, 'select id from public.orders where id = $1', [received])).length, 0);
  assert.ok(await order(again));
  // The operator still sees whose record it is, marked as closed.
  const detail = await one<{ customer: { email: string; closed: boolean } }>(staff, 'select public.studio_refund_detail($1)', [received]);
  assert.deepEqual([detail.customer.email, detail.customer.closed], [email, true]);
  await db.close();
});

test('CLOSE-03: no purchases leaves nothing behind; unpaid is cancelled; a reported deposit becomes a refund when confirmed; open refunds continue', async () => {
  const { db, one, staff, paid, customer, order, refundId, complete, as } = await refundFixture();
  await switchOn(db, 'account_closure');
  const close = async (who: Claims) => one<{ awaiting_confirmation: number; refunds_open: number }>(who, 'select public.close_account($1, $2)',
    [ACKS, (await one<Overview>(who, 'select public.account_closure_overview()')).fingerprint]);
  const identity = async (who: Claims) => (await db.query('select 1 from private.closed_account_identity where user_id = $1', [who.sub])).rows.length;
  const empty = await customer();
  await close(empty);
  assert.equal(await identity(empty), 0);
  const unpaid = await customer();
  const unpaidOrder = await order(unpaid);
  await close(unpaid);
  assert.equal((await orderRow(db, unpaidOrder)).status, 'cancelled');
  assert.equal(await identity(unpaid), 0);
  // Reported but unconfirmed: the closure is not blocked; the confirmed money is owed back, counted from the closure.
  const reported = await customer();
  const reportedOrder = await order(reported);
  await one(reported, 'select public.report_transfer($1)', [reportedOrder]);
  assert.equal((await close(reported)).awaiting_confirmation, 1);
  assert.equal(await one(staff, `select public.confirm_payment($1, 'TEST-late', 1234)`, [reportedOrder]), 'confirmed');
  assert.equal((await orderRow(db, reportedOrder)).status, 'refund_requested');
  const auto = await one<{ requests: { origin: string; reason: string; amount_krw: number; deadline: { basis: string } }[] }>(staff, 'select public.studio_refund_detail($1)', [reportedOrder]);
  assert.deepEqual(auto.requests.map((r) => [r.origin, r.reason, r.amount_krw, r.deadline.basis]), [['closure', 'change', 1234, 'closure']]);
  // A refund in progress goes on to the end after the closure.
  const refunding = await customer();
  const refundOrder = await paid(refunding);
  await one(refunding, `select public.request_refund($1, 'change')`, [refundOrder]);
  assert.equal((await close(refunding)).refunds_open, 1);
  const refund = await refundId(refundOrder);
  await fails(as(staff, `select public.studio_refund_reject($1, 'TEST ONLY', null)`, [refund]), 'CN_REFUND_REJECT_NOT_ALLOWED');
  await one(staff, 'select public.studio_refund_approve($1, null)', [refund]);
  assert.equal(await complete(refund), 'completed');
  // Paid, never downloaded, closed, then a message: the statutory refund is still possible.
  const late = await customer();
  const lateOrder = await paid(late);
  await close(late);
  const open = (reason: string, at: string, note = 'TEST ONLY message') => as(staff, 'select public.studio_refund_open_closed($1, $2, $3::timestamptz, $4)', [lateOrder, reason, at, note]);
  await fails(open('change', '2020-01-01T00:00:00Z'), 'CN_RECEIVED_TIME_INVALID');
  await fails(as(staff, `select public.studio_refund_open_closed($1, 'change', now(), 'x')`, [await paid(await customer())]), 'CN_ACCOUNT_NOT_CLOSED');
  await open('change', new Date().toISOString());
  assert.equal((await orderRow(db, lateOrder)).status, 'refund_requested');
  await fails(open('change', new Date().toISOString()), 'CN_REFUND_STATE');
  await db.close();
});

test('DEADLINE-01: three business days from the withdrawal in Korea: weekends, holidays, substitutes, year end, and an unconfirmed year', async () => {
  const { db } = await fixture();
  const due = async (start: string) => (await db.query<{ d: string }>(`select to_char(private.add_business_days(($1::timestamptz at time zone 'Asia/Seoul')::date, 3), 'YYYY-MM-DD') as d`, [start])).rows[0].d;
  for (const [start, expected, why] of [
    ['2027-03-08T03:00:00Z', '2027-03-11', 'Monday → Thursday'],
    ['2027-03-11T03:00:00Z', '2027-03-16', 'Thursday, over a weekend'],
    ['2027-03-13T03:00:00Z', '2027-03-17', 'requested on a Saturday'],
    ['2027-03-08T14:59:00Z', '2027-03-11', '23:59 KST belongs to Monday'],
    ['2027-03-08T15:00:00Z', '2027-03-12', '00:00 KST belongs to Tuesday'],
    ['2027-02-05T03:00:00Z', '2027-02-12', 'Seollal with a substitute holiday'],
    ['2027-09-13T03:00:00Z', '2027-09-21', 'Chuseok and a weekend'],
    ['2027-06-04T03:00:00Z', '2027-06-09', 'Memorial Day on a Sunday has no substitute'],
    ['2026-12-30T03:00:00Z', '2027-01-05', 'year end'],
    ['2026-12-24T03:00:00Z', '2026-12-30', 'Christmas'],
    ['2027-12-24T03:00:00Z', '2027-12-30', 'substitute holiday for Christmas'],
    // 2028 is preliminary: only weekends are skipped, so the date can be early but never late.
    ['2028-01-25T03:00:00Z', '2028-01-28', 'holidays of an unconfirmed year are ignored'],
    ['2029-03-01T03:00:00Z', '2029-03-06', 'no data at all'],
  ]) assert.equal(await due(start), expected, why);
  await db.query(`update private.holiday_years set status = 'official' where year = 2028`);
  assert.equal(await due('2028-01-25T03:00:00Z'), '2028-02-02', 'confirmed: Seollal counts');
  await db.query(`insert into private.holidays (day, name, kind) values ('2027-03-10', 'TEST ONLY 임시공휴일', 'temporary')`);
  assert.equal(await due('2027-03-08T03:00:00Z'), '2027-03-12', 'temporary holiday');
  await db.close();
});

test('DEADLINE-02: today, overdue, next, conditional and late are told apart; the queue is sorted by deadline', async () => {
  const { db, one, staff, paid, receive, customer, refundId, complete, as } = await refundFixture();
  const make = async (reason: 'change' | 'remedy', start: string) => {
    const who = await customer();
    const id = await paid(who);
    if (reason === 'remedy') await receive(who, id);
    await one(who, 'select public.request_refund($1, $2)', [id, reason]);
    await db.exec('alter table public.refund_requests disable trigger refund_requests_guard');
    await db.query('update public.refund_requests set requested_at = $2 where order_id = $1', [id, start]);
    await db.exec('alter table public.refund_requests enable trigger refund_requests_guard');
    return id;
  };
  const at = async (id: string, now: string) => Object.values((await db.query<{ d: Record<string, unknown> }>(
    'select private.refund_deadline(r, $2::timestamptz) as d from public.refund_requests r where order_id = $1', [id, now])).rows[0])[0] as Record<string, unknown>;
  const a = await make('change', '2027-03-08T03:00:00Z'); // due 03-11
  assert.deepEqual(await at(a, '2027-03-08T04:00:00Z'), { basis: 'withdrawal', starts_on: '2027-03-08', due_on: '2027-03-11', conditional: false, certain: true, status: 'open', days_left: 3 });
  assert.deepEqual([(await at(a, '2027-03-10T14:59:00Z')).status, (await at(a, '2027-03-10T14:59:00Z')).days_left], ['open', 1]);
  assert.deepEqual([(await at(a, '2027-03-10T15:00:00Z')).status, (await at(a, '2027-03-10T15:00:00Z')).days_left], ['today', 0]);
  assert.deepEqual([(await at(a, '2027-03-14T15:00:00Z')).status, (await at(a, '2027-03-14T15:00:00Z')).days_left], ['overdue', -2]);
  const b = await make('remedy', '2027-03-08T03:00:00Z');
  assert.deepEqual([(await at(b, '2027-03-08T04:00:00Z')).basis, (await at(b, '2027-03-08T04:00:00Z')).conditional], ['nonconformity', true]);
  assert.equal((await at(await make('change', '2028-12-29T03:00:00Z'), '2028-12-29T04:00:00Z')).certain, false);
  // The list as an operator sees it now: an old request is overdue and first; a delay note changes no date.
  const old = await make('change', new Date(Date.now() - 30 * 86_400_000).toISOString());
  type Out = { total: number; counts: Record<string, number>; rows: { order_id: string; hold_reason: string | null; deadline: { status: string; due_on: string } }[] };
  const list = (state: string) => one<Out>(staff, 'select public.studio_refunds($1, null, null, null, 0, 50)', [state]);
  assert.equal((await list('overdue')).rows[0].order_id, old);
  const open = await list('open');
  assert.equal(open.rows[0].order_id, old);
  assert.deepEqual(open.rows.map((r) => r.deadline.due_on), open.rows.map((r) => r.deadline.due_on).sort());
  const dueBefore = open.rows[0].deadline.due_on;
  await one(staff, `select public.studio_refund_hold($1, 'TEST ONLY 계좌 확인 회신 대기')`, [await refundId(old)]);
  const held = (await list('overdue')).rows[0];
  assert.deepEqual([held.hold_reason, held.deadline.due_on], ['TEST ONLY 계좌 확인 회신 대기', dueBefore]);
  const metrics = await one<Record<string, number>>(staff, `select public.studio_refund_metrics('2026-01-01', '2026-12-31', null)`);
  assert.equal(metrics.overdue, 1);
  await one(staff, 'select public.studio_refund_approve($1, null)', [await refundId(old)]);
  assert.equal(await complete(await refundId(old)), 'completed');
  assert.equal((await at(old, new Date().toISOString())).status, 'late');
  await fails(as(google(reader), 'select public.studio_holidays()'), 'CN_ADMIN_REQUIRED');
  await fails(as(staff, `select public.studio_holiday_year_confirm(2031, '2031년 월력요항')`), 'CN_HOLIDAY_YEAR_INVALID');
  await one(staff, `select public.studio_holiday_add('2031-01-01', '1월 1일', 'public')`);
  await fails(as(staff, `select public.studio_holiday_add('2031-01-01', '1월 1일', 'public')`), 'CN_HOLIDAY_EXISTS');
  await db.close();
});

test('DEADLINE-03: a change-of-mind request made before receipt cannot be refused, by the function or by a direct update', async () => {
  const { db, as, one, staff, paid, receive, customer, refundId, issue } = await refundFixture();
  const me = await customer();
  const id = await paid(me);
  const attempt = await issue(me, id);
  await as(me, 'select * from public.begin_download($1)', [attempt]);
  await one(me, `select public.request_refund($1, 'change')`, [id]);
  // The file finishing afterwards changes neither eligibility nor the refusal rule.
  assert.equal(await one(me, 'select public.finish_download($1, 10, $2, false)', [attempt, digest]), false);
  const refund = await refundId(id);
  await fails(as(staff, `select public.studio_refund_reject($1, 'TEST ONLY', null)`, [refund]), 'CN_REFUND_REJECT_NOT_ALLOWED');
  await one(staff, 'select public.studio_refund_begin_review($1, null)', [refund]);
  await fails(as(staff, `select public.studio_refund_reject($1, 'TEST ONLY', null)`, [refund]), 'CN_REFUND_REJECT_NOT_ALLOWED');
  await assert.rejects(db.query(`update public.refund_requests set state = 'rejected', rejected_at = now(), rejected_by = $2, rejection_reason = 'x' where id = $1`, [refund, admin]), /CN_REFUND_REJECT_NOT_ALLOWED/);
  assert.equal((await orderRow(db, id)).status, 'refund_requested');
  // A defect reported after a verified receipt is still accepted, and can be answered either way.
  const other = await customer();
  const second = await paid(other);
  await receive(other, second);
  await fails(as(other, `select public.request_refund($1, 'change')`, [second]), 'CN_CHANGE_OF_MIND_RESTRICTED');
  assert.equal(await one(other, `select public.request_refund($1, 'remedy', 'TEST ONLY')`, [second]), 'refund_requested');
  assert.equal(await one(staff, `select public.studio_refund_reject($1, 'TEST ONLY', null)`, [await refundId(second)]), 'rejected');
  await db.close();
});

test('RETAIN-01: a dry run destroys nothing; destruction needs the switch and the word; held and open records stay; one failure does not stop the rest', async () => {
  const { db, as, one, staff, paid, customer, refundId, complete, order } = await refundFixture();
  await switchOn(db, 'account_closure');
  const close = async (who: Claims) => one(who, 'select public.close_account($1, $2)', [ACKS, (await one<Overview>(who, 'select public.account_closure_overview()')).fingerprint]);
  // Four closed buyers with finished refunds, one closed buyer with an open refund, one unpaid cancelled order.
  const made: { who: Claims; id: string }[] = [];
  for (let i = 0; i < 4; i += 1) {
    const who = await customer(); const id = await paid(who);
    await one(who, `select public.request_refund($1, 'change', 'TEST ONLY 설명')`, [id]);
    await one(staff, 'select public.studio_refund_approve($1, null)', [await refundId(id)]);
    await complete(await refundId(id));
    await close(who); made.push({ who, id });
  }
  const opened = await customer(); const openedOrder = await paid(opened);
  await one(opened, `select public.request_refund($1, 'change', 'TEST ONLY open')`, [openedOrder]);
  await close(opened);
  const unpaid = await customer(); await order(unpaid); await close(unpaid);
  const run = (sql: string) => db.query<{ r: Record<string, number> }>(`select private.${sql} as r`).then((x) => x.rows[0].r);
  const personal = async () => JSON.stringify([(await db.query('select * from private.closed_account_identity order by 1')).rows,
    (await db.query('select * from public.order_payments order by 1')).rows, (await db.query('select id, customer_note from public.refund_requests order by 1')).rows]);
  assert.equal((await one<Record<string, number>>(staff, 'select public.studio_retention_check()')).due, 0, 'nothing is due yet');
  // Six years pass for everything (synthetic dates, triggers off only for this).
  await db.exec('alter table public.refund_requests disable trigger refund_requests_guard');
  await db.exec(`update public.orders set created_at = created_at - interval '6 years', paid_at = paid_at - interval '6 years', cancelled_at = cancelled_at - interval '6 years', refunded_at = refunded_at - interval '6 years';
    update public.refund_requests set completed_at = completed_at - interval '6 years' where state = 'completed';
    alter table public.refund_requests enable trigger refund_requests_guard`);
  const number = (await db.query<{ n: string }>('select order_number as n from public.orders where id = $1', [made[0].id])).rows[0].n;
  const hold = await one<string>(staff, `select public.studio_retention_hold($1, 'TEST ONLY 분쟁')`, [number]);
  await fails(as(staff, `select public.studio_retention_hold($1, 'again')`, [number]), 'CN_HOLD_EXISTS');
  const before = await personal();
  const dry = await one<Record<string, number>>(staff, 'select public.studio_retention_check()');
  // 4 identities + 4 depositor names + 4 notes + 1 unpaid name are due; 3 of them are held; the open refund is not counted.
  assert.deepEqual([dry.due, dry.held, dry.destroyed, dry.failed], [13, 3, 0, 0]);
  assert.equal(await personal(), before, 'a dry run changes nothing');
  // Destruction: off by default, not reachable for any API role, and the word is needed as well.
  await assert.rejects(run(`retention_run('destroy', 'DESTROY')`), /CN_RETENTION_DISABLED/);
  await fails(as(staff, `select private.retention_run('destroy', 'DESTROY')`), 'permission denied');
  await switchOn(db, 'retention_destruction');
  await assert.rejects(run(`retention_run('destroy')`), /CN_RETENTION_DISABLED/);
  assert.equal(await personal(), before);
  // One record cannot be deleted: it is counted, the others are done, and the next run finishes it.
  await db.exec(`create function public.test_block() returns trigger language plpgsql as $f$ begin if old.user_id = '${made[1].who.sub}' then raise exception 'TEST ONLY blocked'; end if; return old; end $f$;
    create trigger test_block before delete on private.closed_account_identity for each row execute function public.test_block()`);
  const first = await run(`retention_run('destroy', 'DESTROY')`);
  assert.deepEqual([first.due, first.held, first.destroyed, first.failed], [13, 3, 9, 1]);
  await db.exec('drop trigger test_block on private.closed_account_identity');
  const second = await run(`retention_run('destroy', 'DESTROY')`);
  assert.deepEqual([second.due, second.held, second.destroyed, second.failed], [4, 3, 1, 0]);
  assert.deepEqual([(await run(`retention_run('destroy', 'DESTROY')`)).destroyed], [0], 'a repeat finds nothing more');
  // Kept: the held buyer and the open refund. Amounts, dates and states of every order remain.
  assert.deepEqual((await db.query<{ user_id: string }>('select user_id from private.closed_account_identity')).rows.map((r) => r.user_id).sort(), [made[0].who.sub, opened.sub].map(String).sort());
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.orders where status = 'refunded'`)).rows[0].n), 4);
  assert.equal(Number((await db.query<{ n: number }>(`select count(*) as n from public.refund_settlements`)).rows[0].n), 4);
  assert.ok(!JSON.stringify((await db.query('select * from private.retention_runs')).rows).includes('@'), 'the run log copies no personal data');
  // With the switch on, everything else about those rows stays immutable.
  await assert.rejects(db.query(`update public.order_payments set amount_krw = 1`), /CN_IMMUTABLE/);
  await assert.rejects(db.query(`update public.refund_requests set amount_krw = 1 where state = 'completed'`), /CN_REFUND_IMMUTABLE/);
  // Released: due like the rest.
  await one(staff, 'select public.studio_retention_release($1)', [hold]);
  assert.equal((await run(`retention_run('destroy', 'DESTROY')`)).destroyed, 3);
  const view = await one<{ destruction_enabled: boolean; scheduled: boolean; separate: number; policies: { code: string }[] }>(staff, 'select public.studio_retention()');
  assert.deepEqual([view.scheduled, view.separate, view.policies.length], [false, 1, 12]);
  await fails(as(google(reader), 'select public.studio_retention()'), 'CN_ADMIN_REQUIRED');
  await db.close();
});

test('READY-01: readiness reads facts, and hand-recorded items keep who changed them; customers see nothing', async () => {
  const { db, as, one, operator } = await fixture();
  const staff = await operator();
  type Ready = { closure_enabled: boolean; payment_accounts: number; purchase_notice: boolean; items: { key: string; state: string; updated_at: string | null }[] };
  const read = () => one<Ready>(staff, 'select public.studio_readiness()');
  const first = await read();
  assert.deepEqual([first.closure_enabled, first.payment_accounts, first.purchase_notice, first.items.length], [false, 1, true, 9]);
  assert.ok(first.items.every((item) => item.state === 'check' && item.updated_at === null), 'nothing external counts as done by itself');
  await one(staff, `select public.studio_readiness_set('card_sandbox', 'done', 'TEST ONLY')`);
  assert.equal((await read()).items.find((item) => item.key === 'card_sandbox')?.state, 'done');
  await fails(as(staff, `select public.studio_readiness_set('other', 'done', null)`), 'CN_READINESS_INVALID');
  await fails(as(google(reader), 'select public.studio_readiness()'), 'CN_ADMIN_REQUIRED');
  await db.close();
});
