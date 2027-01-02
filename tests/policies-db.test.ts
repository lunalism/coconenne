// Policies kept in the database (migration 22): drafts, versions, schedule, dates, permissions, and what an order records.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { policies, policySlugs } from '../lib/policies/index.ts';
import { fails, fixture, google, migrationFiles, migrations, reader, stub } from './support/database.ts';
import { PGlite } from '@electric-sql/pglite';

const text = (title = 'Synthetic terms', line = 'TEST ONLY text') => ({ title, description: 'About', summary: ['One'], clauses: [{ id: 'purpose', title: 'Purpose', body: [line, { seller: 'identity' }] }] });
type Row = { id: string; state: string; version: number | null; revision: number; in_force: boolean };
type Page = { current: { version: number; content: { title: string }; identity: { values: Record<string, string | null> } } | null; upcoming: { version: number } | null; chosen: { version: number } | null; versions: { version: number }[] };

async function studio() {
  const f = await fixture();
  const staff = await f.operator();
  const day = async (shift = 0) => (await f.db.query<{ d: string }>(`select (private.seoul_day(now()) + $1::int)::text d`, [shift])).rows[0].d;
  const page = (slug = 'terms', locale = 'ko', version: number | null = null) => f.one<Page>(null, `select public.policy_page($1, $2, $3)`, [slug, locale, version]);
  const start = (content: object | null = text(), from: string | null = null, slug = 'terms', locale = 'ko') => f.one<string>(staff, `select public.studio_policy_start($1, $2, $3, $4)`, [slug, locale, from, content && JSON.stringify(content)]);
  const get = (id: string) => f.one<Row>(staff, `select public.studio_policy($1)`, [id]);
  const save = async (id: string, content: object, effective: string | null, notice = 'none', note: string | null = 'First version', source: string | null = null) =>
    f.one(staff, `select public.studio_policy_save($1, $2, $3, $4, $5, $6, $7)`, [id, (await get(id)).revision, JSON.stringify(content), note, notice, effective, source]);
  const publish = async (id: string, at: string | null = null, confirmed = true) => f.one<{ state: string; version: number }>(staff, `select public.studio_policy_publish($1, $2, $3, $4)`, [id, (await get(id)).revision, at, confirmed]);
  const move = async (id: string, to: string) => f.one(staff, `select public.studio_policy_move($1, $2, $3)`, [id, (await get(id)).revision, to]);
  return { ...f, staff, day, page, start, get, save, publish, move };
}

test('POLICY-DB-01: a draft is invisible; publishing makes an unchangeable version; the next draft leaves it standing', async () => {
  const s = await studio();
  const id = await s.start();
  assert.deepEqual((await s.page()).versions, []);
  await fails(s.start(), 'CN_POLICY_OPEN');
  await fails(s.publish(id), 'CN_POLICY_NOTE_REQUIRED');
  await s.save(id, text(), await s.day());
  await fails(s.publish(id, null, false), 'CN_POLICY_CONFIRM_REQUIRED');
  assert.deepEqual([(await s.publish(id)).version, (await s.page()).current?.version], [1, 1]);
  await fails(s.db.query(`update private.policy_documents set content = content || '{"title": "changed"}'`), 'CN_IMMUTABLE');
  await fails(s.db.query(`delete from private.policy_documents`), 'CN_IMMUTABLE');
  const next = await s.start(null, id);
  await s.save(next, text('Changed'), await s.day());
  assert.equal((await s.page()).current?.content.title, 'Synthetic terms');
  await s.publish(next);
  assert.equal((await s.page()).current?.content.title, 'Changed');
  assert.deepEqual((await s.page('terms', 'ko', 1)).chosen?.version, 1);
  // Bringing back an earlier text is a new version; nothing in the history is removed.
  const restored = await s.start(null, id);
  await s.save(restored, text(), await s.day(), 'none', 'Back to version 1');
  await s.publish(restored);
  assert.deepEqual((await s.page()).versions.map((row) => row.version), [3, 2, 1]);
  await s.db.close();
});

test('POLICY-DB-02: a schedule opens by the clock without any job, can be cancelled before, and not after', async () => {
  const s = await studio();
  const id = await s.start();
  await s.save(id, text(), await s.day(2));
  await fails(s.publish(id, '2020-01-01T00:00:00Z'), 'CN_POLICY_TIME_INVALID');
  const soon = new Date(Date.now() + 3600_000).toISOString();
  assert.equal((await s.publish(id, soon)).state, 'scheduled');
  assert.equal((await s.page()).upcoming, null);
  await s.move(id, 'draft');
  assert.equal((await s.get(id)).version, null);
  await s.publish(id, soon);
  await s.db.exec(`alter table private.policy_documents disable trigger policy_documents_guard; update private.policy_documents set publish_at = now() - interval '1 second'; alter table private.policy_documents enable trigger policy_documents_guard`);
  assert.equal((await s.db.query<{ state: unknown }>(`select state from private.policy_documents`)).rows[0].state, 'scheduled');
  assert.equal((await s.page()).upcoming?.version, 1); // visible, and in force only from its day
  assert.equal((await s.page()).current, null);
  await fails(s.move(id, 'draft'), 'CN_POLICY_STATE');
  assert.equal((await s.get(id)).state, 'published');
  await s.db.close();
});

test('POLICY-DB-03: an amendment needs its notice period and never applies backwards', async () => {
  const s = await studio();
  const first = await s.start();
  await s.save(first, text(), await s.day(-1));
  await fails(s.publish(first), 'CN_POLICY_EFFECTIVE_INVALID');
  await s.save(first, text(), await s.day());
  await s.publish(first);
  const next = await s.start(null, first);
  for (const [notice, days] of [['advance', 6], ['reconsent', 29]] as const) { await s.save(next, text('New'), await s.day(days), notice); await fails(s.publish(next), 'CN_POLICY_EFFECTIVE_INVALID'); }
  await s.save(next, text('New'), await s.day(7), 'advance');
  await s.publish(next);
  const page = await s.page();
  assert.deepEqual([page.current?.version, page.upcoming?.version], [1, 2]);
  await s.db.close();
});

test('POLICY-DB-04: text is checked: scripts in links, unknown shapes and unknown inserts are refused; the built-in texts pass', async () => {
  const s = await studio();
  const id = await s.start();
  for (const line of ['[x](javascript:alert(1))', '[x](//evil.test)', '[x](http://plain.test)', '[x](data:text/html,1)', 'Call {{business.secret}}', '', 'a\u0000b'.replace('\u0000', '\u0007')]) await fails(s.save(id, text('T', line), null), 'CN_POLICY_INVALID');
  for (const block of [{ html: '<b>x</b>' }, { list: [] }, { head: ['a'], rows: [['1', '2']], label: 'x' }, { seller: 'all' }]) await fails(s.save(id, { ...text(), clauses: [{ id: 'a', title: 'A', body: [block] }] }, null), 'CN_POLICY_INVALID');
  await fails(s.save(id, { ...text(), clauses: [...text().clauses, ...text().clauses] }, null), 'CN_POLICY_INVALID');
  await s.save(id, text('T', 'See [refunds](/refund#remedy), [mail](mailto:a@example.test), {{support.phone}}. **Important** 확인 중'), await s.day());
  await fails(s.publish(id), 'CN_POLICY_UNSETTLED');
  // Migration 27: the Japanese wording for “to be confirmed” is caught as well.
  await s.save(id, text('T', '保管期間：確認中'), await s.day());
  await fails(s.publish(id), 'CN_POLICY_UNSETTLED');
  await s.move(id, 'archived');
  for (const slug of policySlugs) for (const locale of ['ko', 'en'] as const) assert.match(await s.start(policies[slug][0].text[locale], null, slug, locale), /^[0-9a-f-]{36}$/, `${slug} ${locale}`);
  await s.db.close();
});

test('POLICY-DB-05: two windows cannot overwrite each other; customers and visitors reach no draft and no Studio function', async () => {
  const s = await studio();
  const id = await s.start();
  const seen = (await s.get(id)).revision;
  await s.save(id, text('First window'), null);
  await fails(s.one(s.staff, `select public.studio_policy_save($1, $2, $3, null, 'none', null, null)`, [id, seen, JSON.stringify(text('Second window'))]), 'CN_POLICY_STALE');
  const calls = [`select public.studio_policies()`, `select public.studio_policy('${id}')`, `select public.studio_policy_start('refund', 'ko', null, '{}')`, `select public.studio_policy_save('${id}', 2, '{}', null, 'none', null, null)`,
    `select public.studio_policy_move('${id}', 2, 'archived')`, `select public.studio_policy_publish('${id}', 2, null, true)`, `select public.studio_order_policies('${id}')`, `select public.studio_pending_save('{}')`];
  for (const call of calls) { await fails(s.one(google(reader), call), 'CN_ADMIN_REQUIRED'); await fails(s.one(null, call), 'permission denied'); }
  await fails(s.one(s.staff, `select count(*) from private.policy_documents`), 'permission denied');
  await s.db.close();
});

test('POLICY-DB-06: an order records the versions in force and the seller of that day; earlier orders get nothing made up', async () => {
  const s = await studio();
  const who = google(reader);
  const save = async (values: Record<string, string>) => {
    const now = await s.one<{ values: object; revision: number }>(s.staff, `select public.studio_seller_settings()`);
    await s.one(s.staff, `select public.studio_seller_settings_save($1, $2)`, [JSON.stringify({ ...now.values, ...values }), now.revision]);
  };
  await save({ business_name: 'Synthetic Shop', representative: 'First Person' });
  const before = await s.order(google((await s.db.query<{ id: string }>(`select id from auth.users where email = 'other@example.test'`)).rows[0].id));
  const id = await s.start();
  await s.save(id, text(), await s.day());
  await s.publish(id);
  const order = await s.order(who);
  await save({ representative: 'Second Person', support_phone: '02-1234-5678' });
  const record = (target: string) => s.one<{ policies: { slug: string; version: number }[]; seller: Record<string, string> | null }>(s.staff, `select public.studio_order_policies($1)`, [target]);
  assert.deepEqual((await record(order)).policies.map((row) => [row.slug, row.version]), [['terms', 1]]);
  assert.deepEqual([(await record(order)).seller?.representative, (await record(order)).seller?.support_phone], ['First Person', null]);
  assert.deepEqual((await record(before)).policies, []);
  // Who the seller is stays as published; a new version is needed to change it.
  assert.equal((await s.page()).current?.identity.values.representative, 'First Person');
  assert.deepEqual((await s.as(who, `select slug, version from public.order_policies`)), [{ slug: 'terms', version: 1 }]);
  assert.deepEqual(await s.as(google((await s.db.query<{ id: string }>(`select id from auth.users where email = 'other@example.test'`)).rows[0].id), `select slug from public.order_policies`), []);
  await s.db.close();
});

test('POLICY-DB-07: what is shown as coming soon is a choice, and an empty field is never reported as filled', async () => {
  const s = await studio();
  const shown = () => s.one<{ values: Record<string, string | null>; pending: string[] }>(null, `select public.seller_public()`);
  assert.deepEqual([(await shown()).values.support_phone, (await shown()).pending.includes('support_phone')], [null, true]);
  await s.one(s.staff, `select public.studio_pending_save(array['card_payment'])`);
  assert.deepEqual((await shown()).pending, ['card_payment']);
  await fails(s.one(s.staff, `select public.studio_pending_save(array['representative'])`), 'CN_SELLER_FIELDS');
  await s.db.close();
});

test('POLICY-DB-08: the policies can go live first: 18 and 22, then 16, 19–21 and 23–39, give the same database as the file order', async () => {
  const shape = async (order: number[]) => {
    const db = new PGlite();
    await db.exec(stub);
    for (const n of order) await db.exec(migrations[n - 1]);
    const rows = (await db.query<{ line: string }>(`
      select 'f ' || p.oid::regprocedure || ' ' || md5(regexp_replace(p.prosrc, '\\s+', ' ', 'g')) || ' ' || coalesce(array_to_string(array(select a::text from unnest(p.proacl) a order by 1), ','), '') as line from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
      union all select 'c ' || conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace, 'private'::regnamespace)
      union all select 'a ' || attrelid::regclass || ' ' || attname || ' ' || format_type(atttypid, atttypmod) || ' ' || attnotnull from pg_attribute a join pg_class k on k.oid = a.attrelid where k.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and k.relkind = 'r' and attnum > 0 and not attisdropped
      union all select 't ' || tgrelid::regclass || ' ' || tgname from pg_trigger where not tgisinternal order by 1`)).rows.map((row) => row.line);
    await db.close();
    return rows;
  };
  assert.equal(migrationFiles.length, 39);
  const to = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  assert.deepEqual(await shape([...to(15), 17, 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39]), await shape(to(39)));
});

test('POLICY-DB-09: of several versions with one day the last applies; a later day waits; a draft in Korean can be the text compared with', async () => {
  const s = await studio(), today = await s.day(), later = await s.day(10);
  for (const title of ['One', 'Two', 'Three']) { const id = await s.start(text(title)); await s.save(id, text(title), today); await s.publish(id); }
  const next = await s.start(text('Four')); await s.save(next, text('Four'), later); await s.publish(next);
  const page = await s.page();
  assert.deepEqual([page.current!.version, page.current!.content.title, page.upcoming!.version], [3, 'Three', 4]);
  assert.equal((await s.as<{ title: string }>(null, `select title from public.policy_index() where slug = 'terms' and locale = 'ko'`))[0].title, 'Three');
  const late = await s.start(text('Five')); await s.save(late, text('Five'), today);
  await fails(s.publish(late), 'CN_POLICY_EFFECTIVE_INVALID'); // not before the day already announced
  const ko = await s.start(text('KO'), null, 'refund', 'ko'), en = await s.start(text('EN'), null, 'refund', 'en');
  await s.save(en, text('EN'), today, 'none', 'First version', ko);
  await fails(s.save(ko, text('KO'), today, 'none', 'First version', en), 'CN_POLICY_INVALID');
  await s.db.close();
});
