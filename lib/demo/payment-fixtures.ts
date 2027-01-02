// SYNTHETIC card payments, sales and policies for the review copy of Studio (/demo/studio) and the browser tests' mock.
import type { CardAdjustmentRow, CardPaymentRow, CardPayments, CardSettings, PaymentEnvironment, PaymentFilter, Sales } from '../admin/payments.ts';
import type { PolicyDesk } from '../../components/studio-policies.tsx';
import { policySlots, type PolicyRow } from '../admin/policies.ts';
import { releaseChecks, type Candidate } from '../admin/policy-release.ts';
import { privacyPart, type SellerNotice } from '../admin/seller-notices.ts';
import { withAiCalls } from '../policies/ai-calls.ts';
import { addDays, type StudioRange } from '../admin/range.ts';
import { builtInPolicy } from '../policies/index.ts';
import { policyLocales, policySlugs, type PolicySlug } from '../policies/types.ts';

const id = (prefix: string, n: number) => `${prefix}_${String(n).padStart(26, '0')}`;
const row = (n: number, now: Date, over: Partial<CardPaymentRow>, tags: PaymentFilter[]): CardPaymentRow => {
  const at = new Date(now.getTime() - n * 7 * 3600_000).toISOString();
  return { id: id('txn', n), order_id: `00000000-0000-4000-8000-${String(700 + n).padStart(12, '0')}`, environment: 'sandbox', status: 'completed', amount_krw: 5000, charged_total: 5000, charged_tax: 455, charged_currency: 'KRW',
    fee: 52, earnings: 262, payout_currency: 'USD', method: 'card', last_error: null, problem: null, created_at: at, completed_at: at, checked_at: null, order_number: `CN-SYNTHETIC-${n}`, title: '손글씨 교정 워크북 (합성 예시)', order_status: 'paid', price_krw: 5000,
    received: false, refunded: 0, refund_pending: false, disputed: false, adjustments: [], tags: ['all', ...tags], ...over };
};
const back = (n: number, now: Date, total: number, status = 'approved'): CardAdjustmentRow => ({ id: id('adj', n), action: 'refund', status, total, currency: 'KRW', provider_updated_at: new Date(now.getTime() - n * 3600_000).toISOString(), created_at: now.toISOString() });
const unpaid = { charged_total: null, charged_tax: null, charged_currency: null, fee: null, earnings: null, payout_currency: null, completed_at: null };
export function demoCardRows(now: Date): CardPaymentRow[] {
  return [
    row(1, now, {}, ['completed']), row(2, now, { method: 'kakao_pay', received: true, charged_total: 10000, amount_krw: 10000, price_krw: 10000, charged_tax: 909, fee: 71, earnings: 556 }, ['completed']),
    row(3, now, { ...unpaid, status: 'ready', order_status: 'awaiting_payment' }, ['waiting']), row(4, now, { ...unpaid, status: 'ready', order_status: 'awaiting_payment', last_error: 'declined' }, ['waiting', 'failed']),
    row(5, now, { problem: 'mismatch', order_status: 'awaiting_payment', charged_total: 3000 }, ['completed', 'undelivered']), row(6, now, { order_status: 'refund_requested', refund_pending: true, adjustments: [back(1, now, 5000, 'pending_approval')] }, ['completed', 'refunding']),
    row(7, now, { order_status: 'refunded', refunded: 5000, adjustments: [back(2, now, 5000)] }, ['completed', 'refunded']), row(8, now, { refunded: 1000, adjustments: [back(3, now, 1000)] }, ['completed', 'partial']),
  ];
}
export function demoCardPayments(populated: boolean, environment: PaymentEnvironment, filter: PaymentFilter, now: Date): CardPayments {
  const rows = populated && environment === 'sandbox' ? demoCardRows(now) : [], counts: CardPayments['counts'] = {};
  for (const item of rows) for (const tag of item.tags ?? []) counts[tag] = (counts[tag] ?? 0) + 1;
  const at = now.toISOString();
  return { enabled: rows.length > 0, counts, rows: rows.filter((item) => item.tags?.includes(filter)), events: { total: rows.length ? 2 : 0, open: rows.length ? 1 : 0, last_at: rows.length ? at : null, rows: rows.length ? [
    { event_id: id('evt', 1), type: 'transaction.completed', entity: id('txn', 9), received_at: at, deliveries: 2, processed_at: null, attempts: 2, outcome: null, error: 'unknown_transaction' },
    { event_id: id('evt', 2), type: 'transaction.completed', entity: id('txn', 1), received_at: at, deliveries: 1, processed_at: at, attempts: 1, outcome: 'applied', error: null }] : [] } };
}
export const demoCardSettings = (populated: boolean): CardSettings => ({ sandbox: populated, live: false, refund_days: 7, products: [
  { category: 'handwriting', name: '손글씨 교재', count: 12, prices: [5000], sandbox: populated ? id('pro', 1) : null, live: null }, { category: 'diary', name: '다이어리', count: 43, prices: [10000, 15000], sandbox: null, live: null }] });
export function demoSales(populated: boolean, environment: PaymentEnvironment, range: StudioRange): Sales {
  const days = Array.from({ length: range.days }, (_, n) => ({ day: addDays(range.from, n), bank_transfer: populated && environment === 'live' && n % 3 === 0 ? 5000 * (1 + (n % 4)) : 0, card: populated && environment === 'sandbox' && n % 4 === 1 ? 10000 : 0, refunds: 0 }));
  const gross = days.reduce((sum, day) => sum + day.bank_transfer + day.card, 0), orders = gross / 5000, method = environment === 'live' ? 'bank_transfer' as const : 'card' as const;
  return { gross, orders, average: orders ? 5000 : null, refunds: gross ? 5000 : 0, refund_orders: gross ? 1 : 0, disputes: 0, today: days.at(-1)!.bank_transfer + days.at(-1)!.card, month: gross, methods: gross ? [{ method, orders, gross }] : [], days,
    products: gross ? [{ title: '손글씨 교정 워크북 (합성 예시)', colour: null, orders, gross, refunded: 5000 }] : [],
    provider: { tax: method === 'card' ? Math.round(gross / 11) : 0, payout: gross && method === 'card' ? [{ currency: 'USD', fee: 52 * orders, earnings: 262 * orders, payments: orders }] : [], without_figures: 0 }, undelivered: gross && method === 'card' ? 1 : 0 };
}
/** Policy versions in every state: a published pair, a version waiting, one scheduled, drafts, and texts not started. */
export function demoPolicyRows(populated: boolean, now: Date): PolicyRow[] {
  if (!populated) return [];
  const at = now.toISOString(), day = (n: number) => new Date(now.getTime() + (9 + 24 * n) * 3600_000).toISOString().slice(0, 10);
  let n = 0;
  const make = (slug: PolicySlug, locale: 'ko' | 'en', over: Partial<PolicyRow>): PolicyRow => ({ id: `00000000-0000-4000-8000-${String(800 + n++).padStart(12, '0')}`, slug, locale, version: null, state: 'draft', title: builtInPolicy(slug).text[locale].title,
    clauses: builtInPolicy(slug).text[locale].clauses.length, change_note: '합성 예시 변경', notice: 'none', effective_on: null, publish_at: null, published_at: null, based_on: null, source_id: null, revision: 1, identity: null,
    created_at: new Date(now.getTime() - (20 - n) * 60_000).toISOString(), updated_at: at, created_name: 'Synthetic Operator', updated_name: 'Synthetic Operator', in_force: false, ...over });
  const live = { version: 1, state: 'published' as const, effective_on: day(-30), publish_at: at, published_at: at, in_force: true };
  return [make('terms', 'ko', live), make('terms', 'en', live), make('privacy', 'ko', live), make('privacy', 'ko', { version: 2, state: 'published', effective_on: day(9), publish_at: at, published_at: at }),
    make('privacy', 'en', { state: 'scheduled', effective_on: day(9), publish_at: new Date(now.getTime() + 2 * 86_400_000).toISOString() }), make('refund', 'ko', { state: 'review' }), make('refund', 'en', {})]
    .filter((item) => (policySlugs as readonly string[]).includes(item.slug) && (policyLocales as readonly string[]).includes(item.locale));
}

/** What the policies list tells beside the rows: checks of the synthetic drafts, and a privacy policy that fits neither the host nor the assistant. */
export function demoPolicyDesk(populated: boolean, now: Date): PolicyDesk {
  const rows = demoPolicyRows(populated, now), of = (slug: PolicySlug, locale: PolicyRow['locale'], open: boolean) => rows.find((row) => row.slug === slug && row.locale === locale && ['draft', 'review', 'scheduled'].includes(row.state) === open);
  const candidates = policySlugs.flatMap((slug) => policyLocales.map((locale): Candidate => { const row = of(slug, locale, true); return { slug, locale, document: row?.id ?? null, state: row?.state ?? null, revision: row?.revision ?? null, first: !of(slug, locale, false), change_note: row?.change_note ?? null, sha256: row ? 'x' : null, content: row ? builtInPolicy(slug).text[locale] : null }; }));
  const draft = privacyPart(withAiCalls(builtInPolicy('privacy').text.ko, 'ko')) ?? null, notice: SellerNotice = { key: 'ai-policy', text: 'AI 상담 번호는 공개되어 있지만, 지금 시행 중인 개인정보 처리방침(한국어, 영어)에는 확정된 AI 전화상담 안내가 없습니다.', page: 'policies', link: '정책 확인' };
  const live = { hosts: ['Netlify'], clause: 'none' as const, unsettled: 0 };
  return { checks: releaseChecks(candidates, { slots: policySlots(rows, now) }), changes: {}, privacy: { ai: populated, hosting: 'Example Hosting', notices: populated ? [notice] : [],
    languages: { ko: { live: populated ? live : null, draft: populated ? draft : null, document: null, saved: null }, en: { live: populated ? live : null, draft: null, document: null, saved: null }, ja: { live: null, draft: null, document: null, saved: null } } } };
}
