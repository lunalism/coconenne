// Outside offers, closed orders and closed membership in the database (migration 24). Synthetic data; no network.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { admin, BUY, fails, fixture, google, other, reader } from './support/database.ts';

const url = 'https://example-shop.gumroad.com/l/sample';
const save = `select public.studio_external_offer_save($1, 'gumroad', $2, $3, $4)`;
const values = (over = {}) => JSON.stringify({ url, price_mode: 'exact', price_minor: 990, currency: 'USD', state: 'on_sale', visible: true, ...over });
type Row = { id: string; slug: string; revision: number; link_state: string; url: string };
const list = async (f: Awaited<ReturnType<typeof fixture>>, boss: Awaited<ReturnType<typeof f.operator>>) => (await f.one<{ offers: Row[] }>(boss, `select public.studio_external_offers()`)).offers;

test('OFFER-01: visitors and customers cannot read or change offers; the table itself is closed to every API role', async () => {
  const f = await fixture(), who = google(reader);
  for (const sql of [`select public.studio_external_offers()`, `select public.studio_site()`, `select public.studio_site_switch('own_orders', false)`, `select public.studio_site_save('X Corp')`]) {
    await fails(f.as(null, sql), 'permission denied');
    await assert.rejects(f.as(who, sql));
    await assert.rejects(f.as(google(admin), sql), 'an operator without the second factor');
  }
  await assert.rejects(f.one(who, save, ['test-workbook', 'all', 0, values()]));
  for (const table of ['external_offers', 'sales_platforms', 'site_settings']) for (const caller of [null, who]) await fails(f.as(caller, `select * from private.${table}`), 'permission denied');
  await fails(f.service(`select * from private.external_offers`), 'permission denied');
  await fails(f.as(who, `select public.before_user_created('{}'::jsonb)`), 'permission denied');
  await f.db.close();
});

test('OFFER-02: a saved offer reaches visitors only after its address was checked, and leaves when it breaks, is hidden or its product is not public', async () => {
  const f = await fixture(), boss = await f.operator(), seen = () => f.one<Record<string, unknown>[]>(null, `select public.external_sale()`);
  const saved = await f.one<{ id: string; revision: number; link_state: string }>(boss, save, ['test-workbook', 'all', 0, values()]);
  assert.deepEqual([saved.revision, saved.link_state], [1, 'unchecked']);
  assert.deepEqual(await seen(), []);
  const check = (ok: boolean, address = url) => f.one(boss, `select public.studio_external_offer_checked($1, $2, $3, 'http_200')`, [saved.id, address, ok]);
  await fails(check(true, `${url}2`), 'CN_OFFER_STALE');
  await check(true);
  assert.deepEqual(await seen(), [{ slug: 'test-workbook', platform: 'gumroad', locale: 'all', state: 'on_sale', url, price_mode: 'exact', price_minor: 990, currency: 'USD', button_label: null }]);
  await check(false); assert.deepEqual(await seen(), []);
  await check(true);
  // The same address keeps its check; another one has to be looked at first.
  assert.equal((await f.one<{ link_state: string }>(boss, save, ['test-workbook', 'all', 1, values({ button_label: 'Buy' })])).link_state, 'ok');
  assert.equal((await f.one<{ link_state: string }>(boss, save, ['test-workbook', 'all', 2, values({ url: `${url}?variant=Sage` })])).link_state, 'unchecked');
  await check(true, `${url}?variant=Sage`);
  await f.db.query(`update public.products set status = 'draft' where slug = 'test-workbook'`);
  assert.deepEqual(await seen(), []);
  await f.db.query(`update public.products set status = 'published' where slug = 'test-workbook'`);
  await f.one(boss, save, ['test-workbook', 'all', 3, values({ url: `${url}?variant=Sage`, visible: false })]);
  assert.deepEqual(await seen(), []);
  await f.one(boss, save, ['test-workbook', 'all', 4, values({ url: `${url}?variant=Sage`, state: 'stopped' })]);
  assert.deepEqual((await seen()).map((row) => [row.state, row.url]), [['stopped', null]]);
  await f.db.close();
});

test('OFFER-03: wrong addresses, prices and stale forms are refused and change nothing', async () => {
  const f = await fixture(), boss = await f.operator(), put = (over: object, revision = 0, locale = 'all') => f.one(boss, save, ['test-workbook', locale, revision, values(over)]);
  for (const bad of ['http://example-shop.gumroad.com/l/sample', 'https://example.test/l/sample', 'https://gumroad.com.example.test/l/sample', 'https://evilgumroad.com/l/sample', 'javascript:alert(1)', `${url}?email=a`, `${url}#x`, 'https://user@gumroad.com/l/sample', '', null]) await fails(put({ url: bad }), 'CN_OFFER_URL');
  for (const bad of [{ price_mode: 'exact', price_minor: null, currency: null }, { price_minor: -1 }, { currency: 'XXX' }, { state: 'free' }, { price_mode: 'other' }, { button_label: '<b>x</b>' }, { price_minor: 'abc' }]) await fails(put(bad), 'CN_OFFER_INVALID');
  await fails(put({}, 0, 'fr'), 'CN_OFFER_INVALID');
  assert.deepEqual(await list(f, boss), []);
  await put({});
  await fails(put({}), 'CN_OFFER_STALE');
  const [row] = await list(f, boss);
  await fails(f.one(boss, `select public.studio_external_offer_remove($1, 9)`, [row.id]), 'CN_OFFER_STALE');
  assert.equal(await f.one(boss, `select public.studio_external_offer_remove($1, 1)`, [row.id]), true);
  const kinds = (await f.db.query<{ kind: string }>(`select kind from public.audit_events where kind like 'external_offer%' order by id`)).rows.map((item) => item.kind);
  assert.deepEqual(kinds, ['external_offer_saved', 'external_offer_removed']);
  await f.db.close();
});

test('OFFER-04: with own orders closed no order can be made by any way; the earlier order and its file still work', async () => {
  const f = await fixture(), who = google(reader), boss = await f.operator(), id = await f.order(who);
  await f.one(boss, `select public.confirm_payment($1, 'evidence', 1234)`, [id]);
  const before = (await f.db.query(`select * from public.orders where id = $1`, [id])).rows;
  assert.equal(await f.one(boss, `select public.studio_site_switch('own_orders', false)`), false);
  await fails(f.order(google(other)), 'CN_ORDERS_CLOSED');
  await f.db.query(`update private.feature_switches set enabled = true where name = 'card_live'`);
  await f.db.query(`insert into private.card_products (environment, category_id, provider_product_id) select 'live', category_id, 'pro_00000000000000000000000001' from public.products where slug = 'test-workbook'`);
  await fails(f.one(google(other), `select public.place_card_order('test-workbook', $1, 1234, 'live', 'ko')`, [BUY]), 'CN_ORDERS_CLOSED');
  assert.deepEqual((await f.db.query(`select * from public.orders where id = $1`, [id])).rows, before);
  assert.equal((await f.as(who, `select id from public.orders where status = 'paid'`)).length, 1);
  assert.ok(await f.issue(who, id));
  await f.one(boss, `select public.studio_site_switch('own_orders', true)`);
  assert.ok(await f.order(google(other)));
  await f.db.close();
});

test('OFFER-05: with new members closed, earlier members, buyers and operators are admitted, a new account is not, and the sign-up hook refuses', async () => {
  const f = await fixture(), boss = await f.operator(), fresh = randomUUID(), buyer = randomUUID();
  const admitted = (user: string) => f.one<boolean>(google(user), `select public.member_admitted()`);
  await f.db.query(`update auth.users set created_at = now() - interval '30 days'`);
  assert.equal(await admitted(reader), true);
  await f.one(boss, `select public.studio_site_switch('new_members', false)`);
  await f.db.query(`insert into auth.users (id, email, created_at) values ($1, 'fresh@example.test', now() + interval '1 minute'), ($2, 'buyer@example.test', now() + interval '1 minute')`, [fresh, buyer]);
  assert.deepEqual([await admitted(reader), await admitted(admin), await admitted(fresh), await admitted(buyer)], [true, true, false, false]);
  await f.order(google(buyer));
  assert.equal(await admitted(buyer), true);
  await fails(f.as(null, `select public.member_admitted()`), 'permission denied');
  const hook = async () => (await f.db.query<{ r: Record<string, unknown> }>(`select public.before_user_created('{}'::jsonb) r`)).rows[0].r;
  assert.deepEqual(await hook(), { error: { http_code: 403, message: 'CN_MEMBERS_CLOSED' } });
  await f.one(boss, `select public.studio_site_switch('new_members', true)`);
  assert.deepEqual(await hook(), {});
  assert.equal(await admitted(fresh), true);
  await f.db.close();
});

test('OFFER-06: site settings: hosting name public, counts for operators only and without personal data', async () => {
  const f = await fixture(), boss = await f.operator();
  await f.order(google(reader));
  assert.deepEqual(await f.one(null, `select public.site_public()`), { hosting_provider: null });
  await f.one(boss, `select public.studio_site_save(' Example Hosting ')`);
  assert.deepEqual(await f.one(null, `select public.site_public()`), { hosting_provider: 'Example Hosting' });
  await fails(f.one(boss, `select public.studio_site_save('<x>')`), 'CN_SITE_INVALID');
  await fails(f.one(boss, `select public.studio_site_switch('card_live', true)`), 'CN_SWITCH_INVALID');
  const facts = await f.one<{ earlier: Record<string, number>; recent: { kind: string }[] }>(boss, `select public.studio_site()`);
  assert.deepEqual([facts.earlier.orders, facts.earlier.unpaid, facts.earlier.buyers, facts.earlier.operators], [1, 1, 0, 1]);
  assert.ok(!/@|Synthetic Reader|CN-\d/.test(JSON.stringify(facts)));
  await f.db.close();
});
