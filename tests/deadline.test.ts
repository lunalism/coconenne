// Payment-deadline display helpers (migration 11, DEC-061). The database decides; these only describe its stored
// state, in Asia/Seoul. Synthetic instants only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cancelReasonText, deadlineKst, deadlineRule, PAYMENT_WINDOW_HOURS, paymentPhase, reportedRule, timeLeft } from '../lib/commerce/deadline.ts';

const due = '2026-12-13T06:04:00.000Z'; // 2026-12-13 15:04 KST (Sunday)
const at = (iso: string) => new Date(iso);

test('DEADLINE-UNIT-01: phase just before, exactly at and after the stored deadline; notices hold; other states and missing columns have none', () => {
  const order = { status: 'awaiting_payment' as const, payment_due_at: due, transfer_reported_at: null };
  assert.equal(paymentPhase(order, at('2026-12-13T06:03:59.999Z'))?.kind, 'open');
  assert.equal(paymentPhase(order, at(due))?.kind, 'expiring');
  assert.equal(paymentPhase(order, at('2026-12-13T07:00:00.000Z'))?.kind, 'expiring');
  const reported = { ...order, transfer_reported_at: '2026-12-13T05:00:00.000Z' };
  assert.deepEqual(paymentPhase(reported, at('2026-12-13T06:00:00.000Z')), { kind: 'reported', due: at(due), overdue: false });
  assert.deepEqual(paymentPhase(reported, at(due)), { kind: 'reported', due: at(due), overdue: true });
  for (const status of ['paid', 'cancelled', 'refund_requested'] as const) assert.equal(paymentPhase({ ...order, status }, at(due)), null);
  assert.equal(paymentPhase({ ...order, payment_due_at: undefined }), null); // database before migration 11: no deadline claimed
  assert.equal(paymentPhase({ ...order, payment_due_at: 'not a date' }), null);
});

test('DEADLINE-UNIT-02: the deadline reads in Asia/Seoul whatever the server time zone; time left rounds down and never goes negative', () => {
  assert.equal(deadlineKst(due), '2026. 12. 13. (일) 오후 3:04 KST');
  assert.equal(deadlineKst('2026-12-13T15:30:00.000Z'), '2026. 12. 14. (월) 오전 12:30 KST'); // UTC date differs from the KST date
  assert.equal(timeLeft(at(due), at('2026-12-12T06:04:00.000Z')), '24시간 0분 남음');
  assert.equal(timeLeft(at(due), at('2026-12-13T05:03:30.000Z')), '1시간 0분 남음');
  assert.equal(timeLeft(at(due), at('2026-12-13T06:03:00.001Z')), '');
  assert.equal(timeLeft(at(due), at('2026-12-13T06:02:59.000Z')), '1분 남음');
  assert.equal(timeLeft(at(due), at('2026-12-13T07:00:00.000Z')), '');
});

test('DEADLINE-UNIT-03: customer wording states the 24-hour rule and never promises a confirmation time', () => {
  assert.equal(PAYMENT_WINDOW_HOURS, 24);
  assert.match(deadlineRule, /24시간 안에 입금/);
  assert.match(deadlineRule, /자동으로 취소/);
  assert.match(deadlineRule, /기한이 지난 뒤에는 ‘입금했습니다’를 누를 수 없습니다/);
  assert.match(reportedRule, /자동으로 취소되지 않고/);
  assert.match(reportedRule, /알림은 입금 확인이 아니며/);
  assert.match(cancelReasonText.payment_expired, /24시간/);
  for (const text of [deadlineRule, reportedRule, ...Object.values(cancelReasonText)]) assert.doesNotMatch(text, /이내에 확인|보장|즉시 확인/);
});
