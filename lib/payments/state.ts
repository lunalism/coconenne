// What the customer's order page shows for a card order (public.card_order_state). Pure module.
import type { OrderStatus } from '../commerce/types.ts';

export type CardAdjustment = { action: 'refund' | 'chargeback' | 'chargeback_reverse'; status: 'pending_approval' | 'approved' | 'rejected' | 'reversed'; total: number; at: string };
export type CardState = {
  environment: 'sandbox' | 'live'; order_status: OrderStatus; refundable_until: string | null;
  transaction: { status: 'draft' | 'ready' | 'billed' | 'past_due' | 'paid' | 'completed' | 'canceled'; problem: 'mismatch' | 'order_closed' | null; method: string | null; failed_at: string | null;
    charged_total: number | null; currency: string | null; completed_at: string | null } | null;
  adjustments: CardAdjustment[];
};
/** unpaid: nothing charged. processing: the provider has the money, the file follows. attention: paid, but a person must look. */
export type CardPhase = 'unpaid' | 'failed' | 'processing' | 'attention' | 'delivered' | 'cancelled' | 'refunded';
export function cardPhase(state: CardState): CardPhase {
  const { order_status: order, transaction: t } = state;
  if (order === 'refunded') return 'refunded';
  if (order === 'paid' || order === 'refund_requested') return 'delivered';
  if (t?.problem) return 'attention';
  if (t?.status === 'paid' || t?.status === 'completed') return 'processing';
  if (order === 'cancelled') return 'cancelled';
  return t?.failed_at ? 'failed' : 'unpaid';
}
export const refundedTotal = (state: CardState) => state.adjustments.filter((item) => item.action === 'refund' && item.status === 'approved').reduce((sum, item) => sum + item.total, 0);
export const refundPending = (state: CardState) => state.adjustments.some((item) => item.action === 'refund' && item.status === 'pending_approval');
export const changeAllowed = (state: CardState | null, received: boolean, now = new Date()) => !received || (!!state?.refundable_until && Date.parse(state.refundable_until) > now.getTime());
