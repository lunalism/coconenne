// The sale settings in the database (migration 31). Synthetic data; no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allOpen, type SaleControls } from '../lib/commerce/controls.ts';
import { builtInListing, storedShape } from '../lib/commerce/listings.ts';
import { admin, fails, fixture, google, reader } from './support/database.ts';

const save = `select public.studio_sale_controls_save($1, $2, $3, $4)`, now = `select public.sale_controls()`;
const shape = (over: Partial<Record<keyof SaleControls, unknown>> = {}) => JSON.stringify({ ...allOpen, ...over });

test('CONTROL-DB-01: only the operator with the second factor saves; visitors read the settings and nothing else', async () => {
  const f = await fixture();
  for (const caller of [null, google(reader), google(admin)]) {
    await assert.rejects(f.one(caller, save, [0, shape(), null, null]));
    await assert.rejects(f.one(caller, `select public.studio_sale_controls()`));
    await fails(f.as(caller, `select * from private.sale_controls`), 'permission denied');
  }
  await fails(f.service(`select * from private.sale_controls`), 'permission denied');
  assert.equal(await f.one(null, now), null, 'nothing saved: the site keeps everything on');
  const boss = await f.operator();
  assert.equal(await f.one(boss, save, [0, shape({ ja: false }), '점검', null]), 1);
  assert.deepEqual(await f.one(null, now), { ...allOpen, ja: false }, 'no note, no name');
  await f.db.close();
});

test('CONTROL-DB-02: a stale form changes nothing; an earlier setting comes back as a new row; the history stays', async () => {
  const f = await fixture(), boss = await f.operator();
  await f.one(boss, save, [0, shape({ all: false }), null, null]);
  await fails(f.one(boss, save, [0, shape(), null, null]), 'CN_SALE_STALE');
  assert.equal(await f.one(boss, save, [1, shape({ en: false, notice_en: 'Back on Monday.' }), null, null]), 2);
  assert.equal(await f.one(boss, save, [2, shape({ en: false, notice_en: 'Back on Monday.' }), null, null]), 2, 'the same again is no change');
  assert.equal(await f.one(boss, save, [2, null, null, 1]), 3);
  assert.deepEqual(await f.one(null, now), { ...allOpen, all: false });
  await fails(f.one(boss, save, [3, null, null, 99]), 'CN_SALE_INVALID');
  const history = await f.one<{ id: number; restored_from: number | null }[]>(boss, `select public.studio_sale_controls()`);
  assert.deepEqual(history.map((row) => [row.id, row.restored_from]), [[3, 1], [2, null], [1, null]]);
  for (const sql of [`update private.sale_controls set note = 'x'`, `delete from private.sale_controls`]) await fails(f.db.query(sql), 'CN_SALE_HISTORY');
  const audit = (await f.db.query<{ detail: Record<string, unknown> }>(`select detail from public.audit_events where kind = 'sale_controls_saved' order by id`)).rows;
  assert.equal(audit.length, 3); assert.equal(audit[2].detail.restored_from, 1); assert.ok(!('notice_en' in audit[1].detail));
  await f.db.close();
});

test('CONTROL-DB-03: wrong settings are refused', async () => {
  const f = await fixture(), boss = await f.operator();
  for (const bad of [{ all: 'true' }, { ko: null }, { extra: true }, { notice_ko: '' }, { notice_ko: '<b>x</b>' }, { notice_ja: 'x'.repeat(201) }, { notice_en: 3 }, { notice_en: 'a\nb' }]) await fails(f.one(boss, save, [0, shape(bad as never), null, null]), 'CN_SALE_INVALID');
  await fails(f.one(boss, save, [0, null, null, null]), 'CN_SALE_INVALID');
  await fails(f.one(boss, save, [0, shape(), '<x>', null]), 'CN_SALE_INVALID');
  assert.equal(await f.one(null, now), null);
  await f.db.close();
});

test('CONTROL-DB-04: the locks of the site’s own shop do not move with any sale setting', async () => {
  const f = await fixture(), boss = await f.operator(), locks = async () => (await f.db.query(`select name, enabled, changed_at from private.feature_switches order by name`)).rows;
  await f.one(boss, `select public.studio_site_switch('own_orders', false)`); await f.one(boss, `select public.studio_site_switch('new_members', false)`);
  const before = await locks();
  await f.one(boss, save, [0, shape({ all: false, free: false, outside_free: false }), null, null]); await f.one(boss, save, [1, shape(), null, null]);
  assert.deepEqual(await locks(), before);
  await f.db.close();
});

test('CONTROL-DB-05: “판매 종료” is stored for a page, a version and a single product, and stays visible as such', async () => {
  const f = await fixture(), boss = await f.operator(), url = 'https://example-shop.gumroad.com/l/sample', data = storedShape(builtInListing('bimoji-ko'));
  await f.one(boss, `select public.studio_external_listing_save('bimoji-ko', 0, $1)`, [JSON.stringify({ ...data, url, state: 'ended', options: data.options.map((option, i) => (i ? option : { ...option, state: 'ended' })) })]);
  await f.one(boss, `select public.studio_external_offer_save('test-workbook', 'gumroad', 'all', 0, $1)`, [JSON.stringify({ url, price_mode: 'at_seller', state: 'ended', visible: true })]);
  const answer = await f.one<{ listings: { data: { state: string } }[]; held: unknown[] }>(null, `select public.external_listings()`);
  assert.equal(answer.listings[0].data.state, 'ended'); assert.deepEqual(answer.held, []);
  const sale = await f.one<{ state: string; url: string | null }[]>(null, `select public.external_sale()`);
  assert.deepEqual(sale.map((row) => [row.state, row.url]), [['ended', null]]);
  await f.db.close();
});
