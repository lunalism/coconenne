// Texts, projects and media managed in Studio (migration 25): what a visitor can read, versions, schedule, order, bulk changes, permissions.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { fails, fixture, google, reader } from './support/database.ts';

const text = (name = 'Synthetic', shared: object = {}) => ({ shared, ko: { name }, en: { name: `${name} EN` }, checked: { en: 'abc' } });
type Version = { id: string; state: string; version: number | null; revision: number };
type Public = { key: string; shown: boolean; version?: number; content?: { ko: { name: string }; shared: object; checked?: object }; sort?: number | null };

async function studio() {
  const f = await fixture(), staff = await f.operator();
  const seen = (kind = 'project') => f.one<Public[]>(null, `select public.content_public($1)`, [kind]);
  const start = (key: string, content: object | null = text(), { kind = 'project', builtin = false, from = null as string | null } = {}) =>
    f.one<Version>(staff, `select public.studio_content_start($1, $2, $3, $4, $5)`, [kind, key, builtin, content && JSON.stringify(content), from]);
  const save = (v: Version, content: object, note = '') => f.one<Version>(staff, `select public.studio_content_save($1, $2, $3, $4)`, [v.id, v.revision, JSON.stringify(content), note]);
  const publish = (v: Version, at: string | null = null) => f.one<Version>(staff, `select public.studio_content_publish($1, $2, $3)`, [v.id, v.revision, at]);
  const move = (v: Version, to: string) => f.one<Version>(staff, `select public.studio_content_move($1, $2, $3)`, [v.id, v.revision, to]);
  const show = (key: string, revision: number, to: string, builtin = false, kind = 'project') => f.one<{ revision: number }>(staff, `select public.studio_content_show($1, $2, $3, $4, $5)`, [kind, key, builtin, revision, to]);
  return { ...f, staff, seen, start, save, publish, move, show };
}

test('CONTENT-DB-01: a draft and a hidden project are in no public answer, not even by name; publishing and going back make new versions', async () => {
  const s = await studio();
  const draft = await s.start('secret-project');
  assert.deepEqual(await s.seen(), []);
  await fails(s.start('secret-project'), 'CN_CONTENT_OPEN');
  const first = await s.publish(draft);
  assert.equal(first.version, 1);
  const shown = (await s.seen())[0];
  assert.deepEqual([shown.key, shown.version, shown.content?.ko.name, shown.content?.checked], ['secret-project', 1, 'Synthetic', undefined]);
  await fails(s.db.query(`update private.content_versions set content = content || '{"ko": {"name": "changed"}}'`), 'CN_IMMUTABLE');
  await fails(s.db.query(`delete from private.content_versions`), 'CN_IMMUTABLE');
  const second = await s.start('secret-project', text('Changed'));
  const saved = await s.save(second, text('Changed again'));
  assert.equal((await s.seen())[0].content?.ko.name, 'Synthetic');
  await fails(s.save(second, text('Other window')), 'CN_CONTENT_STALE');
  await s.publish(saved);
  assert.equal((await s.seen())[0].content?.ko.name, 'Changed again');
  await s.publish(await s.start('secret-project', null, { from: first.id }));
  assert.deepEqual([(await s.seen())[0].version, (await s.seen())[0].content?.ko.name], [3, 'Synthetic']);
  const history = await s.one<Version[]>(s.staff, `select public.studio_content_history('project', 'secret-project')`);
  assert.deepEqual(history.map((row) => row.version), [3, 2, 1]);
  const hidden = await s.show('secret-project', 1, 'hidden');
  assert.deepEqual(await s.seen(), []);
  await fails(s.show('secret-project', 1, 'shown'), 'CN_CONTENT_STALE');
  await s.show('secret-project', hidden.revision, 'shown');
  assert.equal((await s.seen()).length, 1);
  // A part of the site itself: visitors are told that it is hidden, without its texts.
  await s.show('otf', 1, 'hidden', true);
  assert.deepEqual((await s.seen()).find((row) => row.key === 'otf'), { key: 'otf', shown: false });
  await s.db.close();
});

test('CONTENT-DB-02: a planned publication opens by the clock, without any job; until then it can be taken back', async () => {
  const s = await studio();
  await s.publish(await s.start('main', text('Now'), { kind: 'home', builtin: true }));
  const next = await s.start('main', text('Later'), { kind: 'home', builtin: true });
  await fails(s.publish(next, '2020-01-01T00:00:00Z'), 'CN_CONTENT_TIME');
  const soon = new Date(Date.now() + 1500).toISOString(), planned = await s.publish(next, soon);
  assert.equal(planned.state, 'scheduled');
  assert.equal((await s.seen('home'))[0].content?.ko.name, 'Now');
  const schedule = () => s.one<{ last: string; next: string | null }>(null, `select public.content_schedule()`);
  assert.equal(Date.parse((await schedule()).next!), Date.parse(soon));
  const back = await s.move(planned, 'draft');
  assert.deepEqual([back.state, back.version], ['draft', null]);
  const again = await s.publish(back, new Date(Date.now() + 700).toISOString());
  await new Promise((done) => setTimeout(done, 900));
  assert.equal((await s.seen('home'))[0].content?.ko.name, 'Later');
  assert.equal((await schedule()).next, null);
  await fails(s.move(again, 'draft'), 'CN_CONTENT_STATE');
  await s.move(await s.start('main', text('Put away'), { kind: 'home' }), 'discarded');
  await s.start('main', text('Free again'), { kind: 'home' });
  await s.db.close();
});

test('CONTENT-DB-03: texts are checked: no script addresses, no control characters, no unknown parts, no missing file', async () => {
  const s = await studio();
  for (const [name, bad] of Object.entries({
    script: text('x', { site_url: 'javascript:alert(1)' }), http: text('x', { site_url: 'http://example.com' }), other: text('x', { site_url: '//evil.example' }),
    control: text('a\u0007b'), bidi: text('a\u202eb'), long: text('a'.repeat(6001)), key: { shared: { 'A b': 'x' }, ko: {} }, part: { shared: {}, ko: {}, admin: {} }, shape: { shared: [], ko: {} },
    nested: text('x', { list: [{ a: 1 }] }), missing: { shared: {} }, media: text('x', { cover_media: randomUUID() }), mediaText: text('x', { cover_media: '../etc' }),
  })) await assert.rejects(s.start(`bad-${name.toLowerCase()}`, bad), /CN_CONTENT_INVALID/, name);
  await fails(s.start('Bad Key'), 'CN_CONTENT_INVALID');
  await s.start('good', text('줄\n바꿈', { site_url: 'https://example.com/a?b=1', other_url: '/books', on: true, year: 2027, list: ['a', 'b'] }));
  await s.db.close();
});

test('CONTENT-DB-04: many at once is all or nothing, says how many, and refuses what changed meanwhile', async () => {
  const s = await studio();
  const bulk = (rows: object[], expected = rows.length) => s.one<number>(s.staff, `select public.studio_content_bulk('product', $1, 'All colours', $2)`, [JSON.stringify(rows), expected]);
  const row = (key: string, base = 0, name = 'Bulk') => ({ key, builtin: true, content: text(name), base });
  await fails(bulk([row('d-1'), row('d-2')], 3), 'CN_CONTENT_INVALID');
  await fails(bulk([row('d-1'), row('d-1')]), 'CN_CONTENT_INVALID');
  await s.publish(await s.start('d-2', text('Own'), { kind: 'product', builtin: true }));
  await fails(bulk([row('d-1'), row('d-2')]), 'CN_CONTENT_STALE');
  assert.deepEqual((await s.seen('product')).map((entry) => entry.key), ['d-2']);
  assert.equal(await bulk([row('d-1'), row('d-2', 1)]), 2);
  assert.deepEqual((await s.seen('product')).map((entry) => [entry.key, entry.version, entry.content?.ko.name]), [['d-1', 1, 'Bulk'], ['d-2', 2, 'Bulk']]);
  await s.start('d-1', text('Open'), { kind: 'product' });
  await fails(bulk([row('d-1', 1)]), 'CN_CONTENT_OPEN');
  await s.db.close();
});

test('CONTENT-DB-05: the order of projects is stored for all of them at once and refused when it changed', async () => {
  const s = await studio();
  const arrange = (rows: object[]) => s.one<number>(s.staff, `select public.studio_content_arrange('project', $1)`, [JSON.stringify(rows)]);
  await s.publish(await s.start('new-one'));
  const row = (key: string, revision: number, builtin = true) => ({ key, builtin, on_home: true, on_list: true, revision });
  assert.equal(await arrange([row('fumiune', 0), row('new-one', 1, false), row('mellow', 0)]), 3);
  assert.deepEqual((await s.seen()).map((entry) => entry.key), ['fumiune', 'new-one', 'mellow']);
  await fails(arrange([row('mellow', 0)]), 'CN_CONTENT_STALE');
  await arrange([row('mellow', 2), row('fumiune', 2), row('new-one', 2, false)]);
  assert.deepEqual((await s.seen()).map((entry) => entry.key), ['mellow', 'fumiune', 'new-one']);
  await s.db.close();
});

test('CONTENT-DB-06: a file is public only while a published text of something shown uses it, and cannot be put away meanwhile', async () => {
  const s = await studio(), id = randomUUID(), paths = JSON.stringify({ original: `${id}/original.webp`, 640: `${id}/640.webp` });
  const add = (file: string, body: string) => s.one(s.staff, `select public.studio_media_add($1, 'image', 'Synthetic', 'image/webp', 100, 1200, 800, $2, '{"ko": "그림"}')`, [file, body]);
  await fails(add(randomUUID(), paths), 'CN_MEDIA_INVALID');
  await add(id, paths);
  const seen = () => s.one<{ sizes: number[]; paths?: object }[]>(null, `select public.media_public($1)`, [`${id},x`]);
  const object = async () => (await s.service<{ o: { public: boolean } }>(`select public.media_object($1) o`, [id]))[0].o.public;
  assert.deepEqual([await seen(), await object()], [[], false]);
  const draft = await s.start('with-picture', text('x', { cover_media: id }));
  assert.deepEqual([await seen(), await object()], [[], false]);
  await s.publish(draft);
  assert.deepEqual([(await seen())[0].sizes, (await seen())[0].paths, await object()], [[640], undefined, true]);
  await fails(s.one(s.staff, `select public.studio_media_change($1, 'Synthetic', '{}', true)`, [id]), 'CN_MEDIA_USED');
  await s.show('with-picture', 1, 'hidden');
  assert.deepEqual([await seen(), await object()], [[], false]);
  const media = await s.one<{ used: object[] }[]>(s.staff, `select public.studio_media()`);
  assert.deepEqual(media[0].used, [{ key: 'with-picture', kind: 'project', state: 'public' }]);
  await fails(s.db.query(`delete from private.media_files`), 'CN_IMMUTABLE');
  await s.db.close();
});

test('CONTENT-DB-07: visitors, signed-in customers and an operator without the second factor get nothing of Studio', async () => {
  const s = await studio();
  await s.start('secret-project');
  const calls = [`select public.studio_content('project')`, `select public.studio_content_history('project', 'secret-project')`, `select public.studio_content_start('project', 'x', false, '{"shared":{},"ko":{}}', null)`,
    `select public.studio_content_bulk('product', '[]', '', 0)`, `select public.studio_content_show('project', 'secret-project', false, 1, 'shown')`, `select public.studio_content_arrange('project', '[]')`, `select public.studio_media()`];
  for (const who of [null, google(reader), google((await s.db.query<{ user_id: string }>(`select user_id from public.admin_grants`)).rows[0].user_id)]) for (const call of calls) await assert.rejects(s.one(who, call), /CN_ADMIN_REQUIRED|permission denied/, call);
  for (const table of ['content_items', 'content_versions', 'media_files']) await assert.rejects(s.one(google(reader), `select count(*) from private.${table}`), /permission denied/);
  await assert.rejects(s.one(null, `select public.media_object('${randomUUID()}')`), /permission denied/);
  await s.db.close();
});
