// 일본 법정표시: what the operator is told of the text. Invented details only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SellerValues } from '../lib/commerce/seller.ts';
import { japanLegalText } from '../lib/policies/japan.ts';
import { japaneseGaps, legalDone, legalItems, legalLines, legalMismatches } from '../lib/policies/japan-check.ts';

const seller = { business_name: 'TEST Shop', representative: 'Synthetic Person', address: '1 Test Street', support_email: 'help@example.test', support_phone: '070-0000-0001' } as SellerValues;
const state = (lines: ReturnType<typeof legalLines>, key: string) => lines.find((line) => line.key === key)!.state;
const without = (id: string) => ({ ...japanLegalText, clauses: japanLegalText.clauses.filter((clause) => clause.id !== id) });
const said = (id: string, words: string) => ({ ...japanLegalText, clauses: japanLegalText.clauses.map((clause) => (clause.id === id ? { id, title: clause.title, body: [words] } : clause)) });

test('JAPAN-01 the prepared text has every row that is always asked for, and prints the saved details', () => {
  const lines = legalLines(japanLegalText, seller), sum = legalDone(lines);
  assert.deepEqual(sum.lacking, []); assert.equal(sum.done, sum.all); assert.deepEqual(legalMismatches(japanLegalText, seller), []);
  for (const { clause } of legalItems) if (clause) assert.ok(japanLegalText.clauses.some(({ id }) => id === clause), clause);
  assert.equal(state(lines, 'seller'), 'ask'); assert.equal(state(lines, 'checkout'), 'ask'); assert.equal(state(lines, 'limits'), 'none');
});
test('JAPAN-02 an empty detail, a row that was taken out and a value typed by hand are told apart', () => {
  const blank = legalLines(japanLegalText, { ...seller, support_phone: null } as unknown as SellerValues); assert.equal(state(blank, 'phone'), 'blank'); assert.deepEqual(legalDone(blank).lacking, ['전화번호']);
  assert.equal(state(legalLines(without('returns'), seller), 'returns'), 'missing'); assert.equal(state(legalLines(without('environment'), seller), 'environment'), 'none');
  assert.equal(state(legalLines(said('phone', '070-0000-0001'), seller), 'phone'), 'typed'); assert.equal(state(legalLines(null, seller), 'name'), 'missing');
});
test('JAPAN-03 a typed value that differs is told without being repeated; details that could not be read say nothing', () => {
  const wrong = legalMismatches(said('contact', 'old@example.test / 02-000-0000'), seller); assert.equal(wrong.length, 2); assert.doesNotMatch(wrong.join(), /old@|02-000/);
  assert.deepEqual(legalMismatches(said('phone', '+82 70-0000-0001'), seller), [], 'the same number in the international form');
  assert.deepEqual(legalMismatches(said('contact', 'old@example.test'), null), []); assert.deepEqual(japaneseGaps(null), []); assert.equal(japaneseGaps(seller).length, 3);
});
test('JAPAN-04 whether a change of mind is accepted is said outright (the law asks for a clear special term)', () => {
  const words = japanLegalText.clauses.find(({ id }) => id === 'returns')!; assert.match(JSON.stringify(words), /お客様のご都合による返品・キャンセル・返金は原則としてお受けしていません/);
});
