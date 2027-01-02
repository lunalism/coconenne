// Studio → 설정 → 판매 준비 (migration 21, DEC-104). Pure module with relative imports for node --test.
// Two kinds of rows, never mixed: `checked` is what this site can see for itself; `recorded` is what the operator wrote
// down about something outside it (a payment provider's review, a legal opinion). A recorded row is never set by the site.
import type { SalesMode } from '../site/switches.ts';
import { launchKeys, looksMade, sellerFields, sellerGaps, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import type { LanguageState } from './languages.ts';
import type { RefundMetrics } from './metrics.ts';
import type { FilingView, SellerNotice } from './seller-notices.ts';

export const readinessStates = { done: '완료', todo: '입력 대기', check: '확인 필요', review: '검토 중', preparing: '준비중', setup: '조치 필요', off: '비활성화', running: '운영 중' } as const;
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
  hosting_plan: '호스팅 요금제 (상업적 이용 조건)',
} as const;
export type ReadinessKey = keyof typeof readinessItems;
export const isReadinessKey = (key: string): key is ReadinessKey => Object.hasOwn(readinessItems, key);

/** public.studio_readiness(). */
export type ReadinessFacts = {
  closure_enabled: boolean; closures_unfinished: number; payment_accounts: number; purchase_notice: boolean; download_notice: boolean; retention_last: string | null;
  items: { key: string; state: ReadinessState; note: string | null; updated_at: string | null }[];
};
export type ReadinessRow = { label: string; state: ReadinessState; detail?: string; href?: string; source: 'checked' | 'recorded'; key?: ReadinessKey; note?: string | null; updated_at?: string | null };
/** What keeps the twelve policies and the Japanese disclosure from being made public now. Null: the database is before migrations 29 and 30. */
export type PublicationFacts = { policies: { ready: number; required: SellerKey[]; acceptable: SellerKey[] } | null; legal: { started: boolean; required: SellerKey[]; acceptable: SellerKey[]; visible: boolean } | null };
export type ReadinessGroup = { title: string; rows: ReadinessRow[] };
export type PolicyFact = { /** A Japanese text concerns the Japanese pages only and holds nothing else back. */ japanese?: boolean; slug: string; title: string; published: boolean; effective: string | null; open: number;
  /** From Studio's own versions (migration 22): the state, what to say about it and where to continue. */
  state?: ReadinessState; detail?: string; href?: string };
/** One feature and what still keeps it from working. A missing item stops only the features listed with it. */
export type FeatureRow = { name: string; state: 'running' | 'off' | 'preparing' | 'unknown'; blockers: string[]; /** In place of the word for the state. */ label?: string };
export type FeatureFacts = { card: { deployment: string | null; database: boolean; mapped: number } | null; languages: { en: LanguageState; ja: LanguageState }; destruction: boolean | null };

/** A row that needs nothing more from the operator. */
export const settled = (state: ReadinessState) => state === 'done' || state === 'running' || state === 'off';

export function featureRows({ seller, facts, policies, closureDeployment, features, mode = 'commerce', shop = true }: { mode?: SalesMode; shop?: boolean; seller: SellerValues | null; facts: ReadinessFacts; policies: PolicyFact[]; closureDeployment: boolean; features: FeatureFacts }): FeatureRow[] {
  const row = (name: string, blockers: (string | false | null | undefined)[], state?: FeatureRow['state']): FeatureRow => { const left = blockers.filter((item): item is string => !!item); return { name, blockers: left, state: state ?? (left.length ? 'preparing' : 'running') }; };
  const language = (name: string, state: LanguageState): FeatureRow => ({ name, state: state === 'public' ? 'running' : state === 'private' ? 'off' : 'unknown', label: { public: '공개', private: '비공개', unknown: '확인 불가' }[state], blockers: state === 'unknown' ? ['언어 관리의 상태를 불러오지 못함'] : [] });
  const { card } = features, recorded = (key: ReadinessKey) => facts.items.find((item) => item.key === key)?.state === 'done';
  const unpublished = policies.filter((policy) => !policy.published && !policy.japanese).length;
  const own = [
    row('계좌이체 판매', [facts.payment_accounts === 0 && '입금 계좌', !facts.purchase_notice && '구매 안내', !facts.download_notice && '다운로드 안내']),
    row('카드·간편결제 (시험)', !card ? ['마이그레이션 23'] : [card.deployment, !card.database && '데이터베이스 스위치', card.mapped === 0 && '결제사 상품 연결'], !card || card.deployment || !card.database ? 'off' : undefined),
    row('카드·간편결제 (실제)', ['이번 버전에서 지원하지 않음', !recorded('card_live') && '결제사 심사', !recorded('card_domain') && '도메인 승인', unpublished > 0 && `공개하지 않은 정책 ${unpublished}개`, !recorded('hosting_plan') && '호스팅 요금제', seller && !seller.support_phone && '고객지원 전화'], 'off'),
  ];
  return [
    ...(mode === 'external' ? [row('자체 주문과 결제', ['외부 판매처에서 판매'], 'off')] : own),
    ...(shop ? [row('회원 탈퇴', [!facts.closure_enabled && '데이터베이스 스위치', !closureDeployment && '사이트 설정'], facts.closure_enabled && closureDeployment ? 'running' : 'off')] : [row('회원가입과 회원 기능', ['운영자만 로그인'], 'off')]),
    language('영어 사이트', features.languages.en),
    ...(mode === 'external' ? [] : [row('영어 주문·결제 화면', ['별도 작업에서 진행 중'], 'preparing')]),
    language('일본어 사이트', features.languages.ja),
    row('기간이 지난 개인정보 자동 삭제', ['점검만 실행'], features.destruction ? 'running' : 'off'),
  ];
}

const noticeNames: Record<SellerNotice['key'], string> = { filing: '통신판매업 신고', 'ai-policy': 'AI 전화상담과 개인정보 처리방침', hosting: '호스팅 업체와 개인정보 처리방침', identity: '정책에 적힌 사업자 정보', unread: '개인정보 처리방침 대조' };
/** Said wherever the number is missing: the owner decides, the site does not call it lawful. */
export const noPhone = '방문자에게 “(준비중)”으로 나옵니다. 전자상거래법과 일본 특정상거래법이 이 사이트에 적용되면 전화번호 표시는 의무이고, “준비중” 표시로 충족된다는 근거는 찾지 못했습니다';
export function readinessGroups({ seller, facts, refunds, policies, closureDeployment, base, mode = 'commerce', shop = true, publication, live = true, filing, notices = [] }: { /** The real site. Anywhere else a complete list says nothing about it. */ live?: boolean; filing?: FilingView; notices?: readonly SellerNotice[]; mode?: SalesMode; shop?: boolean; publication?: PublicationFacts;
  seller: SellerValues | null; facts: ReadinessFacts; refunds: RefundMetrics | null; policies: PolicyFact[]; closureDeployment: boolean; base: string;
}): ReadinessGroup[] {
  const missing = seller ? sellerGaps(seller) : null;
  const settings = (page: string) => `${base}/settings/${page}`;
  const made = (key: SellerKey) => !!seller && looksMade(key, seller[key]);
  const field = (key: SellerKey): ReadinessRow => ({ label: key === 'privacy_email' ? '개인정보 문의처 (이메일 또는 전화)' : sellerFields[key].label, source: 'checked', href: settings('seller'),
    state: !missing ? 'check' : missing.includes(key) ? 'todo' : made(key) ? 'check' : 'done', detail: !missing ? '저장된 값을 불러오지 못했습니다' : missing.includes(key) ? (key === 'support_phone' ? noPhone : '입력하지 않음') : made(key) ? '시험용으로 보이는 값입니다. 실제 정보인지 확인해 주세요' : undefined });
  const names = (keys: readonly SellerKey[]) => keys.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ');
  const blocked = (label: string, href: string, live: boolean, reasons: (string | false)[], accept: readonly SellerKey[]): ReadinessRow => {
    const stops = reasons.filter((reason): reason is string => !!reason);
    return { label, source: 'checked', href, state: live ? 'done' : stops.length ? 'todo' : 'check',
      detail: live ? undefined : [stops.length ? `지금은 공개할 수 없습니다: ${stops.join(' · ')}` : '공개할 수 있습니다', accept.length > 0 && `없이 공개하려면 직접 확인해야 하는 항목: ${names(accept)}`].filter(Boolean).join('. ') };
  };
  const recorded = (key: ReadinessKey): ReadinessRow => {
    const item = facts.items.find((row) => row.key === key);
    return { label: readinessItems[key], source: 'recorded', key, state: item?.state ?? 'check', note: item?.note, updated_at: item?.updated_at };
  };
  const check = (label: string, ok: boolean, state: ReadinessState, detail?: string, href?: string): ReadinessRow =>
    ({ label, source: 'checked', state: ok ? 'done' : state, detail: ok ? undefined : detail, href });
  return [
    { title: '사업자 정보', rows: [...launchKeys.map(field),
      ...(filing ? [{ label: '통신판매업 신고 진행 상태', source: 'checked' as const, href: settings('seller#filing'), state: filing.problem || filing.state === 'unread' || filing.state === 'unknown' || filing.state === 'check' ? 'check' as const : filing.state === 'reported' || filing.state === 'accepted' ? 'done' as const : 'preparing' as const,
        detail: filing.problem ?? `판매자·고객지원에 저장된 상태: ${filing.label}` }] : []),
      ...(live ? [] : [{ label: '운영 사이트의 사업자 정보', source: 'checked' as const, state: 'check' as const, detail: '여기는 시험용 화면입니다. 위 결과는 시험용 정보로 본 것이며 운영 사이트의 준비가 끝났다는 뜻이 아닙니다' }])] },
    ...(notices.some((notice) => notice.key !== 'filing') ? [{ title: '서로 맞지 않는 정보', rows: notices.filter((notice) => notice.key !== 'filing').map((notice): ReadinessRow => ({ label: noticeNames[notice.key], source: 'checked', state: 'check', detail: notice.text, href: settings(notice.page) })) }] : []),
    { title: '법률·정책', rows: [
      ...policies.map((policy): ReadinessRow => policy.state ? { label: policy.title, source: 'checked', state: policy.state, detail: policy.detail, href: policy.href } : check(policy.title, policy.published && policy.open === 0, policy.open ? 'check' : 'todo',
        [policy.published ? null : '초안', policy.effective ? null : '시행일 없음', policy.open ? `확인 중인 항목 ${policy.open}개` : null].filter(Boolean).join(' · '))),
      recorded('policy_dates'), recorded('privacy_officer'), recorded('overseas'), recorded('sns_scope')] },
    ...(!publication ? [] : [{ title: '정책과 법정표시를 공개하지 못하는 이유', rows: [
      ...(publication.policies ? [blocked('정책 12종 함께 공개', settings('policies/release'), policies.length > 0 && policies.every((policy) => policy.published),
        [publication.policies.ready < 12 && `초안 ${publication.policies.ready}/12`, publication.policies.required.length > 0 && `빈 사업자 정보: ${names(publication.policies.required)}`], publication.policies.acceptable)] : []),
      ...(publication.legal ? [blocked('일본 특정상거래법 표시', settings('legal'), publication.legal.visible,
        [!publication.legal.started && '초안 없음', publication.legal.required.length > 0 && `빈 사업자 정보: ${names(publication.legal.required)}`], publication.legal.acceptable)] : [])] }]),
    // Members, orders and refunds of this site: only while its own shop is managed here.
    ...(!shop ? [] : [{ title: '회원·주문', rows: [
      check('회원 탈퇴 기능', facts.closure_enabled && closureDeployment, 'setup', `${facts.closure_enabled ? '데이터베이스 켜짐' : '데이터베이스 꺼짐'} · ${closureDeployment ? '사이트 켜짐' : '사이트 꺼짐'}`, settings('privacy')),
      check('마무리하지 못한 탈퇴', facts.closures_unfinished === 0, 'todo', `${facts.closures_unfinished}건`, settings('privacy')),
      check('기한이 지난 환불', refunds?.overdue === 0, refunds?.overdue === undefined ? 'check' : 'todo', refunds?.overdue === undefined ? '확인할 수 없음' : `${refunds.overdue}건`, `${base}/refunds?state=overdue`),
      check('처리할 환불', !!refunds && refunds.awaiting_review + refunds.approved_waiting === 0, refunds ? 'todo' : 'check', refunds ? `${refunds.awaiting_review + refunds.approved_waiting}건` : '확인할 수 없음', `${base}/refunds`),
      check('환불 기한용 공휴일', refunds?.calendar_ready === true, 'check', '다음 해 공휴일 확인 필요', settings('holidays')),
      check('개인정보 보존기간 점검', !!facts.retention_last, 'todo', '점검한 적 없음', settings('privacy')),
      check('구매·다운로드 안내 동의', facts.purchase_notice && facts.download_notice, 'setup', '활성화된 안내 없음', settings('notices'))] }]),
    // The site's own ways to pay need nothing while it takes no orders.
    ...(mode === 'external' ? [] : [{ title: '결제', rows: [
      check('계좌이체', facts.payment_accounts > 0, 'setup', '사용 중인 입금 계좌 없음', settings('payment-accounts')),
      recorded('card_sandbox'), recorded('card_live'), recorded('card_domain'), recorded('card_refund_rule'), recorded('card_payments'), recorded('hosting_plan')] }]),
  ];
}
