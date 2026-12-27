import type { SellerKey } from '../commerce/seller.ts';
import type { PolicyLocale } from './types.ts';

type Ui = {
  draftTitle: string; draftText: string; oldText: string; oldLink: string; effective: string; modified: string; noDate: string;
  summary: string; contents: string; history: string; others: string; noIdentity: string; noContact: string; noPrivacy: string;
  pending: string; upcoming: (day: string) => string; upcomingLink: string; upcomingNow: string; unavailableTitle: string; unavailable: string; change: string;
  number: (n: number) => string; date: (day: string) => string; seller: Partial<Record<SellerKey, string>>;
};
const day = (locale: string) => (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

export const policyUi: Record<PolicyLocale, Ui> = {
  ko: {
    draftTitle: '검토용 초안입니다.', draftText: '아직 시행하지 않은 내용이며, 확인을 거쳐 바뀔 수 있습니다.',
    oldText: '이전에 시행한 내용입니다.', oldLink: '지금 시행 중인 내용 보기',
    effective: '시행일', modified: '최종 수정일', noDate: '아직 정하지 않음', summary: '핵심 요약', contents: '목차', history: '변경 이력', others: '다른 정책',
    noIdentity: '이 화면에서는 저장된 사업자 정보를 불러오지 못했습니다.', noContact: '이 화면에서는 저장된 문의처를 불러오지 못했습니다.', noPrivacy: '개인정보 보호책임자와 문의처는 확인을 마친 뒤 여기에 표시합니다. (확인 중)',
    pending: '(준비중)', upcoming: (value) => `${value}부터 시행하는 새 내용이 있습니다.`, upcomingLink: '새 내용 보기', upcomingNow: '아직 시행 전인 내용입니다.',
    unavailableTitle: '지금은 정책을 불러올 수 없습니다.', unavailable: '잠시 뒤 다시 열어 주세요. 정책이 없어진 것은 아닙니다.', change: '바뀐 내용',
    number: (n) => `제${n}조`, date: day('ko-KR'),
    seller: { business_name: '상호', representative: '대표자', business_number: '사업자등록번호', mail_order_number: '통신판매업 신고번호', registration_authority: '신고 기관', address: '주소', support_email: '이메일', support_phone: '전화', support_hours: '문의 시간', closed_days: '휴무', privacy_officer: '개인정보 보호책임자', privacy_email: '이메일', privacy_phone: '전화' },
  },
  en: {
    draftTitle: 'Draft for review.', draftText: 'This isn’t in effect yet and may change once it’s been checked.',
    oldText: 'This is an earlier version.', oldLink: 'See the current version',
    effective: 'Effective', modified: 'Last updated', noDate: 'Not set yet', summary: 'In short', contents: 'Contents', history: 'Version history', others: 'Other policies',
    noIdentity: 'The saved business details couldn’t be loaded here.', noContact: 'The saved contact details couldn’t be loaded here.', noPrivacy: 'The privacy officer and contact will be listed here once confirmed. (Being confirmed)',
    pending: '(Coming soon)', upcoming: (value) => `A new version applies from ${value}.`, upcomingLink: 'Read the new version', upcomingNow: 'This version isn’t in effect yet.',
    unavailableTitle: 'This policy can’t be loaded right now.', unavailable: 'Please try again in a moment. The policy itself hasn’t been withdrawn.', change: 'What changed',
    number: (n) => `${n}.`, date: day('en-US'),
    seller: { business_name: 'Business name', representative: 'Representative', business_number: 'Business registration number', mail_order_number: 'Mail-order business report number', registration_authority: 'Reported to', address: 'Address', support_email: 'Email', support_phone: 'Phone', support_hours: 'Support hours', closed_days: 'Closed', privacy_officer: 'Privacy officer', privacy_email: 'Email', privacy_phone: 'Phone' },
  },
};
