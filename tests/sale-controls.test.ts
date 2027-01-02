// Outside selling as a whole and per language (migration 31): the rules, without a database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { allClosed, allOpen, controlChanges, controlledListings, controlledView, controlNames, controlScope, controlsInForce, isStopped, parseControls, saleControlsFrom, sellsIn, stopped } from '../lib/commerce/controls.ts';
import { allBuiltIn, freeOffer, listedOffers, listingOffer, sampleOffers, setOffers } from '../lib/commerce/listings.ts';
import { cardOffer, offerView } from '../lib/commerce/offers.ts';
import { goodsVersions } from '../lib/mcp/goods.ts';
import { itemView, goodsFrom, type GoodsRows } from '../lib/goods/goods.ts';
import { switchesFrom } from '../lib/site/switches.ts';

const locales = ['ko', 'en', 'ja'] as const;
const book = (locale: (typeof locales)[number]) => offerView(listedOffers(allBuiltIn(), 'korean-handwriting-ja-01', locale));

test('CONTROL-01: nothing saved means everything is on; anything unreadable is refused, never read as on', () => {
  assert.deepEqual(saleControlsFrom(null), allOpen);
  assert.ok(controlNames.every((name) => allOpen[name]));
  assert.deepEqual(saleControlsFrom({ ...allOpen, ja: false })?.ja, false);
  for (const bad of ['x', [], {}, { ...allOpen, ko: 'true' }, { ...allOpen, notice_ko: '<b>' }, { ...allOpen, notice_en: 'x'.repeat(201) }, { ...allOpen, notice_ja: '' }]) assert.equal(saleControlsFrom(bad), null);
  for (const locale of locales) assert.equal(sellsIn(allClosed, locale), false);
  assert.ok(!allClosed.free && !allClosed.outside_free);
});

test('CONTROL-02: each language has its own switch, and the one for all wins without forgetting them', () => {
  for (const off of locales) {
    const controls = { ...allOpen, [off]: false };
    for (const locale of locales) {
      assert.equal(controlledView(book(locale), controls, locale).state, locale === off ? 'stopped' : 'on_sale');
      assert.equal(setOffers(controlledListings(allBuiltIn(), controls, locale), 'korean-handwriting-ja-01').length, locale === off ? 0 : 2, 'sets go with their product');
      assert.equal(sampleOffers(controlledListings(allBuiltIn(), controls, locale), locale).length, 2, 'free samples have a switch of their own');
    }
  }
  const all = { ...allOpen, all: false };
  for (const locale of locales) { assert.equal(controlledView(book(locale), all, locale).state, 'stopped'); assert.ok(all[locale]); }
});

test('CONTROL-03: free outside products follow their own switch only', () => {
  for (const locale of locales) {
    const none = controlledListings(allBuiltIn(), { ...allOpen, outside_free: false }, locale);
    assert.equal(sampleOffers(none, locale).length, 0);
    assert.equal(freeOffer(none, 'korean-free-ja'), null);
    assert.equal(freeOffer(none, 'conjugation-ko'), null);
    assert.equal(setOffers(none, 'bimoji-monthly-01').length, 2);
  }
});

test('CONTROL-04: the notice is the page’s own language; what is not on sale is not called paused', () => {
  const controls = { ...allOpen, all: false, notice_ja: '本日は販売をお休みします。' };
  assert.deepEqual(controlledView(book('ja'), controls, 'ja'), { state: 'stopped', notice: '本日は販売をお休みします。' });
  assert.deepEqual(controlledView(book('ko'), controls, 'ko'), { state: 'stopped' });
  for (const state of ['preparing', 'ended', 'stopped'] as const) assert.equal(controlledView({ state }, controls, 'ja').state, state);
});

test('CONTROL-05: a product that ended says so, apart from a pause', () => {
  const at = (state: 'ended' | 'stopped') => listingOffer({ ...allBuiltIn().get('bimoji-ko')!, state }, '01')!;
  assert.equal(at('ended').url, null);
  assert.equal(offerView([at('ended')]).state, 'ended');
  assert.equal(offerView([at('ended'), at('stopped')]).state, 'stopped');
  assert.deepEqual([cardOffer([offerView([at('ended')])], 'ko'), cardOffer([offerView([at('stopped')])], 'ko')], ['판매 종료', '일시 판매 중단']);
  assert.deepEqual([cardOffer([{ state: 'ended' }], 'ja'), cardOffer([{ state: 'stopped' }], 'en')], ['販売終了', 'Sales paused']);
});

test('CONTROL-06: the form says what will change, and a switch that is not sent is off', () => {
  const form = new Map<string, unknown>([['all', 'on'], ['ko', 'on'], ['en', 'on'], ['free', 'on'], ['notice_ko', '  잠시   쉽니다 '], ['own_orders', 'on'], ['new_members', 'on']]);
  const next = parseControls(form)!;
  assert.deepEqual(next, { ...allOpen, ja: false, outside_free: false, notice_ko: '잠시 쉽니다' }, 'names it does not know are dropped');
  assert.deepEqual(controlChanges(allOpen, next), ['일본어 화면의 구매 버튼: 끄기', '외부 무료 상품 연결 (Gumroad): 끄기', '판매 중단 안내 (한국어): “잠시 쉽니다”']);
  assert.deepEqual(controlChanges(next, next), []);
  assert.equal(parseControls(new Map([['notice_en', '<script>']])), null);
});

test('CONTROL-07: no sale setting reaches the site’s own shop', () => {
  const sql = readFileSync(join(import.meta.dirname, '../supabase/migrations/20270110000000_sale_controls.sql'), 'utf8').replace(/^--.*$/gm, '');
  assert.doesNotMatch(sql, /feature_switches|public\.orders|payment|refund|auth\./);
  const outside = switchesFrom({});
  assert.ok(!outside.own_orders && !outside.bank_transfer && !outside.card_checkout && !outside.new_members && !outside.member_login);
  const actions = readFileSync(join(import.meta.dirname, '../app/[locale]/studio/offer-actions.ts'), 'utf8');
  assert.match(actions, /if \(on && salesMode\(\) === 'external'\) redirect/);
});

/** One product of two PDFs registered in Studio, as the public rows give it. Free is what the product says and what the edition costs. */
const registered = (free: boolean, prices: { ko?: number; en?: number }, state = 'on_sale', shared: Record<string, unknown> = {}) => goodsFrom({ category: [], collection: [],
  item: [{ key: 'test-item', shown: true, content: { shared: { category: 'other', free, cover_media: '', ...shared }, ko: { title: '시험 상품', summary: 'TEST ONLY' }, en: { title: 'Test item', summary: 'TEST ONLY' }, ja: { title: 'テスト', summary: 'TEST ONLY' } } }],
  pdf: Object.entries(prices).map(([language, price]) => ({ key: `test-item--${language}`, shown: true, content: { shared: { pages: 4, page_media: [], page_numbers: [], sale_state: state, sale_url: `https://example-shop.gumroad.com/l/test-${language}`, sale_ok: true, price_minor: price, currency: 'USD' }, ko: {}, en: {}, ja: {} } })) } as unknown as GoodsRows, 'ko').items[0];
const shownPrices = (item: ReturnType<typeof registered>, controls: typeof allOpen, locale: (typeof locales)[number]) => { const view = controlledView(itemView(item), controls, locale); return view.state === 'on_sale' ? view.offers.map((offer) => offer.priceMinor) : view.state; };

test('CONTROL-08: a free product registered in Studio follows the switch of the free links, a paid one those of the sale, in every combination', () => {
  const free = registered(true, { en: 0 }), paidOne = registered(false, { en: 399 });
  for (let bits = 0; bits < 64; bits += 1) {
    const controls = { ...allOpen, ...Object.fromEntries(controlNames.map((name, at) => [name, !!(bits >> at & 1)])) };
    for (const locale of locales) {
      assert.deepEqual(shownPrices(free, controls, locale), controls.outside_free ? [0] : 'stopped', `free ${bits} ${locale}`);
      assert.deepEqual(shownPrices(paidOne, controls, locale), sellsIn(controls, locale) ? [399] : 'stopped', `paid ${bits} ${locale}`);
      // The same as the free products of the records.
      assert.equal(shownPrices(free, controls, locale) !== 'stopped', freeOffer(controlledListings(allBuiltIn(), controls, locale), 'korean-free-ja') !== null);
    }
  }
});

test('CONTROL-09: free is the product and the price together, edition by edition; a mismatch counts as sold', () => {
  const noSale = { ...allOpen, all: false, notice_ko: '쉬는 중입니다.' }, noFree = { ...allOpen, outside_free: false };
  const mixed = registered(true, { ko: 0, en: 500 });
  assert.deepEqual([shownPrices(mixed, allOpen, 'ko'), shownPrices(mixed, noSale, 'ko'), shownPrices(mixed, noFree, 'ko')], [[0, 500], [0], [500]]);
  for (const [item, name] of [[registered(false, { en: 0 }), 'a price of nothing alone'], [registered(true, { en: 399 }), 'the word alone']] as const) {
    assert.equal(shownPrices(item, noSale, 'ko'), 'stopped', name); assert.notEqual(shownPrices(item, noFree, 'ko'), 'stopped', name);
  }
  // The notice speaks of the sale: it is not shown for something free, and it is for a page with both.
  assert.deepEqual(controlledView(itemView(registered(true, { en: 0 })), { ...noSale, outside_free: false }, 'ko'), { state: 'stopped' });
  assert.deepEqual(controlledView(itemView(mixed), { ...noSale, outside_free: false }, 'ko'), { state: 'stopped', notice: '쉬는 중입니다.' });
});

test('CONTROL-10: what ended, is paused or not ready stays so whatever is switched, free or not; nothing is opened by putting settings back', () => {
  for (const free of [true, false]) for (const [state, view] of [['ended', 'ended'], ['stopped', 'stopped'], ['preparing', 'preparing']] as const)
    for (const controls of [allOpen, allClosed, stopped(allOpen, 'every'), { ...allOpen, outside_free: false }]) assert.equal(controlledView(itemView(registered(free, { en: free ? 0 : 399 }, state)), controls, 'en').state, view);
});

test('CONTROL-11: the assistant says of registered goods what their page shows, and why', () => {
  const told = (free: boolean, controls: typeof allOpen, locale: (typeof locales)[number]) => { const item = registered(free, { en: free ? 0 : 399 }); return goodsVersions({ categories: [], series: [], items: [item], diaries: new Map() }, { controls, locale, linksOn: true, url: (path) => path })[0]; };
  for (let bits = 0; bits < 64; bits += 1) for (const locale of locales) for (const free of [true, false]) {
    const controls = { ...allOpen, ...Object.fromEntries(controlNames.map((name, at) => [name, !!(bits >> at & 1)])) }, answer = told(free, controls, locale);
    assert.equal(answer.sale === 'on_sale', shownPrices(registered(free, { en: free ? 0 : 399 }), controls, locale) !== 'stopped');
    assert.deepEqual([answer.kind === 'free', answer.reason, !!answer.url], [free, answer.sale === 'on_sale' ? null : free ? 'free_links_off' : controls.all ? 'language_sales_off' : 'site_sales_off', answer.sale === 'on_sale']);
  }
});

test('CONTROL-12: two ways to shut at once only set the form; the languages are kept, and the words tell the two apart', () => {
  const before = { ...allOpen, ja: false, notice_ko: '쉽니다.' }, paidStop = stopped(before, 'paid'), everyStop = stopped(before, 'every');
  assert.deepEqual(paidStop, { ...before, all: false }); assert.deepEqual(everyStop, { ...before, all: false, free: false, outside_free: false });
  assert.deepEqual([isStopped(before, 'paid'), isStopped(paidStop, 'paid'), isStopped(paidStop, 'every'), isStopped(everyStop, 'every')], [false, true, false, true]);
  assert.deepEqual(controlChanges(before, paidStop), ['전체 외부 판매 (유료): 끄기']);
  assert.deepEqual(controlChanges(before, everyStop), ['전체 외부 판매 (유료): 끄기', '무료 교재 받기 (이 사이트): 끄기', '외부 무료 상품 연결 (Gumroad): 끄기']);
  assert.deepEqual(controlScope(paidStop).map((one) => one.open), [false, false, false, true, true]); assert.ok(controlScope(everyStop).every((one) => !one.open)); assert.deepEqual(controlScope(before).map((one) => one.open), [true, true, false, true, true]);
});

test('CONTROL-13: on the real site only an answer of the database opens a sale; elsewhere a database before migration 31 still sells', () => {
  const read = (more: object) => ({ data: null, missing: false, failed: false, ...more }), off = { ...allOpen, all: false };
  for (const service of [true, false]) {
    assert.deepEqual(controlsInForce(read({}), service), { controls: allOpen, known: true }, 'nothing saved yet');
    assert.deepEqual(controlsInForce(read({ data: off }), service), { controls: off, known: true });
    for (const broken of [{ failed: true }, { data: 'x' }, { data: {} }, { data: { ...off, all: 'false' } }]) assert.deepEqual(controlsInForce(read(broken), service), { controls: allClosed, known: false });
  }
  assert.deepEqual(controlsInForce(read({ missing: true }), true), { controls: allClosed, known: false }); assert.deepEqual(controlsInForce(read({ missing: true }), false), { controls: allOpen, known: true });
});
