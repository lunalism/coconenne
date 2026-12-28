// The outside product pages in the database (migration 26). Synthetic data; no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builtInListing, storedShape } from '../lib/commerce/listings.ts';
import { admin, fails, fixture, google, reader } from './support/database.ts';

const url = 'https://example-shop.gumroad.com/l/sample', save = `select public.studio_external_listing_save($1, $2, $3)`;
const shape = (over = {}) => JSON.stringify({ ...storedShape(builtInListing('korean-handwriting-ja')), url, ...over });
type Row = { id: string; link_state: string; data: { url: string; options: { key: string; name: string; checked: boolean }[] } };
type Answer = { listings: Row[]; held: { slug: string; locale: string }[] };

test('LISTING-01: only operators with the second factor write; visitors read the public answer and never the table', async () => {
  const f = await fixture();
  for (const caller of [null, google(reader), google(admin)]) {
    await assert.rejects(f.one(caller, save, ['korean-handwriting-ja', 0, shape()]));
    await assert.rejects(f.one(caller, `select public.studio_external_listings()`));
    await fails(f.as(caller, `select * from private.external_listings`), 'permission denied');
    await fails(f.as(caller, `select private.listing_valid('{}'::jsonb)`), 'permission denied');
  }
  await fails(f.service(`select * from private.external_listings`), 'permission denied');
  assert.deepEqual(await f.one<Answer>(null, `select public.external_listings()`), { listings: [], held: [] });
  await f.db.close();
});

test('LISTING-02: a new address or version name has to be seen again; the operator cannot declare it checked', async () => {
  const f = await fixture(), boss = await f.operator(), id = 'korean-handwriting-ja', seen = async () => (await f.one<Answer>(null, `select public.external_listings()`)).listings[0];
  const checked = (revision: number, ok: boolean, keys: string[]) => f.one(boss, `select public.studio_external_listing_checked($1, $2, $3, 'http_200', $4)`, [id, revision, ok, keys]);
  assert.deepEqual(await f.one(boss, save, [id, 0, shape()]), { revision: 1, link_state: 'unchecked' });
  assert.ok((await seen()).data.options.every((option) => !option.checked), 'the form says checked, the database does not believe it');
  await checked(1, true, ['01', '02']);
  assert.deepEqual((await seen()).data.options.filter((option) => option.checked).map((option) => option.key), ['01', '02']);
  assert.deepEqual((await seen()).data.options.map((option) => option.key), storedShape(builtInListing(id)).options.map((option) => option.key), 'the order stays');
  const renamed = storedShape(builtInListing(id)).options.map((option) => (option.key === '02' ? { ...option, name: '2月' } : option));
  assert.deepEqual(await f.one(boss, save, [id, 1, shape({ options: renamed })]), { revision: 2, link_state: 'ok' });
  assert.deepEqual((await seen()).data.options.filter((option) => option.checked).map((option) => option.key), ['01']);
  assert.deepEqual(await f.one(boss, save, [id, 2, shape({ url: `${url}2` })]), { revision: 3, link_state: 'unchecked' });
  await fails(checked(2, true, []), 'CN_LISTING_STALE');
  await fails(f.one(boss, `select public.studio_external_listing_reset($1, 1)`, [id]), 'CN_LISTING_STALE');
  assert.equal(await f.one(boss, `select public.studio_external_listing_reset($1, 3)`, [id]), true);
  assert.deepEqual((await f.one<Answer>(null, `select public.external_listings()`)).listings, []);
  const kinds = (await f.db.query<{ kind: string }>(`select kind from public.audit_events where kind like 'external_listing%' order by id`)).rows.map((row) => row.kind);
  assert.deepEqual(kinds, ['external_listing_saved', 'external_listing_checked', 'external_listing_saved', 'external_listing_saved', 'external_listing_reset']);
  await f.db.close();
});

test('LISTING-03: wrong records and stale forms are refused and change nothing', async () => {
  const f = await fixture(), boss = await f.operator(), put = (over: object, revision = 0, id = 'diary-ko') => f.one(boss, save, [id, revision, shape(over)]);
  const [option] = storedShape(builtInListing('diary-ko')).options;
  for (const bad of ['https://example.test/l/x', 'http://example-shop.gumroad.com/l/sample', null]) await fails(put({ url: bad }), 'CN_OFFER_URL');
  for (const bad of [{ url: `${url}?variant=x` }, { language: 'fr' }, { state: 'free' }, { price_minor: -1 }, { price_minor: 1.5 }, { price_minor: '399' }, { title: '<b>' }, { extra: 1 }, { options: [option, option] }, { options: [{ ...option, name: '' }] }, { options: {} }, { all_colours: 'yes' }])
    await fails(put(bad), 'CN_LISTING_INVALID');
  await fails(put({}, 0, '../x'), 'CN_LISTING_INVALID');
  await fails(put({}, 4), 'CN_LISTING_STALE');
  assert.deepEqual(await f.one(boss, `select public.studio_external_listings()`), []);
  await f.db.close();
});

test('LISTING-04: an offer the operator holds back is named, so the shared page cannot bring it back', async () => {
  const f = await fixture(), boss = await f.operator(), held = async () => (await f.one<Answer>(null, `select public.external_listings()`)).held;
  const offer = (over: object, revision: number) => f.one(boss, `select public.studio_external_offer_save('test-workbook', 'gumroad', 'all', $1, $2)`, [revision, JSON.stringify({ url, price_mode: 'at_seller', state: 'on_sale', visible: true, ...over })]);
  await offer({}, 0);
  assert.deepEqual(await held(), [{ slug: 'test-workbook', locale: 'all' }], 'not checked yet');
  await offer({ state: 'preparing' }, 1); assert.equal((await held()).length, 1);
  await offer({ state: 'stopped' }, 2); assert.equal((await held()).length, 0, 'stopped is shown by the offer itself');
  await offer({ visible: false }, 3); assert.equal((await held()).length, 1);
  await f.db.query(`update public.products set status = 'draft' where slug = 'test-workbook'`);
  assert.deepEqual(await held(), [], 'an unpublished product is not named to visitors');
  await f.db.close();
});
