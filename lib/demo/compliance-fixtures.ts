// SYNTHETIC data for the review copy of Studio → 설정 → 영업일, 개인정보·탈퇴, 판매 준비 and for the browser tests' mock.
// The policy rows are shortened examples: the real table is private.retention_policies (migration 21).
import { featureRows, readinessGroups, type FeatureRow, type ReadinessFacts, type ReadinessGroup } from '../admin/readiness.ts';
import type { Closures, Retention, RetentionPolicy } from '../admin/retention.ts';
import type { RefundMetrics } from '../admin/metrics.ts';
import type { SellerValues } from '../commerce/seller.ts';
import { policyFacts, storedPolicyFacts } from '../admin/policy-facts.ts';
import { demoPolicyRows } from './payment-fixtures.ts';

const policy = (code: string, title: string, period: string, basis_kind: RetentionPolicy['basis_kind'], automatic: boolean, counts: Partial<RetentionPolicy> = {}): RetentionPolicy => ({
  code, title, period, basis_kind, automatic, items: '합성 예시 항목', purpose: '합성 예시 목적', basis: basis_kind === 'statutory' ? '전자상거래법 시행령 제6조' : basis_kind === 'proposed' ? '소유자 결정 전 제안' : '제공업체 설정',
  location: '합성 예시 위치', starts: '마지막 거래일', destroy_when: '기간이 지남', separate: '다른 표와 분리', processor: 'Supabase', access: '운영자만',
  tracked: 0, open: 0, upcoming: 0, expired: 0, held: 0, ...counts,
});
export const demoRetention = (populated: boolean, now: Date): Retention => ({
  destruction_enabled: false, scheduled: false, separate: populated ? 2 : 0,
  last: populated ? { ran_at: new Date(now.getTime() - 5 * 3600_000).toISOString(), mode: 'dry_run', due: 3, held: 1, destroyed: 0, failed: 0 } : null,
  next_check_at: populated ? new Date(now.getTime() + 19 * 3600_000).toISOString() : null,
  policies: [
    policy('closed_identity', '탈퇴한 구매자의 연락처', '5년', 'statutory', true, populated ? { tracked: 2, open: 1, upcoming: 1 } : {}),
    policy('order_person', '결제한 주문의 입금자 이름', '5년', 'statutory', true, populated ? { tracked: 41, open: 3, expired: 2, held: 1 } : {}),
    policy('unpaid_person', '결제하지 않고 취소된 주문의 입금자 이름', '1년 (제안)', 'proposed', true, populated ? { tracked: 9, expired: 1 } : {}),
    policy('auth_log', '인증 서버 기록', '확인 필요', 'external', false),
  ],
  holds: populated ? [{ id: '00000000-0000-4000-8000-000000000901', order_number: 'CN-000000-SYNTHETIC', reason: '합성 분쟁 조정 진행 중', created_at: new Date(now.getTime() - 9 * 86_400_000).toISOString() }] : [],
});
export const demoClosures = (populated: boolean, now: Date): Closures => {
  const at = (hours: number) => new Date(now.getTime() - hours * 3600_000).toISOString();
  return { enabled: populated, total: populated ? 2 : 0, unfinished: populated ? 1 : 0, rows: populated ? [
    { id: '00000000-0000-4000-8000-000000000911', state: 'access_ended', requested_at: at(3), completed_at: null, attempts: 1, last_error: 'unreachable', awaiting: 1, refunds: 0 },
    { id: '00000000-0000-4000-8000-000000000912', state: 'completed', requested_at: at(90), completed_at: at(90), attempts: 1, last_error: null, awaiting: 0, refunds: 1 },
  ] : [] };
};
export const demoReadinessFacts = (populated: boolean, now: Date): ReadinessFacts => ({
  closure_enabled: populated, closures_unfinished: populated ? 1 : 0, payment_accounts: populated ? 2 : 0, purchase_notice: populated, download_notice: populated,
  retention_last: populated ? new Date(now.getTime() - 5 * 3600_000).toISOString() : null,
  items: (['card_sandbox', 'card_live', 'card_domain', 'card_payments', 'card_refund_rule', 'policy_dates', 'privacy_officer', 'overseas', 'sns_scope', 'hosting_plan'] as const).map((key) => ({
    key, state: populated && key === 'card_sandbox' ? 'preparing' : 'check', note: populated && key === 'card_sandbox' ? '합성 메모: 시험 계정 준비' : null,
    updated_at: populated && key === 'card_sandbox' ? now.toISOString() : null })),
});
export const demoReadiness = (populated: boolean, now: Date, base: string, seller: SellerValues | null, refunds: RefundMetrics | null): ReadinessGroup[] =>
  readinessGroups({ seller, facts: demoReadinessFacts(populated, now), refunds, policies: demoPolicies(populated, now, base), closureDeployment: false, base });
const demoPolicies = (populated: boolean, now: Date, base: string) => (populated ? storedPolicyFacts(demoPolicyRows(true, now), base, now) : policyFacts());
export const demoFeatures = (populated: boolean, now: Date, base: string, seller: SellerValues | null): FeatureRow[] => featureRows({ seller, facts: demoReadinessFacts(populated, now), policies: demoPolicies(populated, now, base), closureDeployment: false,
  features: { card: { deployment: populated ? null : '합성 예시: 키 없음', database: populated, mapped: populated ? 1 : 0 }, languages: { en: populated ? 'public' : 'private', ja: populated ? 'public' : 'private' }, destruction: false } });
