// Studio → 설정 → 판매 준비 (migration 21, DEC-104). Pure module with relative imports for node --test.
// Two kinds of rows, never mixed: `checked` is what this site can see for itself; `recorded` is what the operator wrote
// down about something outside it (a payment provider's review, a legal opinion). A recorded row is never set by the site.
import { missingSeller, sellerFields, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import type { RefundMetrics } from './metrics.ts';

export const readinessStates = { done: '완료', todo: '미완료', check: '확인 필요', setup: '설정 필요', preparing: '준비 중' } as const;
export type ReadinessState = keyof typeof readinessStates;
export const readinessItems = {
  policy_dates: '정책 시행일 결정',
  privacy_officer: '개인정보 보호책임자 공개 확인',
  overseas: '국외 이전 항목 확인',
  sns_scope: 'SNS 공유 허용 범위 최종 확인',
  card_sandbox: '카드·해외 결제: 시험 환경',
  card_live: '카드·해외 결제: 실제 환경 심사',
  card_domain: '카드·해외 결제: 도메인 승인',
  card_payments: '카드·해외 결제: 실제 결제 활성화',
  card_refund_rule: '카드·해외 결제: 환불 규정 확인',
} as const;
export type ReadinessKey = keyof typeof readinessItems;
export const isReadinessKey = (key: string): key is ReadinessKey => Object.hasOwn(readinessItems, key);

/** public.studio_readiness(). */
export type ReadinessFacts = {
  closure_enabled: boolean; closures_unfinished: number; payment_accounts: number; purchase_notice: boolean; download_notice: boolean; retention_last: string | null;
  items: { key: string; state: ReadinessState; note: string | null; updated_at: string | null }[];
};
export type ReadinessRow = { label: string; state: ReadinessState; detail?: string; href?: string; source: 'checked' | 'recorded'; key?: ReadinessKey; note?: string | null; updated_at?: string | null };
export type ReadinessGroup = { title: string; rows: ReadinessRow[] };
export type PolicyFact = { slug: string; title: string; published: boolean; effective: string | null; open: number };

export function readinessGroups({ seller, facts, refunds, policies, closureDeployment, base }: {
  seller: SellerValues | null; facts: ReadinessFacts; refunds: RefundMetrics | null; policies: PolicyFact[]; closureDeployment: boolean; base: string;
}): ReadinessGroup[] {
  const missing = seller ? missingSeller(seller) : null;
  const settings = (page: string) => `${base}/settings/${page}`;
  const field = (key: SellerKey): ReadinessRow => ({ label: sellerFields[key].label, source: 'checked', href: settings('seller'),
    state: !missing ? 'check' : missing.includes(key) ? 'todo' : 'done', detail: !missing ? '저장된 값을 불러오지 못했습니다' : missing.includes(key) ? '입력하지 않음' : undefined });
  const recorded = (key: ReadinessKey): ReadinessRow => {
    const item = facts.items.find((row) => row.key === key);
    return { label: readinessItems[key], source: 'recorded', key, state: item?.state ?? 'check', note: item?.note, updated_at: item?.updated_at };
  };
  const check = (label: string, ok: boolean, state: ReadinessState, detail?: string, href?: string): ReadinessRow =>
    ({ label, source: 'checked', state: ok ? 'done' : state, detail: ok ? undefined : detail, href });
  return [
    { title: '사업자 정보', rows: (['business_name', 'representative', 'business_number', 'mail_order_number', 'address', 'support_phone', 'support_email'] as const).map(field) },
    { title: '법률·정책', rows: [
      ...policies.map((policy) => check(policy.title, policy.published && policy.open === 0, policy.open ? 'check' : 'todo',
        [policy.published ? null : '초안', policy.effective ? null : '시행일 없음', policy.open ? `확인 중인 항목 ${policy.open}개` : null].filter(Boolean).join(' · '))),
      recorded('policy_dates'), recorded('privacy_officer'), recorded('overseas'), recorded('sns_scope')] },
    { title: '회원·주문', rows: [
      check('회원 탈퇴 기능', facts.closure_enabled && closureDeployment, 'setup', `${facts.closure_enabled ? '데이터베이스 켜짐' : '데이터베이스 꺼짐'} · ${closureDeployment ? '사이트 켜짐' : '사이트 꺼짐'}`, settings('privacy')),
      check('마무리하지 못한 탈퇴', facts.closures_unfinished === 0, 'todo', `${facts.closures_unfinished}건`, settings('privacy')),
      check('기한이 지난 환불', refunds?.overdue === 0, refunds?.overdue === undefined ? 'check' : 'todo', refunds?.overdue === undefined ? '확인할 수 없음' : `${refunds.overdue}건`, `${base}/refunds?state=overdue`),
      check('처리할 환불', !!refunds && refunds.awaiting_review + refunds.approved_waiting === 0, refunds ? 'todo' : 'check', refunds ? `${refunds.awaiting_review + refunds.approved_waiting}건` : '확인할 수 없음', `${base}/refunds`),
      check('환불 기한용 공휴일', refunds?.calendar_ready === true, 'check', '다음 해 공휴일 확인 필요', settings('holidays')),
      check('개인정보 보존기간 점검', !!facts.retention_last, 'todo', '점검한 적 없음', settings('privacy')),
      check('구매·다운로드 안내 동의', facts.purchase_notice && facts.download_notice, 'setup', '활성화된 안내 없음', settings('notices'))] },
    { title: '결제', rows: [
      check('계좌이체', facts.payment_accounts > 0, 'setup', '사용 중인 입금 계좌 없음', settings('payment-accounts')),
      recorded('card_sandbox'), recorded('card_live'), recorded('card_domain'), recorded('card_refund_rule'), recorded('card_payments')] },
  ];
}
