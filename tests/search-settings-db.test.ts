// The search settings in the database (migration 36). Synthetic data; no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closedSettings, type SearchSettings } from '../lib/seo/settings.ts';
import { admin, fails, fixture, google, reader } from './support/database.ts';

const save = `select public.studio_search_save($1, $2, $3, $4)`, now = `select public.search_settings()`, note = `select public.studio_search_engine_save($1, $2, $3, $4, $5)`;
const shape = (over: Partial<Record<keyof SearchSettings, unknown>> = {}) => JSON.stringify({ ...closedSettings, ...over });

test('SEARCH-DB-01: only the operator with the second factor saves; visitors read the settings and nothing else', async () => {
  const f = await fixture();
  for (const caller of [null, google(reader), google(admin)]) {
    await assert.rejects(f.one(caller, save, [0, shape({ indexing: true }), null, null]));
    await assert.rejects(f.one(caller, note, ['google', 0, 'verified', null, null]));
    await assert.rejects(f.one(caller, `select public.studio_search()`));
    for (const table of ['search_settings', 'search_engines']) await fails(f.as(caller, `select * from private.${table}`), 'permission denied');
  }
  await fails(f.service(`select * from private.search_settings`), 'permission denied');
  assert.equal(await f.one(null, now), null, 'nothing saved: out of search');
  const boss = await f.operator();
  assert.equal(await f.one(boss, save, [0, shape({ indexing: true }), '열기', null]), 1);
  assert.deepEqual(await f.one(null, now), { ...closedSettings, indexing: true }, 'no note, no name');
  await f.db.close();
});

test('SEARCH-DB-02: a stale form changes nothing; an earlier setting comes back as a new row; the history stays', async () => {
  const f = await fixture(), boss = await f.operator();
  await f.one(boss, save, [0, shape(), null, null]);
  await fails(f.one(boss, save, [0, shape({ indexing: true }), null, null]), 'CN_SEARCH_STALE');
  assert.equal(await f.one(boss, save, [1, shape({ indexing: true, verify_google: 'abcdefgh1234' }), null, null]), 2);
  assert.equal(await f.one(boss, save, [2, shape({ indexing: true, verify_google: 'abcdefgh1234' }), null, null]), 2, 'the same again is no change');
  assert.equal(await f.one(boss, save, [2, null, null, 1]), 3);
  assert.deepEqual(await f.one(null, now), closedSettings);
  await fails(f.one(boss, save, [3, null, null, 99]), 'CN_SEARCH_INVALID');
  for (const sql of [`update private.search_settings set note = 'x'`, `delete from private.search_settings`]) await fails(f.db.query(sql), 'CN_SEARCH_HISTORY');
  const audit = (await f.db.query<{ detail: Record<string, unknown> }>(`select detail from public.audit_events where kind = 'search_settings_saved' order by id`)).rows;
  assert.equal(audit.length, 3); assert.equal(audit[1].detail.indexing, true); assert.ok(!JSON.stringify(audit).includes('abcdefgh1234'));
  await f.db.close();
});

test('SEARCH-DB-03: wrong settings are refused and nothing is kept', async () => {
  const f = await fixture(), boss = await f.operator();
  for (const bad of [{ indexing: 'true' }, { ai_search: null }, { extra: true }, { verify_google: '' }, { verify_naver: '<meta>' }, { verify_bing: 'short' }, { verify_bing: 7 }]) await fails(f.one(boss, save, [0, shape(bad as never), null, null]), 'CN_SEARCH_INVALID');
  await fails(f.one(boss, save, [0, null, null, null]), 'CN_SEARCH_INVALID');
  await fails(f.one(boss, save, [0, shape(), '<x>', null]), 'CN_SEARCH_INVALID');
  assert.equal(await f.one(null, now), null);
  await f.db.close();
});

test('SEARCH-DB-04: the notes about search services are the operator’s own and change no setting', async () => {
  const f = await fixture(), boss = await f.operator();
  assert.equal(await f.one(boss, note, ['google', 0, 'submitted', '2026-12-31', 'TXT']), 1);
  await fails(f.one(boss, note, ['google', 0, 'verified', null, null]), 'CN_SEARCH_STALE');
  assert.equal(await f.one(boss, note, ['google', 1, 'verified', null, null]), 2);
  for (const bad of [['other', 0, 'none', null, null], ['bing', 0, 'done', null, null], ['bing', 0, null, null, null], ['bing', 0, 'none', '2099-01-01', null], ['bing', 0, 'none', null, '<b>']]) await fails(f.one(boss, note, bad), 'CN_SEARCH_INVALID');
  const seen = await f.one<{ settings: unknown[]; engines: { engine: string; state: string; revision: number }[] }>(boss, `select public.studio_search()`);
  assert.deepEqual([seen.settings.length, seen.engines.map((row) => [row.engine, row.state, row.revision])], [0, [['google', 'verified', 2]]]);
  assert.equal(await f.one(null, now), null);
  await f.db.close();
});
