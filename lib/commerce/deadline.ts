// Payment deadline (migration 11, DEC-061). The database decides: orders.payment_due_at is stored in UTC at
// ordering (created_at + 24 h) and private.expire_unpaid_orders() cancels unpaid orders without a customer
// notice at that instant (scheduler every minute, and inline whenever the order is touched). These helpers
// only describe the stored state for display, always in Asia/Seoul.
import type { OrderRow } from './types';

export const PAYMENT_WINDOW_HOURS = 24;

export type CancelReason = 'customer' | 'payment_expired' | 'no_deposit';

/** Customer-facing explanation of a cancelled order. */
export const cancelReasonText: Record<CancelReason, string> = {
  customer: '고객 요청으로 취소된 주문입니다.',
  payment_expired: `주문 후 ${PAYMENT_WINDOW_HOURS}시간 안에 입금이 확인되지 않아 자동으로 취소된 주문입니다.`,
  no_deposit: '운영자가 입금 내역을 확인했지만 입금이 확인되지 않아 취소된 주문입니다.',
};
/** Short operator labels. */
export const cancelReasonLabel: Record<CancelReason, string> = {
  customer: '고객 취소',
  payment_expired: '입금 기한 만료 (자동)',
  no_deposit: '입금 없음 확인 (운영자)',
};

/**
 * What an unpaid order is waiting for, at `now`:
 * - open: before the deadline, no customer notice;
 * - reported: the customer pressed “입금했습니다” before the deadline; it stays open for the operator
 *   (overdue: the deadline has passed, the operator still has to check the bank);
 * - expiring: past the deadline without a notice; the database cancels it within about a minute.
 * null: not awaiting payment, or the deadline is unknown (database before migration 11).
 */
export type PaymentPhase = { kind: 'open' | 'expiring'; due: Date } | { kind: 'reported'; due: Date; overdue: boolean };

export function paymentPhase(order: Pick<OrderRow, 'status' | 'payment_due_at' | 'transfer_reported_at'>, now = new Date()): PaymentPhase | null {
  if (order.status !== 'awaiting_payment' || !order.payment_due_at) return null;
  const due = new Date(order.payment_due_at);
  if (Number.isNaN(due.getTime())) return null;
  const past = due.getTime() <= now.getTime();
  if (order.transfer_reported_at) return { kind: 'reported', due, overdue: past };
  return { kind: past ? 'expiring' : 'open', due };
}

/** The deadline as the customer reads it: “2026. 12. 13. (일) 오후 3:04 KST”. */
export function deadlineKst(due: Date | string) {
  return `${new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul',
  }).format(new Date(due))} KST`;
}

/** Whole hours and minutes left, rounded down; '' when none are left. */
export function timeLeft(due: Date, now = new Date()) {
  const minutes = Math.floor((due.getTime() - now.getTime()) / 60000);
  if (minutes <= 0) return '';
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h ? `${h}시간 ${m}분 남음` : `${m}분 남음`;
}

/** The rule stated before ordering (checkout) and on the payment instructions. */
export const deadlineRule = `주문 후 ${PAYMENT_WINDOW_HOURS}시간 안에 입금해 주세요. 그때까지 입금이 확인되지 않고 ‘입금했습니다’ 알림도 없으면 주문이 자동으로 취소됩니다. 기한이 지난 뒤에는 ‘입금했습니다’를 누를 수 없습니다.`;
export const reportedRule = '기한 안에 ‘입금했습니다’를 누른 주문은 자동으로 취소되지 않고, 운영자가 실제 입금 내역을 확인할 때까지 기다립니다. 알림은 입금 확인이 아니며, 다운로드는 운영자가 입금을 확인한 뒤에 열립니다.';
