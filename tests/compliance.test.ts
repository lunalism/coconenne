// Account closure, refund deadlines, readiness (DEC-101 to DEC-104): the pure modules. SQL rules are in database.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { closureEnabledFrom, closureFacts, type ClosureOrder } from '../lib/account/closure.ts';
import { readinessGroups, readinessItems } from '../lib/admin/readiness.ts';
import { deadlineText, mustRefund } from '../lib/admin/refunds.ts';
import { emptySeller } from '../lib/commerce/seller.ts';
import { deadlineOf, demoHolidays } from '../lib/demo/business-days.ts';
import { demoReadinessFacts } from '../lib/demo/compliance-fixtures.ts';

test('CLOSE-UNIT-01: a Preview never closes accounts; every other deployment needs the exact switch and the secret key', () => {
  const on = { COCONENNE_SALES_MODE: 'commerce', COCONENNE_ACCOUNT_CLOSURE: 'enabled', SUPABASE_SECRET_KEY: 'x' };
  assert.equal(closureEnabledFrom({ ...on, COCONENNE_SALES_MODE: 'external' }), false); // the creative studio has no members
  assert.equal(closureEnabledFrom(on), true);
  assert.equal(closureEnabledFrom({ ...on, VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), true);
  for (const env of [{ ...on, VERCEL_ENV: 'preview' }, { ...on, SUPABASE_SECRET_KEY: '' }, { ...on, COCONENNE_ACCOUNT_CLOSURE: '1' }, { COCONENNE_SALES_MODE: 'commerce', SUPABASE_SECRET_KEY: 'x' }, {}]) assert.equal(closureEnabledFrom(env), false);
});

test('CLOSE-UNIT-02: the review step groups orders by what happens to them', () => {
  const now = new Date('2026-12-27T00:00:00Z');
  const make = (id: string, over: Partial<ClosureOrder>): ClosureOrder => ({ id, order_number: id, title: id, status: 'paid', price_krw: 1, transfer_reported: false, received: false, transfer_until: null, ...over });
  const facts = closureFacts([make('a', {}), make('b', { received: true }), make('c', { status: 'awaiting_payment' }), make('d', { status: 'awaiting_payment', transfer_reported: true }),
    make('e', { status: 'refund_requested' }), make('f', { received: true, transfer_until: '2026-12-27T00:01:00Z' }), make('g', { status: 'refunded' })], now);
  assert.deepEqual(Object.entries(facts).map(([key, orders]) => [key, orders.map((order) => order.id).join()]),
    [['notReceived', 'a'], ['received', 'b,f'], ['unpaid', 'c'], ['reported', 'd'], ['refunding', 'e'], ['transferring', 'f']]);
});

test('DEADLINE-UNIT-01: the review copy uses the migration\u2019s holidays and rule', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261230000000_refund_deadlines.sql', import.meta.url), 'utf8');
  const seeded = [...sql.matchAll(/\('(\d{4}-\d\d-\d\d)', '([^']+)', '(public|substitute|temporary)'\)/g)].map((m) => m.slice(1, 4));
  assert.deepEqual(demoHolidays().flatMap((year) => year.days.map((day) => [day.day, day.name, day.kind])), seeded);
  const due = (requested_at: string, now = requested_at) => deadlineOf({ reason: 'change', state: 'requested', requested_at, completed_at: null }, new Date(now), demoHolidays());
  assert.equal(due('2026-12-27T03:00:00Z').due_on, '2026-12-30'); // Sunday → Wed
  assert.equal(due('2026-12-30T14:59:00Z').due_on, '2027-01-05'); // Wed 23:59 KST; New Year's Day and the weekend skipped
  assert.equal(due('2026-12-30T15:00:00Z').due_on, '2027-01-06'); // Thu 00:00 KST
  assert.equal(due('2027-02-05T03:00:00Z').due_on, '2027-02-12'); // Lunar New Year with its substitute holiday
  assert.equal(due('2028-01-25T03:00:00Z').certain, false);
  assert.equal(due('2028-01-25T03:00:00Z').due_on, '2028-01-28'); // unconfirmed year: early, never late
  assert.equal(deadlineText(due('2026-12-21T03:00:00Z', '2026-12-28T03:00:00Z')), '기한 2영업일 초과'.replace('2', String(-due('2026-12-21T03:00:00Z', '2026-12-28T03:00:00Z').days_left!)));
  assert.equal(due('2026-12-21T03:00:00Z', '2026-12-24T03:00:00Z').status, 'today');
});

test('REFUND-UNIT: only a change of mind before a verified receipt must be refunded', () => {
  assert.equal(mustRefund({ reason: 'change', receipts_at_request: 0 }), true);
  assert.equal(mustRefund({ reason: 'change', receipts_at_request: 1 }), false);
  assert.equal(mustRefund({ reason: 'remedy', receipts_at_request: 0 }), false);
});

test('READY-UNIT: nothing outside the site is ever marked done by the site; missing details stay missing', () => {
  const groups = readinessGroups({ seller: emptySeller(), facts: demoReadinessFacts(false, new Date()), refunds: null, closureDeployment: false, base: '/studio',
    policies: [{ slug: 'terms', title: '이용약관', published: false, effective: null, open: 0 }] });
  const rows = groups.flatMap((group) => group.rows);
  assert.ok(rows.every((row) => row.state !== 'done' || row.label === '마무리하지 못한 탈퇴'));
  assert.equal(rows.find((row) => row.label === '고객 문의 전화')?.state, 'todo');
  assert.deepEqual(rows.filter((row) => row.source === 'recorded').map((row) => row.key).sort(), Object.keys(readinessItems).sort());
  assert.ok(rows.filter((row) => row.source === 'recorded').every((row) => row.state === 'check'));
});
