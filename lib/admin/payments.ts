// Studio → 결제, 매출 and 설정 → 카드·간편결제 (migration 23). Pure module: shapes, wording and the rules for what may be sent.
import type { OrderStatus } from '../commerce/types.ts';

export type PaymentEnvironment = 'sandbox' | 'live';
export const environmentLabel: Record<PaymentEnvironment, string> = { live: '실제 결제', sandbox: '시험 결제' };
export const paymentFilters = { all: '전체', completed: '결제 완료', waiting: '결제 대기', failed: '결제 실패', undelivered: '지급 확인 필요', refunding: '환불 처리 중', refunded: '전액 환불', partial: '부분 환불', disputed: '이의 제기' } as const;
export type PaymentFilter = keyof typeof paymentFilters;

export type CardAdjustmentRow = { id: string; action: string; status: string; total: number; currency: string; provider_updated_at: string; created_at: string };
export type CardPaymentRow = {
  id: string; order_id: string; environment: PaymentEnvironment; status: string; amount_krw: number; charged_total: number | null; charged_tax: number | null; charged_currency: string | null;
  fee: number | null; earnings: number | null; payout_currency: string | null; method: string | null; last_error: string | null; problem: 'mismatch' | 'order_closed' | null;
  created_at: string; completed_at: string | null; checked_at: string | null; order_number: string; title: string; order_status: OrderStatus; price_krw: number; received: boolean;
  refunded: number; refund_pending: boolean; disputed: boolean; adjustments: CardAdjustmentRow[]; tags?: PaymentFilter[];
};
export type CardEventRow = { event_id: string; type: string; entity: string | null; received_at: string; deliveries: number; processed_at: string | null; attempts: number; outcome: string | null; error: string | null };
export type CardPayments = { enabled: boolean; counts: Partial<Record<PaymentFilter, number>>; rows: CardPaymentRow[]; events: { total: number; open: number; last_at: string | null; rows: CardEventRow[] } };
export type CardSettings = { sandbox: boolean; live: boolean; refund_days: number; products: { category: string; name: string; count: number; prices: number[]; sandbox: string | null; live: string | null }[] };
export type Sales = {
  gross: number; orders: number; average: number | null; refunds: number; refund_orders: number; disputes: number; today: number; month: number;
  methods: { method: 'bank_transfer' | 'card'; orders: number; gross: number }[]; days: { day: string; bank_transfer: number; card: number; refunds: number }[];
  products: { title: string; colour: string | null; orders: number; gross: number; refunded: number }[];
  provider: { tax: number; payout: { currency: string; fee: number; earnings: number; payments: number }[]; without_figures: number }; undelivered: number;
};

export type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';
/** One line for a payment: what matters most first. */
export function paymentState(row: CardPaymentRow): { label: string; tone: Tone } {
  if (row.problem) return { label: row.problem === 'mismatch' ? '금액·상품 불일치 · 지급 보류' : '닫힌 주문에 결제됨', tone: 'danger' };
  if (row.disputed) return { label: '이의 제기', tone: 'danger' };
  if (row.refund_pending) return { label: '환불 처리 중', tone: 'warn' };
  if (row.status === 'completed') {
    if (row.refunded > 0) return row.refunded >= (row.charged_total ?? 0) ? { label: '전액 환불', tone: 'muted' } : { label: '부분 환불', tone: 'info' };
    if (row.order_status === 'awaiting_payment') return { label: '결제됨 · 지급 안 됨', tone: 'danger' };
    return { label: '결제 완료', tone: 'ok' };
  }
  if (row.status === 'paid') return { label: '결제됨 · 확인 중', tone: 'info' };
  if (row.status === 'canceled') return { label: '취소', tone: 'muted' };
  return row.last_error ? { label: '결제 실패', tone: 'warn' } : { label: '결제 대기', tone: 'muted' };
}
const methods: Record<string, string> = { card: '카드', kakao_pay: '카카오페이', naver_pay: '네이버페이', samsung_pay: '삼성페이', payco: '페이코', south_korea_local_card: '국내 카드', korea_local: '국내 카드', apple_pay: 'Apple Pay', google_pay: 'Google Pay', paypal: 'PayPal' };
/** The provider's own code when this page does not know it. */
export const methodLabel = (method: string | null) => (method ? methods[method] ?? method : '—');
export const adjustmentLabel = (action: string, status: string) => `${({ refund: '환불', chargeback: '이의 제기', chargeback_reverse: '이의 제기 해제', chargeback_warning: '이의 제기 예고', chargeback_warning_reverse: '예고 해제', credit: '크레딧' } as Record<string, string>)[action] ?? action} · ${
  ({ pending_approval: '결제사 확인 중', approved: '완료', rejected: '거절됨', reversed: '취소됨' } as Record<string, string>)[status] ?? status}`;

/** A provider amount: a whole number in the currency's smallest unit, printed in that currency. */
export function moneyIn(value: number, currency: string): string {
  try {
    const format = new Intl.NumberFormat('ko-KR', { style: 'currency', currency, currencyDisplay: 'code' });
    return format.format(value / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 0));
  } catch { return `${value} ${currency}`; }
}
/** Refunds that can still be sent: whole won, less than what is left (a whole refund goes through a refund request). */
export const partialLimit = (row: CardPaymentRow) => (row.status === 'completed' && row.order_status === 'paid' && !row.refund_pending && !row.disputed ? (row.charged_total ?? 0) - row.refunded - 1 : 0);

/** One row per payment for a spreadsheet. No customer data; text that a spreadsheet would run as a formula is quoted. */
export function paymentsCsv(rows: readonly CardPaymentRow[]): string {
  const cell = (value: unknown) => { const text = value === null || value === undefined ? '' : String(value); const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d+$/.test(text) ? `'${text}` : text; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const head = ['주문번호', '상품', '환경', '상태', '결제 수단', '주문 금액(원)', '결제 금액', '통화', '세금', '환불 합계', '수수료', '정산액', '정산 통화', '결제 완료(UTC)'];
  return `\uFEFF${[head, ...rows.map((r) => [r.order_number, r.title, environmentLabel[r.environment], paymentState(r).label, methodLabel(r.method), r.amount_krw, r.charged_total, r.charged_currency, r.charged_tax, r.refunded, r.fee, r.earnings, r.payout_currency, r.completed_at])]
    .map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}
