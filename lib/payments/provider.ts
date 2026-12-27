import 'server-only';
import { Environment, LogLevel, Paddle } from '@paddle/paddle-node-sdk';
import { createServiceClient } from '@/lib/supabase/service';
import { paymentsFrom, testApi, type PaymentsConfig } from './config';
import { adjustmentFacts, signatureHeaders, transactionFacts, type ProviderAdjustment, type ProviderTransaction } from './normalize';

// Every call to the payment provider. Server only; the API key never leaves this module, and errors are logged by code alone.
export const payments = () => paymentsFrom(process.env);
const client = (config: PaymentsConfig) => new Paddle(config.apiKey, { environment: (testApi(process.env) ?? Environment.sandbox) as Environment, logLevel: LogLevel.none });
const report = (what: string, error: unknown) => { console.error(`Payment provider: ${what} failed: ${(error as { code?: unknown } | null)?.code ?? 'unreachable'}`); return null; };
/** The provider must answer within this time; the customer is waiting. */
const within = <T,>(work: Promise<T>, ms = 10_000) => Promise.race([work, new Promise<never>((_, reject) => { setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms).unref?.(); })]);

export type OpenOrder = { order: string; number: string; title: string; amount: number; product: string };
/** A transaction for exactly one order: price, currency and quantity are set here, never by the browser. */
export async function createTransaction(config: PaymentsConfig, item: OpenOrder): Promise<string | null> {
  try {
    const created = await within(client(config).transactions.create({
      items: [{ quantity: 1, price: { productId: item.product, name: item.title.slice(0, 150), description: item.number, taxMode: 'internal',
        unitPrice: { amount: String(item.amount), currencyCode: 'KRW' }, quantity: { minimum: 1, maximum: 1 } } }],
      currencyCode: 'KRW', customData: { order_id: item.order },
    }));
    return created.id;
  } catch (error) { return report('create', error); }
}
export async function cancelTransaction(config: PaymentsConfig, id: string) {
  try { await within(client(config).transactions.update(id, { status: 'canceled' })); return true; } catch (error) { report('cancel', error); return false; }
}

/** Asks the provider what really happened and applies it, exactly as a webhook would. The result is the database's. */
export async function reconcile(config: PaymentsConfig, id: string): Promise<string | null> {
  const service = createServiceClient();
  if (!service) return null;
  try {
    const found = await within(client(config).transactions.get(id, { include: ['adjustments'] }));
    const adjustments = (found.adjustments ?? []).map((item) => adjustmentFacts(item as unknown as ProviderAdjustment, id)).filter((item) => item !== null);
    const { data, error } = await service.rpc('card_facts_apply', { p_environment: config.environment, p_transaction: transactionFacts(found as unknown as ProviderTransaction), p_adjustments: adjustments });
    if (error) { console.error(`Payment facts not applied: ${error.code ?? 'unknown'}`); return null; }
    return String(data);
  } catch (error) { return report('read', error); }
}

/** amount null: everything that is left. The provider reviews refunds; the money has moved only when it says so. */
export async function refundTransaction(config: PaymentsConfig, id: string, reason: string, amount: number | null, already: number): Promise<boolean> {
  const api = client(config), service = createServiceClient();
  if (!service) return false;
  try {
    let items = null;
    if (amount !== null || already > 0) {
      const found = await within(api.transactions.get(id)), line = found.details?.lineItems[0], total = Number(found.details?.totals?.grandTotal);
      if (!line || !Number.isSafeInteger(total)) return false;
      items = [{ itemId: line.id, type: 'partial' as const, amount: String(amount ?? total - already) }];
    }
    const made = await within(api.adjustments.create(items ? { action: 'refund', type: 'partial', transactionId: id, reason, items } : { action: 'refund', type: 'full', transactionId: id, reason }));
    const facts = adjustmentFacts(made as unknown as ProviderAdjustment, id);
    // If this write is lost, the webhook or the next check brings the same adjustment.
    if (facts) await service.rpc('card_facts_apply', { p_environment: config.environment, p_transaction: null, p_adjustments: [facts] });
    return true;
  } catch (error) { report('refund', error); return false; }
}

export type VerifiedEvent = { id: string; type: string; occurredAt: string; data: object };
/** 'ignored': genuine, but nothing the site needs. null: not signed by the provider, or too old. */
export async function readEvent(config: PaymentsConfig, body: string, header: string): Promise<VerifiedEvent | 'ignored' | null> {
  if (!config.webhookSecret) return null;
  const { webhooks } = client(config);
  for (const signature of signatureHeaders(header)) {
    const event = await webhooks.unmarshal(body, config.webhookSecret, signature).catch(() => null);
    if (!event) continue;
    const data = event.eventType.startsWith('transaction.') ? transactionFacts(event.data as unknown as ProviderTransaction)
      : event.eventType.startsWith('adjustment.') ? adjustmentFacts(event.data as unknown as ProviderAdjustment) : null;
    return data ? { id: event.eventId, type: event.eventType, occurredAt: event.occurredAt, data } : 'ignored';
  }
  return null;
}
