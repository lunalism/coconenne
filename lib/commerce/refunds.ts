// Refund wording and input rules (migration 16). Pure module with relative imports, so node --test can load it.
// The database decides every transition (public.request_refund and the studio_refund_* functions); this module only
// labels what it stored and checks form input before a call, with the same limits as the SQL.

export type RefundState = 'requested' | 'reviewing' | 'approved' | 'rejected' | 'completed';
export type RefundReason = 'change' | 'remedy';
export const refundStates: readonly RefundState[] = ['requested', 'reviewing', 'approved', 'completed', 'rejected'];
export const activeRefundStates: readonly RefundState[] = ['requested', 'reviewing', 'approved'];

/** What a customer reads from public.refund_requests (customer columns only; no operator ids). */
export type CustomerRefund = {
  id: string; reason: RefundReason; customer_note: string | null; state: RefundState; amount_krw: number;
  requested_at: string; review_started_at: string | null; approved_at: string | null; rejected_at: string | null;
  rejection_reason: string | null; completed_at: string | null;
};
export const customerRefundColumns = 'id, reason, customer_note, state, amount_krw, requested_at, review_started_at, approved_at, rejected_at, rejection_reason, completed_at';

/** Customer and Studio status names. Only states the database stores. */
export const refundStateLabel: Record<RefundState, string> = {
  requested: '환불 요청 접수',
  reviewing: '환불 검토 중',
  approved: '환불 승인 · 송금 대기',
  completed: '환불 완료',
  rejected: '환불 요청 거절',
};
export const refundStateTone: Record<RefundState, 'ok' | 'warn' | 'danger' | 'muted' | 'info'> = {
  requested: 'danger', reviewing: 'warn', approved: 'info', completed: 'ok', rejected: 'muted',
};

/** One line under the status for the customer: what happens now. Approval is never described as money sent. */
export const refundStateText: Record<RefundState, string> = {
  requested: '요청을 받았습니다. 운영자가 주문과 파일 수신 기록을 확인한 뒤 결과를 알려 드립니다. 처리하는 동안 이 주문의 새 다운로드는 중지됩니다.',
  reviewing: '운영자가 요청을 검토하고 있습니다. 처리하는 동안 이 주문의 새 다운로드는 중지됩니다.',
  approved: '환불이 승인되었습니다. 아직 송금 전이며, 운영자가 계좌로 송금한 뒤 ‘환불 완료’로 바뀝니다. 송금에 필요한 계좌 확인은 운영자가 따로 안내합니다.',
  completed: '환불 금액을 송금했습니다. 이 주문의 파일은 더 이상 받을 수 없으며, 주문과 수신 기록은 그대로 남습니다.',
  rejected: '요청이 받아들여지지 않았습니다. 이 주문의 파일은 다시 받을 수 있습니다.',
};

export const refundReasonLabel: Record<RefundReason, string> = {
  change: '단순 변심',
  remedy: '안내와 다르거나 정상 제공되지 않음',
};

/** The request a customer screen should describe: the active one if any, otherwise the most recent. */
export function currentRefund<T extends { state: RefundState; requested_at: string }>(rows: readonly T[] | null | undefined): T | null {
  if (!rows?.length) return null;
  const sorted = [...rows].sort((a, b) => a.requested_at.localeCompare(b.requested_at));
  return sorted.find((row) => activeRefundStates.includes(row.state)) ?? sorted.at(-1) ?? null;
}

// Same character rule as private.refund_text_valid: line breaks allowed; other control and invisible formatting characters refused.
const forbidden = /[\u0001-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/u;
export const CUSTOMER_NOTE_MAX = 500;
export const REJECTION_REASON_MAX = 500;
export const OPERATOR_NOTE_MAX = 1000;

/** Normalises CRLF, trims; '' → null. 'invalid' when it would be refused by SQL (length in characters, forbidden characters). */
export function refundText(value: unknown, max: number): string | null | 'invalid' {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return 'invalid';
  const text = value.replace(/\r\n?/g, '\n').trim();
  if (!text) return null;
  if ([...text].length > max || forbidden.test(text)) return 'invalid';
  return text;
}

/** A whole-won amount typed by the operator (digits, optional commas, optional 원/₩). null when it is not one. */
export function refundAmount(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/[\s,₩원]/g, '');
  if (!/^\d{1,9}$/.test(text)) return null;
  const amount = Number(text);
  return amount <= 100_000_000 ? amount : null;
}

/**
 * The transfer time the operator entered in Korea time (`<input type="datetime-local">`, “YYYY-MM-DDTHH:mm”) as a UTC
 * ISO instant. Korea has no daylight saving, so +09:00 is exact. null for anything else (including impossible dates).
 */
export function transferInstant(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const instant = Date.UTC(y, mo - 1, d, h - 9, mi);
  const check = new Date(instant + 9 * 3600_000);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || check.getUTCHours() !== h || check.getUTCMinutes() !== mi) return null;
  return new Date(instant).toISOString();
}

/** The current Korea time as a datetime-local value (the transfer-time field's default and maximum). */
export function kstLocalNow(now = new Date()) {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 16);
}

/** Studio → 환불 list filter from the URL: state (default: open requests), search and page. Unknown values are dropped. */
/** By legal deadline (migration 20). */
export type RefundDueState = 'overdue' | 'due_today' | 'due_next' | 'needs_check';
export const refundDueStates: readonly RefundDueState[] = ['overdue', 'due_today', 'due_next', 'needs_check'];
export type RefundListState = 'open' | 'all' | RefundState | RefundDueState;
export type RefundFilter = { state: RefundListState; search: string; page: number };
export function parseRefundFilter(query: Record<string, unknown>): RefundFilter {
  const raw = typeof query.state === 'string' ? query.state : '';
  const state: RefundListState = raw === 'all' || (refundStates as readonly string[]).includes(raw) || (refundDueStates as readonly string[]).includes(raw) ? raw as RefundListState : 'open';
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const page = typeof query.page === 'string' && /^[1-9]\d{0,4}$/.test(query.page) ? Number(query.page) : 1;
  return { state, search: q, page };
}
export const refundListLabel: Record<RefundListState, string> = { open: '처리 중', all: '전체', overdue: '기한 초과', due_today: '오늘 마감', due_next: '1영업일 남음', needs_check: '추가 확인 필요', ...refundStateLabel };
