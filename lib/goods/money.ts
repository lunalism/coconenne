// What is left of a price after the store's fees, and the price that leaves what is wanted. Pure module. Amounts are in the smallest unit
// of the currency (cents, yen), rates in hundredths of a percent, so that nothing is lost to fractions. A blank is never taken for zero.
export type Fee = { /** Hundredths of a percent: 10% is 1000. */ rate: number; /** Smallest unit. */ fixed: number };
export type Left = { ok: true; left: number } | { ok: false; why: 'missing' | 'rate' | 'loss' };
const whole = (value: number | null): value is number => value !== null && Number.isInteger(value) && value >= 0;

/** Rounded down: an estimate must not promise more than arrives. A free product costs nothing and brings nothing. */
export function leftOf(price: number | null, fee: { rate: number | null; fixed: number | null }): Left {
  if (!whole(price) || !whole(fee.rate) || !whole(fee.fixed)) return { ok: false, why: 'missing' };
  if (fee.rate >= 10_000) return { ok: false, why: 'rate' };
  if (price === 0) return { ok: true, left: 0 };
  const left = Math.floor((price * (10_000 - fee.rate) - fee.fixed * 10_000) / 10_000);
  return left < 0 ? { ok: false, why: 'loss' } : { ok: true, left };
}
/** The smallest price that leaves `goal`, in steps of `step`; checked again with the rounding of leftOf. */
export function priceFor(goal: number | null, fee: { rate: number | null; fixed: number | null }, step = 1): { ok: true; price: number } | { ok: false; why: 'missing' | 'rate' } {
  if (!whole(goal) || !whole(fee.rate) || !whole(fee.fixed)) return { ok: false, why: 'missing' };
  if (fee.rate >= 10_000) return { ok: false, why: 'rate' };
  let price = Math.ceil(Math.ceil(((goal + fee.fixed) * 10_000) / (10_000 - fee.rate)) / step) * step;
  for (let turn = 0; turn < 3; turn += 1) { const found = leftOf(price, fee); if (found.ok && found.left >= goal) break; price += step; }
  return { ok: true, price };
}
/** Won for an amount, at a rate written by the operator (won for one dollar or one yen, in hundredths). */
export const inWon = (amount: number, perUnit: number | null, minor: 1 | 100): number | null => (whole(perUnit) && perUnit > 0 ? Math.floor((amount * perUnit) / minor / 100) : null);
/** “4.80” as 480 for two decimals, “600” for none; null for anything else, a blank included. */
export function units(text: string, decimals: 0 | 2): number | null {
  const clean = text.trim().replace(/,/g, '');
  if (!(decimals ? /^\d{1,7}(\.\d{1,2})?$/ : /^\d{1,9}$/).test(clean)) return null;
  const [front, back = ''] = clean.split('.');
  return Number(front) * 10 ** decimals + (decimals ? Number(back.padEnd(2, '0')) : 0);
}
