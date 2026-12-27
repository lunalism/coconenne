// The migrations in PGlite with synthetic users, one product and consent texts (shared by the database tests).
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

export const root = join(import.meta.dirname, '../..');
export const stub = readFileSync(join(root, 'tests/support/supabase-stub.sql'), 'utf8');
export const migrationFiles = readdirSync(join(root, 'supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
export const migrations = migrationFiles
  .map((name) => readFileSync(join(root, 'supabase/migrations', name), 'utf8'));

export const reader = randomUUID();
export const other = randomUUID();
export const admin = randomUUID();
export const emailOnly = randomUUID();
export const digest = 'a'.repeat(64);
export const BUY = 'test-purchase-v1';
export const GET = 'test-download-v1';
// Synthetic payment account (TEST ONLY; never a real bank account).
export const ACCOUNT = '0a0a0a0a-0000-4000-8000-00000000a001';
export const PAYER = 'Synthetic Payer';

export type Claims = Record<string, unknown>;
export const google = (sub: string, session = randomUUID()): Claims => ({
  sub, role: 'authenticated', session_id: session,
  app_metadata: { provider: 'google', providers: ['google'] },
  amr: [{ method: 'oauth', timestamp: 1 }],
});

export async function fixture(beforeMigrations = '') {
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

export const fails = (promise: Promise<unknown>, text: string) =>
  assert.rejects(promise, (error: Error) => error.message.includes(text), `expected ${text}`);
