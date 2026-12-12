// Operator-visible state of an order's “입금했습니다” Telegram notification (public.notification_outbox,
// kind 'transfer_reported', migration 8). Pure module, unit-tested with node --test.
import { notificationErrorLabel } from '../notify/telegram.ts';

export type NoticeRow = {
  state: 'queued' | 'attempted' | 'provider_accepted' | 'delivered' | 'failed';
  attempts: number; last_error: string | null; last_attempt_at: string | null; accepted_at: string | null; lease_until: string | null;
};
type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';
export type NoticeView = { label: string; tone: Tone; detail: string; retry: boolean; retryLabel: string; duplicateRisk: boolean };

/**
 * What the operator sees and may do. Retry is offered for a queued row (never sent, e.g. settings were
 * missing), a failed row, or an attempt whose lease passed without an outcome, and only while the order
 * awaits payment. `duplicateRisk`: Telegram may already have the message, so a retry can send it twice.
 */
export function noticeView(row: NoticeRow | null | undefined, orderAwaiting: boolean, now = Date.now()): NoticeView | null {
  if (!row) return null;
  const attempts = row.attempts > 0 ? `시도 ${row.attempts}회` : '아직 시도 안 함';
  const can = orderAwaiting;
  if (row.state === 'provider_accepted' || row.state === 'delivered') {
    return { label: '텔레그램 전송됨', tone: 'ok', detail: `${attempts} · 텔레그램이 메시지를 받았습니다 (읽음 확인은 아님).`, retry: false, retryLabel: '', duplicateRisk: false };
  }
  if (row.state === 'queued') {
    return { label: '알림 대기', tone: 'warn', detail: `${attempts} · 아직 보내지 않았습니다.`, retry: can, retryLabel: '지금 보내기', duplicateRisk: false };
  }
  if (row.state === 'attempted') {
    const leased = !!row.lease_until && Date.parse(row.lease_until) > now;
    return leased
      ? { label: '보내는 중', tone: 'info', detail: `${attempts} · 잠시 후 다시 확인해 주세요.`, retry: false, retryLabel: '', duplicateRisk: false }
      : { label: '결과 불명', tone: 'danger', detail: `${attempts} · 전송 결과를 기록하지 못했습니다. 텔레그램이 받았을 수도 있습니다.`, retry: can, retryLabel: '다시 보내기', duplicateRisk: true };
  }
  const reason = notificationErrorLabel(row.last_error);
  const final = row.last_error === 'order_not_awaiting';
  const uncertain = ['timeout', 'network', 'bad_response'].includes(row.last_error ?? '') || /^api_5\d\d$/.test(row.last_error ?? '');
  return { label: final ? '보내지 않음' : '알림 실패', tone: final ? 'muted' : 'danger', detail: `${attempts} · ${reason}`,
    retry: can && !final, retryLabel: '다시 보내기', duplicateRisk: uncertain };
}
