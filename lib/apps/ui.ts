import type { PolicyLocale } from '../policies/types.ts';
import type { AppInfo, AppKind } from './types.ts';

type Ui = {
  /** Link labels, as on the product page. */
  kinds: Record<AppKind, string>;
  summary: Record<AppKind, string>; dates: Record<AppKind, string>;
  applies: string; appliesTo: (info: AppInfo) => string; first: string; origin: string; noDate: string; released: string; notReleased: string; appVersion: string;
  store: string; back: (name: string) => string; related: (name: string) => string; email: string;
  draftText: string; oldText: string; upcoming: (day: string) => string; upcomingNow: string; unavailableTitle: string; unavailable: string;
};

export const appUi: Record<PolicyLocale, Ui> = {
  ko: {
    kinds: { support: '지원 및 문의', privacy: '개인정보처리방침', terms: '이용약관' },
    summary: { support: '앱 정보', privacy: '요약', terms: '요약' }, dates: { support: '업데이트', privacy: '시행일', terms: '시행일' },
    applies: '적용 대상', appliesTo: (info) => `${info.platform}용 ${info.name} ${info.version}`, first: '최초 시행일', origin: '처음 공개한 페이지', noDate: '아직 정하지 않음', released: '출시일', notReleased: '출시 전', appVersion: '앱 버전',
    store: 'App Store에서 보기', back: (name) => `${name} 소개로 돌아가기`, related: (name) => `${name} 안내`, email: '이메일 보내기',
    draftText: '아직 공개하지 않은 내용이며, 확인을 거쳐 바뀔 수 있습니다.', oldText: '이전에 공개한 내용입니다.', upcoming: (day) => `${day}부터 적용하는 새 내용이 있습니다.`, upcomingNow: '아직 적용 전인 내용입니다.',
    unavailableTitle: '지금은 이 안내를 불러올 수 없습니다.', unavailable: '잠시 뒤 다시 열어 주세요.',
  },
  en: {
    kinds: { support: 'Support', privacy: 'Privacy Policy', terms: 'Terms of Use' },
    summary: { support: 'App details', privacy: 'Summary', terms: 'Summary' }, dates: { support: 'Updated', privacy: 'Effective', terms: 'Effective' },
    applies: 'Applies to', appliesTo: (info) => `${info.name} ${info.version} for ${info.platform}`, first: 'First effective', origin: 'Page where it was first published', noDate: 'Not set yet', released: 'Released', notReleased: 'Not released yet', appVersion: 'App version',
    store: 'View on the App Store', back: (name) => `Back to ${name}`, related: (name) => `About ${name}`, email: 'Email us',
    draftText: 'This isn’t published yet and may change once it’s been checked.', oldText: 'This is an earlier version.', upcoming: (day) => `A new version applies from ${day}.`, upcomingNow: 'This version isn’t in effect yet.',
    unavailableTitle: 'This page can’t be loaded right now.', unavailable: 'Please try again in a moment.',
  },
  ja: {
    kinds: { support: 'サポート', privacy: 'プライバシーポリシー', terms: '利用規約' },
    summary: { support: 'アプリ情報', privacy: '概要', terms: '概要' }, dates: { support: '更新日', privacy: '施行日', terms: '施行日' },
    applies: '対象', appliesTo: (info) => `${info.platform} 版 ${info.name} ${info.version}`, first: '最初の施行日', origin: '最初に公開したページ', noDate: '未定', released: 'リリース日', notReleased: 'リリース前', appVersion: 'アプリのバージョン',
    store: 'App Storeで見る', back: (name) => `${name}の紹介に戻る`, related: (name) => `${name}のご案内`, email: 'メールを送る',
    draftText: 'まだ公開していない内容で、確認のうえ変わることがあります。', oldText: '以前に公開した内容です。', upcoming: (day) => `${day}から適用する新しい内容があります。`, upcomingNow: 'まだ適用前の内容です。',
    unavailableTitle: '現在、このページを読み込めません。', unavailable: 'しばらくしてからもう一度お試しください。',
  },
};
