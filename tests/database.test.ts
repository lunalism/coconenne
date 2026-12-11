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
const migrations = readdirSync(join(root, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort()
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

async function fixture() {
  const db = new PGlite();
  await db.exec(stub);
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
  const order = (who: Claims) => one<string>(who, `select public.place_order('test-workbook', $1)`, [BUY]);
  const issue = (who: Claims, id: string) => one<string>(who, `select public.issue_download($1, $2)`, [id, GET]);
  return { db, as, one, signOut, order, issue, asset };
}

const fails = (promise: Promise<unknown>, text: string) =>
  assert.rejects(promise, (error: Error) => error.message.includes(text), `expected ${text}`);

test('RLS: API roles read only what they own and cannot write tables directly', async () => {
  const { db, as, one } = await fixture();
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
  assert.equal(await one(google(admin), `select public.is_admin()`), true);
  assert.equal((await as(google(admin), `select * from public.asset_versions`)).length, 1);
  assert.equal((await as(google(admin), `select * from public.consent_documents`)).length, 3);
  await db.close();
});

test('T02/T03/T12: Google-only orders, server price, ownership and admin grants', async () => {
  const { db, as, one, order } = await fixture();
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
  await fails(as(google(admin), `select public.confirm_payment($1, '  ')`, [id]), 'CN_EVIDENCE_REQUIRED');
  await fails(as(google(reader), `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await fails(as(google(admin), `select public.set_product_status('test-draft', 'published')`), 'CN_PRODUCT_INCOMPLETE');

  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-1')`, [id]);
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-1')`, [id]);
  const counts = (await db.query(`select
      (select count(*) from public.payment_confirmations where order_id = $1)::int as confirmations,
      (select count(*) from public.notification_outbox where order_id = $1)::int as outbox,
      (select count(*) from public.audit_events where order_id = $1 and kind = 'payment_confirmed')::int as audits`, [id])).rows[0];
  assert.deepEqual(counts, { confirmations: 1, outbox: 1, audits: 1 });
  assert.equal((await as(google(admin), `select id from public.orders`)).length, 1);

  await db.query(`update public.admin_grants set revoked_at = now() where user_id = $1`, [admin]);
  assert.equal(await one(google(admin), `select public.is_admin()`), false);
  await fails(as(google(admin), `select public.set_product_status('test-workbook', 'archived')`), 'CN_ADMIN_REQUIRED');
  await db.close();
});

test('Logged-out tokens: a signed but revoked session can no longer read or change anything', async () => {
  const { db, as, one, signOut, order, issue } = await fixture();
  const me = google(reader);
  const id = await order(me);
  const staff = google(admin);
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
  const { db, as, one, order, issue } = await fixture();
  const me = google(reader);
  await fails(as(me, `select public.place_order('test-workbook', null)`), 'CN_CONSENT_REQUIRED');
  await fails(as(me, `select public.place_order('test-workbook', 'test-purchase-draft')`), 'CN_CONSENT_INVALID');
  await fails(as(me, `select public.place_order('test-workbook', $1)`, [GET]), 'CN_CONSENT_INVALID');
  const id = await order(me);
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-c')`, [id]);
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
  const { db, as, one, order, issue } = await fixture();
  const session = randomUUID();
  const me = google(reader, session);
  const id = await order(me);
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-2')`, [id]);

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
  const { db, as, issue } = await fixture();
  const me = google(reader);
  const product = (await db.query<{ id: string }>(`insert into public.products (slug, title, price_krw) values ('test-large', 'Synthetic large', 1) returning id`)).rows[0].id;
  const asset = (await db.query<{ id: string }>(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label)
    values ($1, 'test/large.pdf', 57033615, $2, 'v1') returning id`, [product, digest])).rows[0].id;
  await db.query(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset, product]);
  const id = (await as<{ place_order: string }>(me, `select public.place_order('test-large', $1)`, [BUY]))[0].place_order;
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-l')`, [id]);
  const attempt = await issue(me, id);
  const [row] = await as<{ expires_at: Date }>(me, `select expires_at from public.begin_download($1)`, [attempt]);
  const seconds = (row.expires_at.getTime() - Date.now()) / 1000;
  assert.ok(seconds > 120 + 57033615 / 131072 - 5 && seconds <= 120 + Math.ceil(57033615 / 131072) + 1, `lease ${seconds}`);
  await db.close();
});

test('T09/T10/T21: refund locks out transfers; ambiguity keeps refund rights; remedy survives receipt', async () => {
  const { db, as, one, order, issue } = await fixture();
  const me = google(reader);
  const id = await order(me);
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-3')`, [id]);
  const racing = await issue(me, id);
  await as(me, `select * from public.begin_download($1)`, [racing]);
  assert.equal(await one(me, `select public.finish_download($1, null, null, true)`, [racing]), false);
  assert.equal(await one(me, `select public.request_refund($1, 'change')`, [id]), 'refund_requested');
  await fails(as(me, `select public.issue_download($1, $2)`, [id, GET]), 'CN_NOT_PAID');
  assert.equal(await one(me, `select public.request_refund($1, 'remedy')`, [id]), 'refund_requested');

  const theirs = google(other);
  const second = await order(theirs);
  await as(google(admin), `select public.confirm_payment($1, 'bank-ref-test-4')`, [second]);
  const inflight = await issue(theirs, second);
  await as(theirs, `select * from public.begin_download($1)`, [inflight]);
  assert.equal(await one(theirs, `select public.request_refund($1, 'change')`, [second]), 'refund_requested');
  assert.equal(await one(theirs, `select public.finish_download($1, 10, $2, false)`, [inflight, digest]), false);
  assert.equal(await one(theirs, `select state from public.download_attempts where id = $1`, [inflight]), 'ambiguous');

  const buyer = google(admin);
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
  const { db, as, asset } = await fixture();
  const staff = google(admin);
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

test('supabase/verify.sql returns the documented expected values', async () => {
  const { db } = await fixture();
  const [row] = (await db.query<Record<string, unknown>>(readFileSync(join(root, 'supabase/verify.sql'), 'utf8'))).rows;
  assert.deepEqual({ ...row, tables: Number(row.tables), tables_without_rls: Number(row.tables_without_rls), functions: Number(row.functions) }, {
    tables: 12, tables_without_rls: 0, bucket_public: false, functions: 9, anon_reads_orders: false,
    authenticated_writes_orders: false, service_role_inserts_verifications: true, definer_reads_auth_sessions: true,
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
  const { db, as } = await fixture();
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
  await fails(as(google(admin), `select public.set_product_status('bimoji-monthly-01', 'published')`), 'CN_PRODUCT_INCOMPLETE');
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
