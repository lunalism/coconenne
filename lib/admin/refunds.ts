// Studio → 환불 (migration 16): row shapes returned by public.studio_refunds / studio_refund_detail, and the list
// filter's date range. Pure module with relative imports so node --test can load it.
import type { RefundDueState, RefundReason, RefundState } from '../commerce/refunds.ts';

/** closed: the account was closed; name and email then come from the separately kept record (migrations 19, 20). */
export type RefundCustomer = { id: string; name: string | null; email: string | null; closed?: boolean };

/** private.refund_deadline (migration 20). Dates are Korean calendar days. */
export type RefundDeadline = {
  basis: 'withdrawal' | 'nonconformity' | 'closure' | 'message'; starts_on: string; due_on: string;
  /** Owed only if the reported defect is accepted. */ conditional: boolean;
  /** false: the year's holidays are not confirmed, so the date may be earlier than the law asks (never later). */ certain: boolean;
  status: 'open' | 'today' | 'overdue' | 'met' | 'late' | 'none'; days_left: number | null;
};
export type RefundOrigin = 'customer' | 'closure' | 'operator';
export const deadlineBasisLabel: Record<RefundDeadline['basis'], string> = {
  withdrawal: '환불을 요청한 날', nonconformity: '환불을 요청한 날 (문제가 인정되면 적용)', closure: '회원 탈퇴한 날', message: '탈퇴 후 요청을 받은 날',
};
export function deadlineText(d: RefundDeadline): string {
  if (d.status === 'overdue') return `기한 ${-(d.days_left ?? 0)}영업일 초과`;
  if (d.status === 'today') return '오늘 마감';
  if (d.status === 'open') return `${d.days_left}영업일 남음`;
  return d.status === 'met' ? '기한 안에 송금' : d.status === 'late' ? '기한을 넘겨 송금' : '';
}
export const deadlineTone = (d: RefundDeadline) => (d.status === 'overdue' || d.status === 'late' ? 'danger' : d.status === 'today' || d.days_left === 1 ? 'warn' : d.status === 'met' ? 'ok' : 'info') as 'ok' | 'warn' | 'danger' | 'info';
/** A change of mind requested before the first verified receipt has to be paid: neither the screen nor the database lets it be refused. */
export const mustRefund = (r: { reason: RefundReason; receipts_at_request: number }) => r.reason === 'change' && r.receipts_at_request === 0;

/** One row of public.studio_refunds. `receipts` counts verified full-file receipts; `attempts` counts every try. */
export type RefundListRow = {
  id: string; order_id: string; order_number: string; title: string; colour: string | null; order_status: string;
  customer: RefundCustomer; amount_krw: number; paid_amount_krw: number | null; reason: RefundReason; customer_note: string | null;
  state: RefundState; requested_at: string; review_started_at: string | null; approved_at: string | null; rejected_at: string | null;
  rejection_reason: string | null; completed_at: string | null; migrated: boolean;
  receipts_at_request: number; receipts: number; first_receipt_at: string | null; attempts: number; earlier_requests: number;
  origin?: RefundOrigin; hold_reason?: string | null; deadline?: RefundDeadline; needs_check?: boolean;
};
export type RefundCounts = Record<RefundState | 'all', number> & Partial<Record<RefundDueState, number>>;
export type RefundList = { ok: true; total: number; counts: RefundCounts; rows: RefundListRow[] } | { ok: false; code: string };

export type RefundSettlement = { amount_krw: number; transferred_at: string; evidence_ref: string; recorded_at: string };
export type RefundDetailRequest = {
  id: string; reason: RefundReason; customer_note: string | null; state: RefundState; amount_krw: number; receipts_at_request: number;
  requested_at: string; review_started_at: string | null; approved_at: string | null; rejected_at: string | null;
  rejection_reason: string | null; completed_at: string | null; migrated: boolean;
  settlement: RefundSettlement | null; notes: { body: string; written_at: string }[];
  origin?: RefundOrigin; hold_reason?: string | null; hold_at?: string | null; deadline?: RefundDeadline;
};
/** public.studio_refund_detail(order). */
export type RefundDetail = {
  order: { id: string; order_number: string; title: string; status: string; price_krw: number; created_at: string; paid_at: string | null; refunded_at: string | null; colour: string | null };
  customer: RefundCustomer; closed_at?: string | null;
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
