// Closing an account (migration 19, DEC-102). Pure module with relative imports for node --test.
// The database decides everything about the closure itself; this module decides whether this deployment may start one.

import { isTestDeployment } from '../site/environment.ts';
import { switchedOn } from '../site/switches.ts';

type Env = Record<string, string | undefined>;

/**
 * Two switches must both be on: this one (the deployment) and private.feature_switches.account_closure (the database).
 * A test deployment never closes an account, whatever its settings say: it may be connected to the production database.
 */
export const closureEnabledFrom = (env: Env): boolean =>
  env.COCONENNE_ACCOUNT_CLOSURE?.trim() === 'enabled' && !isTestDeployment(env) && switchedOn('closure', env) && !!env.SUPABASE_SECRET_KEY?.trim();

export type ClosureOrder = {
  id: string; order_number: string; title: string; status: 'awaiting_payment' | 'paid' | 'refund_requested' | 'refunded'; price_krw: number;
  transfer_reported: boolean; received: boolean; transfer_until: string | null;
};
/** public.account_closure_overview(). */
export type ClosureOverview = { enabled: boolean; operator: boolean; signin_recent: boolean; fingerprint: string; orders: ClosureOrder[] };

/** The three things a customer confirms, in the order shown. The database requires all of them. */
export const closureAcks = [
  { key: 'access', label: '내 서재와 구매한 상품의 추가 다운로드를 더 이상 이용할 수 없음을 확인했습니다.' },
  { key: 'restore', label: '같은 Google 계정으로 다시 가입해도 이전 구매가 자동으로 돌아오지 않음을 확인했습니다.' },
  { key: 'records', label: '법에서 정한 거래 기록은 정해진 기간 동안 따로 보관됨을 확인했습니다.' },
] as const;

/** What the customer still has open, for the review step. */
export function closureFacts(orders: readonly ClosureOrder[], now = new Date()) {
  return {
    notReceived: orders.filter((order) => order.status === 'paid' && !order.received),
    received: orders.filter((order) => order.status === 'paid' && order.received),
    unpaid: orders.filter((order) => order.status === 'awaiting_payment' && !order.transfer_reported),
    reported: orders.filter((order) => order.status === 'awaiting_payment' && order.transfer_reported),
    refunding: orders.filter((order) => order.status === 'refund_requested'),
    transferring: orders.filter((order) => order.transfer_until && Date.parse(order.transfer_until) > now.getTime()),
  };
}

export type ClosureState = { status: 'idle' } | { status: 'error'; code: string };
