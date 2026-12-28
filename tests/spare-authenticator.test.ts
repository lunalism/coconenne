// Adding a spare authenticator from Studio (migration 28): a fresh code from the one in use opens a short window for exactly one more.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, fails, fixture, google, reader, type Claims } from './support/database.ts';

async function setup() {
  const f = await fixture();
  const s = await f.operator();
  await f.db.query(`update public.admin_grants set enroll_until = null where user_id = $1`, [admin]);
  const prove = async (who: Claims, factor = f.adminFactor, age = '0 seconds') => {
    await f.db.query(`update auth.sessions set aal = 'aal2', factor_id = $2 where id = $1`, [who.session_id, factor]);
    await f.db.query(`insert into auth.mfa_amr_claims (session_id, authentication_method, updated_at) values ($1, 'totp', now() - $2::interval)
      on conflict (session_id, authentication_method) do update set updated_at = excluded.updated_at`, [who.session_id, age]);
  };
  const begin = async (who: Claims, factor = f.adminFactor) => (await f.service<{ id: string }>(`select public.studio_spare_begin($1, $2, $3) as id`, [who.sub, who.session_id, factor]))[0].id;
  const scan = async (who: Claims, created = 'now()') => {
    const factor = randomUUID();
    await f.db.query(`insert into auth.mfa_factors (id, user_id, factor_type, status, created_at) values ($1, $2, 'totp', 'verified', ${created})`, [factor, admin]);
    await prove(who, factor);
    return factor;
  };
  const register = (who: Claims, factor: string) => f.service(`select public.studio_mfa_register($1, $2, $3)`, [admin, who.session_id, factor]);
  const access = (who: Claims) => f.one<{ admin: boolean; approved_factors: string[]; enroll_open: boolean; spare: { id: string; can_enroll: boolean; this_session: boolean } | null }>(who, `select public.studio_access()`);
  const stage = async (id: string) => (await f.db.query<{ stage: string }>(`select stage from private.studio_spares where id = $1`, [id])).rows[0].stage;
  return { ...f, s, prove, begin, scan, register, access, stage };
}

test('SPARE-DB-01: a fresh code opens one window, one new authenticator closes it, and the first keeps working', async () => {
  const f = await setup(), { s } = f;
  await fails(f.begin(s), 'CN_MFA_SESSION_INVALID'); // signed in, but no code just now
  await f.prove(s, f.adminFactor, '3 minutes');
  await fails(f.begin(s), 'CN_MFA_SESSION_INVALID'); // an old code is not a fresh one
  await f.prove(s);
  const id = await f.begin(s);
  await fails(f.begin(s), 'CN_SPARE_OPEN');
  const open = await f.access(s);
  assert.deepEqual([open.admin, open.enroll_open, open.spare?.can_enroll], [true, false, true]);
  const second = await f.scan(s);
  await f.register(s, second);
  assert.equal(await f.stage(id), 'completed');
  const after = await f.access(s);
  assert.deepEqual([after.admin, after.spare, after.approved_factors], [true, null, [f.adminFactor, second]]);
  const again = await f.verifiedSession(admin, f.adminFactor);
  await f.register(again, f.adminFactor);
  assert.equal(await f.one(again, `select public.is_admin()`), true);
  await f.prove(s);
  await fails(f.begin(s), 'CN_MFA_FACTOR_LIMIT');
  const audit = (await f.db.query<{ kind: string; detail: unknown }>(`select kind, detail from public.audit_events where kind like 'studio_mfa_spare%' order by id`)).rows;
  assert.deepEqual(audit.map(({ kind }) => kind), ['studio_mfa_spare_started', 'studio_mfa_spare_completed']);
  assert.doesNotMatch(JSON.stringify(audit), /secret|otpauth|qr/i);
  await f.db.close();
});

test('SPARE-DB-02: only this session, only a new authenticator, only one; cancel and expiry change nothing else', async () => {
  const f = await setup(), { s } = f;
  const elsewhere = await f.verifiedSession(admin, f.adminFactor);
  await f.register(elsewhere, f.adminFactor);
  await f.prove(s);
  const first = await f.begin(s);
  assert.deepEqual([(await f.access(elsewhere)).spare?.this_session, (await f.access(elsewhere)).spare?.can_enroll], [false, false]);
  await fails(f.register(elsewhere, await f.scan(elsewhere)), 'CN_ENROLL_CLOSED');
  await f.prove(elsewhere);
  await f.register(elsewhere, f.adminFactor);
  await fails(f.register(s, await f.scan(s, `now() - interval '1 hour'`)), 'CN_ENROLL_CLOSED'); // enrolled before the window
  await f.prove(s);
  await f.register(s, f.adminFactor);
  await f.as(s, `select public.studio_spare_cancel($1)`, [first]);
  assert.equal(await f.stage(first), 'cancelled');
  await f.as(s, `select public.studio_spare_cancel($1)`, [first]); // twice is harmless
  await fails(f.as(s, `select public.studio_spare_cancel($1)`, [randomUUID()]), 'CN_SPARE_NOT_FOUND');
  await fails(f.register(s, await f.scan(s)), 'CN_ENROLL_CLOSED');
  await f.prove(s);
  await f.register(s, f.adminFactor);
  await f.prove(s);
  const late = await f.begin(s);
  await f.db.query(`update private.studio_spares set expires_at = now() - interval '1 second' where id = $1`, [late]);
  await fails(f.register(s, await f.scan(s)), 'CN_ENROLL_CLOSED');
  await f.prove(s);
  await f.register(s, f.adminFactor);
  assert.equal((await f.access(s)).spare, null);
  assert.equal(await f.stage(late), 'expired');
  assert.deepEqual((await f.access(s)).approved_factors, [f.adminFactor]);
  await f.db.close();
});

test('SPARE-DB-03: nobody else can open or close a window, and a replacement cannot run beside it', async () => {
  const f = await setup(), { s } = f;
  await f.prove(s);
  for (const who of [s, google(reader), null]) await fails(f.as(who, `select public.studio_spare_begin($1, $2, $3)`, [admin, s.session_id, f.adminFactor]), 'permission denied');
  await fails(f.begin(google(reader)), 'CN_ADMIN_REQUIRED');
  await fails(f.begin(s, randomUUID()), 'CN_MFA_SESSION_INVALID');
  const unregistered = await f.verifiedSession(admin, f.adminFactor);
  await f.prove(unregistered);
  await fails(f.begin(unregistered), 'CN_ADMIN_REQUIRED');
  const id = await f.begin(s);
  await fails(f.as(google(reader), `select public.studio_spare_cancel($1)`, [id]), 'CN_ADMIN_REQUIRED');
  await fails(f.as(s, `select * from private.studio_spares`), 'permission denied');
  await fails(f.db.query(`insert into private.studio_spares (user_id, session_id, verified_factor, expires_at) values ($1, $2, $3, now())`, [admin, s.session_id, f.adminFactor]), 'studio_spares_one_open');
  await f.db.query(`update public.admin_grants set revoked_at = now() where user_id = $1`, [admin]);
  await fails(f.register(s, await f.scan(s)), 'CN_ADMIN_REQUIRED');
  await f.db.close();
});
