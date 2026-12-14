// Studio → 환불 (migration 16): row shapes returned by public.studio_refunds / studio_refund_detail, and the list
// filter's date range. Pure module with relative imports so node --test can load it.
import type { RefundReason, RefundState } from '../commerce/refunds.ts';

export type RefundCustomer = { id: string; name: string | null; email: string | null };

/** One row of public.studio_refunds. `receipts` counts verified full-file receipts; `attempts` counts every try. */
export type RefundListRow = {
  id: string; order_id: string; order_number: string; title: string; colour: string | null; order_status: string;
  customer: RefundCustomer; amount_krw: number; paid_amount_krw: number | null; reason: RefundReason; customer_note: string | null;
  state: RefundState; requested_at: string; review_started_at: string | null; approved_at: string | null; rejected_at: string | null;
  rejection_reason: string | null; completed_at: string | null; migrated: boolean;
  receipts_at_request: number; receipts: number; first_receipt_at: string | null; attempts: number; earlier_requests: number;
};
export type RefundCounts = Record<RefundState | 'all', number>;
export type RefundList = { ok: true; total: number; counts: RefundCounts; rows: RefundListRow[] } | { ok: false; code: string };

export type RefundSettlement = { amount_krw: number; transferred_at: string; evidence_ref: string; recorded_at: string };
export type RefundDetailRequest = {
  id: string; reason: RefundReason; customer_note: string | null; state: RefundState; amount_krw: number; receipts_at_request: number;
  requested_at: string; review_started_at: string | null; approved_at: string | null; rejected_at: string | null;
  rejection_reason: string | null; completed_at: string | null; migrated: boolean;
  settlement: RefundSettlement | null; notes: { body: string; written_at: string }[];
};
/** public.studio_refund_detail(order). */
export type RefundDetail = {
  order: { id: string; order_number: string; title: string; status: string; price_krw: number; created_at: string; paid_at: string | null; refunded_at: string | null; colour: string | null };
  customer: RefundCustomer;
  payment: { amount_krw: number; confirmed_at: string } | null;
  downloads: { attempts: number; receipts: number; first_receipt_at: string | null; last_receipt_at: string | null; failed: number; ambiguous: number; expired: number; active_until: string | null };
  consents: { kind: 'purchase' | 'download'; document_id: string; title: string | null; recorded_at: string }[];
  requests: RefundDetailRequest[];
};

/** Optional request-date filter (KST calendar days): both dates or neither, from ≤ to, at most 366 days apart. */
export type RefundDates = { from: string; to: string } | null;
const day = /^\d{4}-\d{2}-\d{2}$/;
export function parseRefundDates(from: unknown, to: unknown): { dates: RefundDates; invalid: boolean } {
  const f = typeof from === 'string' ? from : ''; const t = typeof to === 'string' ? to : '';
  if (!f && !t) return { dates: null, invalid: false };
  const ok = (value: string) => day.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!ok(f) || !ok(t)) return { dates: null, invalid: true };
  const span = (Date.parse(`${t}T00:00:00Z`) - Date.parse(`${f}T00:00:00Z`)) / 86_400_000;
  if (span < 0 || span > 366) return { dates: null, invalid: true };
  return { dates: { from: f, to: t }, invalid: false };
}
