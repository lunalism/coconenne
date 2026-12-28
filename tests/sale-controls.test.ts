// Outside selling as a whole and per language (migration 31): the rules, without a database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { allClosed, allOpen, controlChanges, controlledListings, controlledView, controlNames, parseControls, saleControlsFrom, sellsIn } from '../lib/commerce/controls.ts';
import { allBuiltIn, freeOffer, listedOffers, listingOffer, sampleOffers, setOffers } from '../lib/commerce/listings.ts';
import { cardOffer, offerView } from '../lib/commerce/offers.ts';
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
