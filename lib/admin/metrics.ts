// Shapes and wording for Studio dashboard metrics (public.studio_metrics, DEC-047). Pure module.

export type DailyPayment = { day: string; count: number; amount_krw: number };
export type DailyDownload = { day: string; verified: number; unverified: number; pending: number };
export type ProductMetrics = {
  slug: string; title: string; status: 'draft' | 'published' | 'archived'; price_krw: number | null;
  has_asset: boolean; asset_version_id: string | null; asset_check: { ok: boolean; checked_at: string } | null;
  orders_created: number; confirmed_count: number; confirmed_krw: number; verified_downloads: number;
};
export type Notice = { id: string; activated_at: string } | null;
export type RecentOrder = { id: string; order_number: string; title: string; status: OrderStatus; price_krw: number; created_at: string; paid_at: string | null };
export type OrderStatus = 'awaiting_payment' | 'paid' | 'cancelled' | 'refund_requested' | 'refunded';
export type StudioMetrics = {
  version: number; timezone: string; generated_at: string;
  range: { from: string; to: string; start: string; end: string; product: string | null };
  queue: { awaiting_payment: number; awaiting_oldest: string | null; refund_requested: number; refund_oldest: string | null;
    /** Paid orders whose download attempts all ended unverified and none is in progress (current state). */
    download_unresolved: number; download_oldest: string | null };
  payments: { count: number; amount_krw: number; now_refund_requested: number; wait_median_seconds: number | null; wait_max_seconds: number | null; daily: DailyPayment[] };
  /** `refunded` is absent from studio_metrics (migration 5 predates it); the views read it as optional. */
  orders: { created: number; awaiting_payment: number; paid: number; cancelled: number; refund_requested: number; refunded?: number; paid_rate: number | null };
  downloads: {
    total: number; verified: number; verified_orders: number; failed: number; ambiguous: number;
    expired_unstarted: number; expired_transfer: number; pending: number; success_rate: number | null; daily: DailyDownload[];
  };
  notices: { purchase: Notice; download: Notice };
  products: ProductMetrics[];
  recent_orders: RecentOrder[];
};

/** Outcomes that ended without a verified receipt, with what the stored state can and cannot tell. */
export const unverifiedOutcomes = [
  { key: 'failed', label: '실패·중단', detail: '브라우저가 전송 실패나 중단을 보고했습니다.' },
  { key: 'ambiguous', label: '확인 불가', detail: '전송은 끝났지만 크기·해시가 맞지 않거나 확인 시간이 지났습니다.' },
  { key: 'expired_unstarted', label: '시작 전 만료', detail: '발급 후 2분 안에 전송이 시작되지 않았습니다.' },
  { key: 'expired_transfer', label: '전송 중 만료', detail: '전송을 시작했지만 결과 확인 없이 기한이 지났습니다.' },
] as const;

export const unverifiedTotal = (d: StudioMetrics['downloads']) => d.failed + d.ambiguous + d.expired_unstarted + d.expired_transfer;

/** A rate, or “해당 없음” when the denominator was zero (null from SQL): never 0% or Infinity. */
export const percent = (rate: number | null) =>
  rate === null ? '해당 없음' : `${(rate * 100).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%`;

export const count = (value: number) => `${value.toLocaleString('ko-KR')}건`;
/** A count with no unit (the caller writes its own unit or none). Never combine with count(), which already adds 건. */
export const plain = (value: number) => value.toLocaleString('ko-KR');
/** Occurrences: verified receipts, download attempts, PDF 저장 clicks (each kept separate by the caller). */
export const times = (value: number) => `${value.toLocaleString('ko-KR')}회`;

/** A duration in Korean: 2일 3시간, 5시간 12분, 8분, 1분 미만. */
export function duration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return '해당 없음';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return '1분 미만';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return hours ? `${days}일 ${hours}시간` : `${days}일`;
  if (hours) return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
  return `${rest}분`;
}

export const since = (instant: string | null, now = new Date()) =>
  instant ? duration((now.getTime() - Date.parse(instant)) / 1000) : '해당 없음';

/**
 * Publishing and sale readiness, in the same order as private.product_blockers: what the database
 * requires to publish and to take orders. `extra` (storefront fields and active payment accounts) is
 * given by the /studio products page; accounts null means it could not be read.
 */
export function readiness(product: ProductMetrics, notices: StudioMetrics['notices'],
  extra?: { description: boolean; cover: boolean; accounts: number | null }) {
  const checks = [
    { label: '가격', ok: product.price_krw !== null, missing: '가격 미정' },
    ...(extra ? [
      { label: '소개', ok: extra.description, missing: '소개 없음' },
      { label: '표지', ok: extra.cover, missing: '표지 없음' },
    ] : []),
    { label: '파일', ok: product.has_asset, missing: '파일 버전 없음' },
    { label: '파일 검증', ok: product.asset_check?.ok === true, missing: product.asset_check ? '파일 검증 실패' : '파일 미검증' },
    { label: '구매 안내', ok: notices.purchase !== null, missing: '구매 안내 없음' },
    { label: '다운로드 안내', ok: notices.download !== null, missing: '다운로드 안내 없음' },
    ...(extra ? [{ label: '입금 계좌', ok: (extra.accounts ?? 0) > 0, missing: extra.accounts === null ? '입금 계좌 확인 불가' : '사용 중인 입금 계좌 없음' }] : []),
  ];
  return { checks, ready: checks.every((check) => check.ok) };
}

/** public.studio_refund_metrics (migration 16): current refund queues and completed refunds in the range. */
export type RefundMetrics = {
  awaiting_review: number; awaiting_review_oldest: string | null; approved_waiting: number; approved_oldest: string | null;
  completed_count: number; completed_amount_krw: number; rejected_count: number;
  /** Migration 20: open requests by legal deadline, now. Absent before it. */
  due_today?: number; due_next?: number; overdue?: number; needs_check?: number; calendar_ready?: boolean;
};
