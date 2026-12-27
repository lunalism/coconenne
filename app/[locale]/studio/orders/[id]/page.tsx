import { notFound } from 'next/navigation';
import { cancelUnpaid, confirmPayment, markLateRefunded, recordLateDeposit, refundAddNote, refundApprove, refundBeginReview, refundComplete, refundHold, refundOpenClosed, refundReject, retryTransferNotice } from '@/app/[locale]/studio/actions';
import { RefundPanel } from '@/components/studio-refunds';
import type { RefundDetail } from '@/lib/admin/refunds';
import { orderReviews } from '@/lib/admin/expiry';
import { StudioShell } from '@/components/studio-shell';
import { OrderDetailView, href, type OrderListRow } from '@/components/studio-views';
import type { NoticeRow } from '@/lib/admin/notifications';
import { studioOrderPath, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { operatorNotificationStatus } from '@/lib/notify/operator';
import { telegramStatusLabel } from '@/lib/notify/telegram';

export const metadata = { title: '주문 상세' };

type Row = Omit<OrderListRow, 'purchase_notice' | 'payment' | 'notice'> & {
  consent_records: { kind: string; document_id: string }[] | null;
  order_payments: OrderListRow['payment'] | NonNullable<OrderListRow['payment']>[];
};

/**
 * The exact-order view: the Telegram button's destination (DEC-058). requireAdmin() runs first with this
 * path, so a signed-out operator returns here after Google login (cn_auth_next) and after the second
 * factor (safeStudioPath accepts /studio/orders/<uuid>). Reads run as the operator under row-level
 * security; customers and unverified sessions get 403, the MFA step or the login page, never the order.
 */
export default async function StudioOrder({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; notice?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id) || id !== id.toLowerCase()) notFound();
  const path = studioOrderPath(id);
  const { supabase, access } = await requireAdmin(path);
  const query = await searchParams;
  const [{ data: row, error }, { data: noticeRow, error: noticeError }, reviews, refundResult] = await Promise.all([
    supabase.from('orders')
      // '*': refunded_at exists only after migration 16; the page reads it when present.
      .select('*, consent_records(kind, document_id), order_payments(bank_name, depositor_name)')
      .eq('id', id).maybeSingle<Row>(),
    supabase.from('notification_outbox').select('state, attempts, last_error, last_attempt_at, accepted_at, lease_until')
      .eq('order_id', id).eq('kind', 'transfer_reported').maybeSingle<NoticeRow>(),
    orderReviews(supabase, id),
    // Refund history, receipts and consents (migration 16; re-checks is_admin). Missing before the migration.
    supabase.rpc('studio_refund_detail', { p_order: id }),
  ]);
  if (error) throw new Error(`Studio order query failed: ${error.code ?? 'unknown'}`);
  if (!row) notFound();
  const { consent_records: records, order_payments: payment, ...rest } = row;
  const order: OrderListRow = { ...rest, purchase_notice: records?.find((record) => record.kind === 'purchase')?.document_id ?? null,
    payment: (Array.isArray(payment) ? payment[0] : payment) ?? null };
  const status = operatorNotificationStatus();
  const refundError = refundResult.error;
  const refund: RefundDetail | { error: string } | null = refundError
    ? (['PGRST202', '42883'].includes(refundError.code ?? '') ? null : { error: /CN_[A-Z_]+/.exec(refundError.message)?.[0] ?? refundError.code ?? 'unknown' })
    : (refundResult.data as RefundDetail);
  const saved = query.saved?.startsWith('paid_refund_') ? undefined : query.saved;
  return <StudioShell title={`주문 ${order.order_number}`} path={path} access={access} problem={errorMessage(query.error)}
    description="실제 입금 확인은 통장 내역과 대조한 뒤 이 화면에서만 진행합니다. 텔레그램은 알림만 보냅니다.">
    <OrderDetailView order={order} notice={noticeError ? null : noticeRow ?? null}
      notifyStatus={noticeError ? `알림 상태를 읽지 못했습니다 (${noticeError.code ?? 'unknown'}).` : telegramStatusLabel[status]}
      confirm={confirmPayment.bind(null, id)} retry={retryTransferNotice.bind(null, id)}
      saved={saved} outcome={query.notice} reviews={reviews}
      refund={<RefundPanel detail={refund} saved={query.saved}
        actions={{ review: (r) => refundBeginReview.bind(null, id, r), approve: (r) => refundApprove.bind(null, id, r), reject: (r) => refundReject.bind(null, id, r),
          complete: (r) => refundComplete.bind(null, id, r), note: (r) => refundAddNote.bind(null, id, r),
          hold: (r) => refundHold.bind(null, id, r), open: refundOpenClosed.bind(null, id) }} />}
      cancelUnpaid={cancelUnpaid.bind(null, id)} lateDeposit={recordLateDeposit.bind(null, id)} lateRefunded={markLateRefunded.bind(null, id)} listHref={href(studioPath('orders'), { status: 'awaiting_payment', open: '1' })} />
  </StudioShell>;
}
