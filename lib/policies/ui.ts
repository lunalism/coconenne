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
    seller: { business_name: '상호', representative: '대표자', business_number: '사업자등록번호', mail_order_number: '통신판매업 신고번호', registration_authority: '신고 기관', address: '주소', support_email: '이메일', support_phone: '대표전화', support_hours: '문의 시간', closed_days: '휴무', privacy_officer: '개인정보 보호책임자', privacy_email: '이메일', privacy_phone: '전화' },
  },
  en: {
    draftTitle: 'Draft for review.', draftText: 'This isn’t in effect yet and may change once it’s been checked.',
    oldText: 'This is an earlier version.', oldLink: 'See the current version',
    effective: 'Effective', modified: 'Last updated', noDate: 'Not set yet', summary: 'In short', contents: 'Contents', history: 'Version history', others: 'Other policies',
    noIdentity: 'The saved business details couldn’t be loaded here.', noContact: 'The saved contact details couldn’t be loaded here.', noPrivacy: 'The privacy officer and contact will be listed here once confirmed. (Being confirmed)',
    pending: '(Coming soon)', upcoming: (value) => `A new version applies from ${value}.`, upcomingLink: 'Read the new version', upcomingNow: 'This version isn’t in effect yet.',
    unavailableTitle: 'This policy can’t be loaded right now.', unavailable: 'Please try again in a moment. The policy itself hasn’t been withdrawn.', change: 'What changed',
    number: (n) => `${n}.`, date: day('en-US'),
    seller: { business_name: 'Business name', representative: 'Representative', business_number: 'Business registration number', mail_order_number: 'Mail-order business report number', registration_authority: 'Reported to', address: 'Address', support_email: 'Email', support_phone: 'General inquiries', support_hours: 'Support hours', closed_days: 'Closed', privacy_officer: 'Privacy officer', privacy_email: 'Email', privacy_phone: 'Phone' },
  },
  ja: {
    draftTitle: '確認用の下書きです。', draftText: 'まだ施行していない内容で、確認のうえ変わることがあります。',
    oldText: '以前に施行した内容です。', oldLink: '現在施行中の内容を見る',
    effective: '施行日', modified: '最終更新日', noDate: '未定', summary: '要点', contents: '目次', history: '変更履歴', others: 'そのほかのポリシー',
    noIdentity: 'この画面では、保存された事業者情報を読み込めませんでした。', noContact: 'この画面では、保存されたお問い合わせ先を読み込めませんでした。', noPrivacy: '個人情報保護責任者とお問い合わせ先は、確認が終わりしだいここに表示します。（確認中）',
    pending: '（準備中）', upcoming: (value) => `${value}から施行する新しい内容があります。`, upcomingLink: '新しい内容を見る', upcomingNow: 'まだ施行前の内容です。',
    unavailableTitle: '現在、このページを読み込めません。', unavailable: 'しばらくしてからもう一度お試しください。ポリシーがなくなったわけではありません。', change: '変更内容',
    number: (n) => `第${n}条`, date: day('ja-JP'),
    seller: { business_name: '商号', representative: '代表者', business_number: '事業者登録番号（韓国）', mail_order_number: '通信販売業申告番号（韓国）', registration_authority: '申告先', address: '所在地', support_email: 'メール', support_phone: '代表電話', support_hours: '受付時間', closed_days: '休業日', privacy_officer: '個人情報保護責任者', privacy_email: 'メール', privacy_phone: '電話' },
  },
};
