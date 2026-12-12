import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExpiryStatus, PaymentReviewRow } from '@/components/studio-views';

/**
 * Scheduled cancellation status for Studio (migration 11): public.studio_order_expiry_status() (full Studio
 * authorization in SQL) and the deposits for cancelled orders still owed back (payment_reviews: operators only
 * under RLS). Before migration 11 both fail and the page says so instead of guessing.
 */
export async function expiryStatus(supabase: SupabaseClient): Promise<ExpiryStatus> {
  const [status, reviews] = await Promise.all([
    supabase.rpc('studio_order_expiry_status'),
    supabase.from('payment_reviews').select('order_id, kind, amount_krw, orders(order_number)')
      .in('kind', ['late_deposit_refund_due', 'late_deposit_refunded']).order('recorded_at')
      .overrideTypes<{ order_id: string; kind: string; amount_krw: number | null; orders: { order_number: string } | null }[], { merge: false }>(),
  ]);
  if (status.error) return { ok: false, code: status.error.code ?? 'CN_UNKNOWN' };
  if (reviews.error) return { ok: false, code: reviews.error.code ?? 'CN_UNKNOWN' };
  const data = (status.data ?? {}) as { last_run_at?: string | null; overdue?: number; held?: number };
  const refunded = new Set(reviews.data.filter((row) => row.kind === 'late_deposit_refunded').map((row) => row.order_id));
  return {
    ok: true, last_run_at: data.last_run_at ?? null, overdue: Number(data.overdue ?? 0), held: Number(data.held ?? 0),
    refunds: reviews.data.filter((row) => row.kind === 'late_deposit_refund_due' && !refunded.has(row.order_id))
      .map((row) => ({ order_id: row.order_id, order_number: row.orders?.order_number ?? row.order_id.slice(0, 8), amount_krw: row.amount_krw ?? 0 })),
  };
}

/** One order's payment decisions, oldest first; null when they cannot be read. */
export async function orderReviews(supabase: SupabaseClient, id: string): Promise<PaymentReviewRow[] | null> {
  const { data, error } = await supabase.from('payment_reviews').select('kind, amount_krw, evidence_ref, recorded_at')
    .eq('order_id', id).order('id').overrideTypes<PaymentReviewRow[], { merge: false }>();
  return error ? null : data;
}
