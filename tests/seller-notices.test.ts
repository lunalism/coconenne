// What the operator is told about the seller's details (DEC-188). Synthetic values only (TEST ONLY).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readinessGroups } from '../lib/admin/readiness.ts';
import { filingView, sellerNotices, type NoticeFacts } from '../lib/admin/seller-notices.ts';
import { aiStart } from '../lib/commerce/ai-support.ts';
import { emptySeller, languageSources, launchKeys, looksMade, sellerFor, sellerGaps, type Filing, type SellerValues } from '../lib/commerce/seller.ts';
import { aiCalls } from '../lib/policies/ai-calls.ts';
import type { PolicyText } from '../lib/policies/types.ts';

const filing = (status: Filing['status']): Filing => ({ status, submitted_on: null, updated_at: '2026-12-01T00:00:00Z' });
const text = (body: string, clauses: PolicyText['clauses'] = []): PolicyText => ({ title: 'T', description: 'D', summary: ['S'], clauses: [{ id: 'hosting', title: 'H', body: [body] }, ...clauses] });
// Passes every check of form, and is nobody's: the check digit is right, the rest is made up here.
const full: SellerValues = { ...emptySeller(), business_name: '가나상점', representative: '홍길동', business_number: '123-45-67891', address: '가나시 다라구 1', mail_order_number: '2000-가나-0001', registration_authority: '가나시 다라구',
  support_phone: '02-123-4567', support_email: 'help@shop.kr', privacy_officer: '홍길동', privacy_email: 'help@shop.kr' };

test('SELLER-NOTE-01: nothing saved is 미확인, never 신고 완료; the number and the state are told apart', () => {
  const both = { mail_order_number: 'n', registration_authority: 'a' }, none = { mail_order_number: null, registration_authority: null };
  assert.deepEqual([filingView(null, none).state, filingView(null, none).label, filingView(null, none).problem], ['unknown', '미확인', null]);
  assert.equal(filingView(null, both).label, '미확인'); assert.match(filingView(null, both).problem!, /저장한 기록이 없습니다/);
  assert.match(filingView(filing('reported'), none).problem!, /신고번호와 신고 기관이\(가\) 비어/);
  assert.match(filingView(filing('accepted'), { ...both, registration_authority: null }).problem!, /신고 기관이\(가\) 비어/);
  assert.equal(filingView(filing('reported'), both).problem, null);
  assert.equal(filingView(filing('processing'), none).problem, null);
  assert.equal(filingView(undefined, both).state, 'unread');
});

test('SELLER-NOTE-02: one list of required details; the authority and the privacy contact are in it; 판매 준비 gives the same verdict', () => {
  for (const key of ['registration_authority', 'mail_order_number', 'privacy_officer', 'privacy_email'] as const) assert.ok(launchKeys.includes(key), key);
  assert.deepEqual(sellerGaps(full), []);
  assert.deepEqual(sellerGaps({ ...full, privacy_email: null, privacy_phone: '02-123-4567' }), []);
  const facts = { closure_enabled: false, closures_unfinished: 0, payment_accounts: 0, purchase_notice: false, download_notice: false, retention_last: null, items: [] };
  const rows = (seller: SellerValues, live = true) => readinessGroups({ seller, facts, refunds: null, policies: [], closureDeployment: false, base: '/studio', live, filing: filingView(null, seller) })[0].rows;
  for (const key of [null, ...launchKeys]) { const seller = key ? { ...full, [key]: null } : full; assert.equal(rows(seller).slice(0, launchKeys.length).filter((row) => row.state === 'todo').length, sellerGaps(seller).length, String(key)); }
  assert.ok(rows(full).slice(0, launchKeys.length).every((row) => row.state === 'done'));
  assert.equal(rows(full).at(-1)!.state, 'check', 'no record of the report');
  assert.equal(rows({ ...full, business_name: '합성상점' })[0].state, 'check');
  assert.match(rows(full, false).at(-1)!.detail!, /시험용 화면/);
});

test('SELLER-NOTE-03: made values are recognised, ordinary ones are not', () => {
  for (const [key, value] of [['business_name', '합성상점'], ['business_number', '000-00-00001'], ['business_number', '123-45-67890'], ['support_email', 'a@example.test'], ['support_email', 'a@example.com'], ['support_phone', '02-000-0001'], ['mail_order_number', 'TEST-1']] as const) assert.ok(looksMade(key, value), value);
  for (const key of launchKeys) assert.equal(looksMade(key, full[key]), false, key);
});

test('SELLER-NOTE-04: what each language prints is what the visitor page chooses', () => {
  const options = [null, 'x'];
  for (const ko of options) for (const en of options) for (const ja of options) {
    const values = { ...emptySeller(), business_name: ko && 'KO', business_name_en: en && 'EN', business_name_ja: ja && 'JA' }, row = languageSources(values).find((item) => item.key === 'business_name')!;
    for (const code of ['en', 'ja'] as const) assert.equal(row[code]?.toUpperCase() ?? null, sellerFor(code, values).business_name, `${ko} ${en} ${ja} ${code}`);
  }
  assert.deepEqual(languageSources({ ...emptySeller(), closed_days: '주말' }).find((item) => item.key === 'closed_days'), { key: 'closed_days', en: 'ko', ja: 'ko' });
});

test('SELLER-NOTE-05: a public assistant without settled words, another hosting company, an old identity, and a policy that could not be read', () => {
  const ai = { ...aiStart, visible: true, phone: '070-1234-5678' }, settled = { id: 'ai-calls', title: 'AI', body: ['TEST ONLY'] }, good = text('Vercel Inc.', [settled]);
  const facts: NoticeFacts = { values: full, filing: filing('reported'), hosting: 'Vercel Inc.', ai, privacy: { ko: good, en: good, ja: good }, identity: [] }, keys = (over: Partial<NoticeFacts>) => sellerNotices({ ...facts, ...over }).map(({ key }) => key);
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ privacy: { ko: good, en: good, ja: text('Vercel Inc.') } }), ['ai-policy']);
  assert.deepEqual(keys({ privacy: { ko: text('Vercel', [aiCalls.ko]), en: good, ja: good } }), ['ai-policy'], 'the unsettled words do not count');
  assert.deepEqual(keys({ ai: { ...ai, visible: false }, privacy: { ko: text('Netlify'), en: good, ja: good } }), ['hosting']);
  assert.deepEqual(keys({ ai: null, privacy: { ko: null, en: null, ja: null } }), []);
  assert.deepEqual(keys({ privacy: { en: good, ja: good } }), ['unread']);
  assert.deepEqual(keys({ identity: [{ title: 'P', changed: ['address'] }, { title: 'Q', changed: [] }] }), ['identity']);
});
