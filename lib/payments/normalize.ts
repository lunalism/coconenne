// The few facts the site keeps about a provider transaction or adjustment (migration 23). Everything else in the
// provider's message (customer, address, card digits) is dropped here, before anything is stored. Pure module.
type Money = { amount?: string | null; currencyCode?: string | null };
/** The parts of the official SDK's Transaction and TransactionNotification this module reads. */
export type ProviderTransaction = {
  id: string; status: string; currencyCode: string; updatedAt: string | null; createdAt: string; billedAt: string | null; customData: unknown;
  items: readonly { quantity: number; price: { productId?: string | null; unitPrice?: Money | null } | null }[];
  details: { totals: { grandTotal: string; tax: string } | null; payoutTotals: { fee: string; earnings: string; currencyCode: string } | null } | null;
  payments: readonly { status: string; errorCode: string | null; createdAt: string; capturedAt: string | null; methodDetails: { type: string } | null }[];
};
export type ProviderAdjustment = { id: string; transactionId?: string | null; action: string; status: string; currencyCode: string; totals: { total: string } | null; createdAt: string; updatedAt: string | null };

export type TransactionFacts = { id: string; status: string; order_id: string | null; currency: string; total: number | null; tax: number | null; fee: number | null; earnings: number | null; payout_currency: string | null;
  method: string | null; paid_at: string | null; error: string | null; updated_at: string; items: { product_id: string | null; amount: number | null; currency: string | null; quantity: number }[] };
export type AdjustmentFacts = { id: string; transaction_id: string; action: string; status: string; total: number; currency: string; updated_at: string };

const whole = (value: unknown) => (typeof value === 'string' && /^-?\d{1,15}$/.test(value) ? Number(value) : null);
const word = (value: unknown, max: number) => (typeof value === 'string' && value.length <= max && /^[a-z0-9_]+$/.test(value) ? value : null);

export function transactionFacts(t: ProviderTransaction): TransactionFacts {
  const attempts = [...t.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const captured = attempts.find((item) => item.status === 'captured'), latest = attempts[0];
  const order = t.customData && typeof t.customData === 'object' ? (t.customData as Record<string, unknown>).order_id : null;
  const payout = t.details?.payoutTotals ?? null;
  return { id: t.id, status: t.status, order_id: typeof order === 'string' ? order : null, currency: t.currencyCode, total: whole(t.details?.totals?.grandTotal), tax: whole(t.details?.totals?.tax),
    fee: whole(payout?.fee), earnings: whole(payout?.earnings), payout_currency: payout?.currencyCode ?? null, method: word((captured ?? latest)?.methodDetails?.type, 40),
    paid_at: captured?.capturedAt ?? t.billedAt, error: !captured && latest?.status === 'error' ? word(latest.errorCode, 60) ?? 'unknown' : null, updated_at: t.updatedAt ?? t.createdAt,
    items: t.items.map((item) => ({ product_id: item.price?.productId ?? null, amount: whole(item.price?.unitPrice?.amount), currency: item.price?.unitPrice?.currencyCode ?? null, quantity: item.quantity })) };
}

/** null when it has no usable amount or transaction. */
export function adjustmentFacts(a: ProviderAdjustment, transaction = a.transactionId ?? null): AdjustmentFacts | null {
  const total = whole(a.totals?.total);
  return !transaction || total === null ? null : { id: a.id, transaction_id: transaction, action: a.action, status: a.status, total: Math.abs(total), currency: a.currencyCode, updated_at: a.updatedAt ?? a.createdAt };
}

/** During a change of secret the provider signs with both; the SDK reads one signature, so each is offered alone. */
export function signatureHeaders(header: string): string[] {
  const parts = header.split(';').map((part) => part.trim()), ts = parts.find((part) => part.startsWith('ts='));
  return ts ? parts.filter((part) => /^h1=[0-9a-f]{64}$/.test(part)).slice(0, 5).map((part) => `${ts};${part}`) : [];
}
