// Studio → 판매 준비: the languages as they are, and a list that tells a stop from work to do (lib/admin/open-status.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageRows, languageStates, type LanguageState } from '../lib/admin/languages.ts';
import type { LinkRow } from '../lib/admin/links.ts';
import { openCount, openRows, type OpenFacts } from '../lib/admin/open-status.ts';
import { featureRows, type ReadinessFacts } from '../lib/admin/readiness.ts';
import { allOpen, stopped } from '../lib/commerce/controls.ts';

const stored = (en: unknown, ja: unknown) => [{ locale: 'ko', published: true, revision: 1 }, { locale: 'en', published: en, revision: 1 }, { locale: 'ja', published: ja, revision: 1 }];
const features = (languages: { en: LanguageState; ja: LanguageState }) => new Map(featureRows({ mode: 'external', shop: false, seller: null, facts: { items: [] } as unknown as ReadinessFacts, policies: [], closureDeployment: false, features: { card: null, languages, destruction: false } }).map((row) => [row.name, row]));

test('OPEN-01: 일본어 사이트 and 영어 사이트 say what 언어 관리 says: public, not public, or not known; no fixed answer', () => {
  for (const en of [true, false]) for (const ja of [true, false]) {
    const states = languageStates(stored(en, ja)), rows = features(states), list = new Map(languageRows(stored(en, ja)).map((row) => [row.locale, row.published]));
    for (const [name, code] of [['영어 사이트', 'en'], ['일본어 사이트', 'ja']] as const) { const row = rows.get(name)!; assert.equal(states[code] === 'public', list.get(code)); assert.deepEqual([row.label, row.state, row.blockers], list.get(code) ? ['공개', 'running', []] : ['비공개', 'off', []]); }
  }
  for (const states of [languageStates(stored(true, true), true), languageStates(null), languageStates(stored(true, 'yes')), languageStates([{}])]) {
    assert.deepEqual(states, { ko: 'public', en: 'unknown', ja: 'unknown' }); assert.deepEqual([features(states).get('일본어 사이트')!.label, features(states).get('일본어 사이트')!.state], ['확인 불가', 'unknown']);
  }
  assert.deepEqual(languageStates([]), { ko: 'public', en: 'private', ja: 'private' }, 'no row yet: not public, as 언어 관리 shows it');
});

const product = (check: string, sale = 'on_sale') => ({ id: check, key: check, name: check, state: 'live', links: [{ sale, check }] }) as unknown as LinkRow;
const facts = (more: Partial<OpenFacts> = {}): OpenFacts => ({ service: true, place: '운영 사이트', linksOn: true, downloadsOn: true, controls: allOpen, languages: { ko: 'public', en: 'public', ja: 'public' }, selling: { ko: 3, en: 2, ja: 1 }, freeFiles: ['무료 교재'], freeOutside: 2,
  links: [product('ok'), product('ok')], unread: [], freeMismatch: [], seller: { missing: 0 }, policies: { shown: 12, all: 12 }, legal: { visible: true }, search: { lock: null, on: true, pages: 102 }, assistant: { number: true, lookups: true }, ...more });
const kinds = (more: Partial<OpenFacts> = {}) => Object.fromEntries(openRows(facts(more), '/studio').map((row) => [row.key, row.kind]));
const said = (key: string, more: Partial<OpenFacts> = {}) => openRows(facts(more), '/studio').find((row) => row.key === key)!.detail;

test('OPEN-02: everything in order is done, and a closed search, a missing policy or a quiet assistant is never called a stop', () => {
  assert.deepEqual([...new Set(Object.values(kinds()))], ['done']);
  const rows = openRows(facts({ search: { lock: null, on: false, pages: 102 }, policies: { shown: 11, all: 12 }, seller: { missing: 2 }, legal: { visible: false }, assistant: { number: false, lookups: false }, freeFiles: [] }), '/studio');
  assert.deepEqual(openCount(rows), { block: 0, before: 4, later: 2, done: rows.length - 6, none: 0, unknown: 0 });
  assert.match(said('search'), /후보 주소 102개. 검색엔진에 실제로 등록된 수가 아닙니다/);
});

test('OPEN-03: what shuts a button is a stop, each by itself; free things are told apart', () => {
  const paid = kinds({ controls: stopped(allOpen, 'paid') });
  assert.deepEqual([paid.sale, paid['sale-ko'], paid['sale-en'], paid['sale-ja'], paid['outside-free'], paid.free], ['block', 'block', 'block', 'block', 'done', 'done']);
  const every = kinds({ controls: stopped(allOpen, 'every') }); assert.deepEqual([every.sale, every['outside-free'], every.free], ['block', 'before', 'before']);
  const ja = kinds({ controls: { ...allOpen, ja: false } }); assert.deepEqual([ja.sale, ja['sale-ko'], ja['sale-ja']], ['done', 'done', 'block']);
  const shut = kinds({ languages: { ko: 'public', en: 'public', ja: 'private' } }); assert.deepEqual([shut['sale-ja'], shut.legal], ['none', 'none']);
  assert.equal(kinds({ selling: { ko: 3, en: 0, ja: 1 } })['sale-en'], 'block'); assert.equal(kinds({ linksOn: false }).sale, 'block');
});

test('OPEN-04: what could not be read is “확인 불가” and no number is made up for it', () => {
  const none = facts({ service: false, place: '비공개 시험 사이트', controls: null, selling: null, links: null, freeOutside: null, seller: null, policies: null, legal: null, search: null, assistant: null, languages: { ko: 'public', en: 'unknown', ja: 'unknown' } });
  const rows = openRows(none, '/studio'); assert.ok(rows.every((row) => row.kind === 'unknown'), rows.filter((row) => row.kind !== 'unknown').map((row) => row.key).join()); assert.doesNotMatch(rows.map((row) => row.detail).join(), /\d/);
  assert.match(rows[0].detail, /운영 사이트의 상태는 여기서 알 수 없습니다/); assert.equal(kinds({ unread: ['이전 상품'] }).products, 'unknown'); assert.equal(kinds({ unread: ['이전 상품'] }).links, 'unknown');
  assert.equal(kinds({ search: { lock: 'not_the_real_site', on: false, pages: 102 } }).search, 'none');
});

test('OPEN-05: links are counted by their worst check; a word and a price that disagree about free are named', () => {
  assert.equal(kinds({ links: [product('ok'), product('price'), product('unchecked')] }).links, 'before'); assert.match(said('links', { links: [product('price'), product('unchecked')] }), /가격 불일치 1개 · 미검증 1개/);
  assert.equal(kinds({ links: [product('ok'), product('link', 'check')] }).links, 'block'); assert.equal(kinds({ links: [product('ok'), product('link', 'check')] }).products, 'before');
  assert.equal(kinds({ links: [product('none', 'ended')] }).products, 'block'); assert.equal(kinds({ links: [product('ok'), product('none', 'ended')] }).links, 'done', 'nothing to check after the end'); assert.match(said('links', { links: [product('recheck')] }), /재검증 필요 1개/); assert.equal(kinds({ links: [product('ok'), { ...product('ok'), links: [] }] }).links, 'done', 'no link is no unchecked link'); assert.equal(kinds({ freeMismatch: ['시험 상품'] }).links, 'before'); assert.match(said('links', { freeMismatch: ['시험 상품'] }), /시험 상품/);
});
