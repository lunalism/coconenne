import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';
import { sendTelegram, telegramSettings, transferMessage } from '@/lib/notify/telegram';

/**
 * Outcome of one delivery pass for an order's “입금했습니다” notification (migration 8).
 *  accepted     Telegram accepted the message (not proof that the operator read it).
 *  failed       this attempt failed; the outbox row says why ('failed', short code).
 *  skipped      nothing to send: no queued row (already sent, claimed by a concurrent request, or none).
 *  unconfigured sending is off (missing settings, not production, or no secret key); the row stays queued.
 */
export type DeliveryOutcome = 'accepted' | 'failed' | 'skipped' | 'unconfigured';

/**
 * Claims the order's queued notification with the secret key, sends it once and records the outcome for
 * that attempt number. Awaited by the caller (no background work). Never throws and never logs tokens,
 * chat ids, request URLs or provider responses; the customer's notice is already committed before this
 * runs, so nothing here can undo it.
 *
 * Duplicates: the claim is a single conditional UPDATE, so concurrent passes cannot both send. If the
 * function stops between Telegram's acceptance and the outcome write (or Telegram times out after
 * accepting), the row stays 'attempted'/'failed' and an operator retry may send a second message. This is
 * at-least-once on retry, never exactly-once.
 */
export async function deliverTransferNotice(orderId: string): Promise<DeliveryOutcome> {
  const settings = telegramSettings(process.env);
  if (!settings.ok) return 'unconfigured';
  const service = createServiceClient();
  if (!service) return 'unconfigured';
  try {
    const { data, error } = await service.rpc('operator_notification_claim', { p_order: orderId });
    if (error) {
      console.warn('operator notification: claim failed', error.code ?? 'unknown');
      return 'failed';
    }
    const claimed = (Array.isArray(data) ? data[0] : data) as { attempt: number; order_number: string; title: string; amount_krw: number } | undefined;
    if (!claimed) return 'skipped';
    let result: Awaited<ReturnType<typeof sendTelegram>>;
    try {
      const message = transferMessage({ orderId, orderNumber: claimed.order_number, title: claimed.title, amountKrw: claimed.amount_krw }, settings.origin);
      result = await sendTelegram(settings, message);
    } catch {
      result = { ok: false, error: 'unknown', uncertain: false };
    }
    const { error: finishError } = await service.rpc('operator_notification_finish', {
      p_order: orderId, p_attempt: claimed.attempt, p_outcome: result.ok ? 'accepted' : 'failed', p_error: result.ok ? null : result.error,
    });
    if (finishError) console.warn('operator notification: outcome not recorded', finishError.code ?? 'unknown');
    if (!result.ok) console.warn('operator notification: send failed', result.error);
    return result.ok ? 'accepted' : 'failed';
  } catch {
    console.warn('operator notification: unexpected failure');
    return 'failed';
  }
}

/** Configuration state for Studio (never the values). */
export function operatorNotificationStatus() {
  const settings = telegramSettings(process.env);
  if (!settings.ok) return settings.reason;
  return createServiceClient() ? 'ready' as const : 'missing' as const;
}
