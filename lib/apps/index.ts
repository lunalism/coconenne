// Apps this deployment knows by itself. A new app can be added in Studio alone; only its product page is code. Pure module.
import { mellowPrivacy, mellowPrivacyOriginal } from './mellow/privacy.ts';
import { mellowSupport } from './mellow/support.ts';
import { mellowTerms } from './mellow/terms.ts';
import type { AppKind, BuiltInApp } from './types.ts';

export * from './types.ts';

export const builtInApps: Readonly<Record<string, BuiltInApp>> = {
  mellow: {
    slug: 'mellow',
    // Checked against the App Store record on 2026-12-30.
    info: {
      name: 'Mellow', app_id: '6851109478', bundle_id: 'com.mellow.Mellow', version: '1.0', build: '2', released_on: '2026-12-25', platform: 'iPhone', min_os: '18.0',
      languages: ['ko', 'en', 'ja'], icon: '/portfolio/mellow-icon-160.7b966c8f.webp', store_url: 'https://apps.apple.com/app/id6851109478', email: 'chris@lunalism.com',
    },
    documents: { support: mellowSupport, privacy: mellowPrivacy, terms: mellowTerms },
    notes: {
      support: { ko: 'GitHub Pages의 지원 안내를 이 사이트로 옮김', en: 'Moved here from GitHub Pages', ja: 'GitHub Pages のサポートページから移行' },
      privacy: { ko: '웹사이트 호스팅과 쿠키 설명을 새 주소에 맞게 수정. 앱의 정보 처리는 바뀌지 않음', en: 'Website hosting and cookies described for the new address. How the app handles data has not changed', ja: '新しいアドレスに合わせて、ホスティングと Cookie の説明を変更。アプリの情報の取り扱いに変更なし' },
      terms: { ko: '첫 공개', en: 'First version', ja: '初版' },
    },
    origins: { privacy: { url: 'https://lunalism.github.io/Mellow/privacy/', effective: '2026-12-24', text: mellowPrivacyOriginal,
      change: { ko: '첫 시행. GitHub Pages에서 공개한 글', en: 'First version, published on GitHub Pages', ja: '初版。GitHub Pages で公開' } } },
  },
};
export const builtInApp = (slug: string): BuiltInApp | null => (Object.hasOwn(builtInApps, slug) ? builtInApps[slug] : null);

/** Apps with a product page of their own in app/[locale]/apps. The others have documents only, so nothing links “back” to a missing page. */
export const productPages: readonly string[] = ['mellow'];
