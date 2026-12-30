// Studio → 앱 (migration 35). Pure module with relative imports for node --test.
import { appKinds, isAppSlug, type AppInfo, type AppKind, type AppText } from '../apps/types.ts';
import { appLinks, appProblems } from '../apps/content.ts';
import { compareClauses, policyTexts, unsettled, unwritten } from '../policies/content.ts';
import { policyLocales, type PolicyLocale } from '../policies/types.ts';
import { policyStatus, type PolicyRow, type PolicyStatus } from './policies.ts';

export type AppRow = Omit<PolicyRow, 'slug' | 'identity'> & { app: string; kind: AppKind; origin_url: string | null; sha256: string };
export type AppDocumentRow = AppRow & { content: AppText; info: AppInfo };
export type AppChange = { revision: number; before: AppInfo | null; after: AppInfo; changed_at: string; name: string | null };
export type StudioApp = { slug: string; info: AppInfo; shown: boolean; revision: number; updated_at: string; documents: AppRow[]; changes: AppChange[] };
export { appKinds, isAppSlug };

export const kindName: Record<AppKind, string> = { support: '지원 및 문의', privacy: '개인정보처리방침', terms: '이용약관' };
export type AppSlot = { kind: AppKind; locale: PolicyLocale; live: AppRow | null; waiting: AppRow | null; open: AppRow | null; origin: AppRow | null; rows: AppRow[]; status: PolicyStatus;
  /** A translation that was not checked against the newest Korean text. */ outdated: boolean };

/** The nine texts of an app with what applies now and what is being written. A text brought over from another address never counts as in force here. */
export function appSlots(rows: readonly AppRow[], now = new Date()): AppSlot[] {
  const slot = (kind: AppKind, locale: PolicyLocale) => {
    const mine = rows.filter((row) => row.kind === kind && row.locale === locale).sort((a, b) => b.created_at.localeCompare(a.created_at)), own = mine.filter((row) => !row.origin_url);
    const of = (...wanted: PolicyStatus[]) => own.find((row) => wanted.includes(policyStatus(row, now))) ?? null;
    return { mine, live: of('live'), waiting: of('waiting'), open: of('draft', 'review', 'scheduled'), origin: mine.find((row) => row.origin_url) ?? null };
  };
  return appKinds.flatMap((kind) => policyLocales.map((locale): AppSlot => {
    const { mine, live, waiting, open, origin } = slot(kind, locale), ko = slot(kind, 'ko'), source = ko.open ?? ko.waiting ?? ko.live, shown = open ?? waiting ?? live;
    return { kind, locale, live, waiting, open, origin, rows: mine, status: live ? 'live' : waiting ? 'waiting' : open ? policyStatus(open, now) : 'missing', outdated: locale !== 'ko' && !!source && !!shown && shown.source_id !== source.id };
  }));
}

export const infoFields = [
  { key: 'name', label: '앱 이름', hint: '' }, { key: 'version', label: '현재 버전', hint: '예: 1.0 또는 1.0.1' }, { key: 'build', label: '빌드 번호', hint: '방문자 화면에는 나오지 않습니다' }, { key: 'released_on', label: '이 버전의 출시일', hint: '출시 전이면 비워 두세요' },
  { key: 'platform', label: '기기', hint: '' }, { key: 'min_os', label: '최소 OS 버전', hint: '숫자만: 18.0' },
  { key: 'app_id', label: 'App Store 앱 ID', hint: '숫자만' }, { key: 'bundle_id', label: '번들 ID', hint: '방문자 화면에는 나오지 않습니다' },
  { key: 'store_url', label: '다운로드 링크 (App Store)', hint: 'https://apps.apple.com/ 주소' }, { key: 'email', label: '문의 이메일', hint: '문서 안의 이메일도 함께 바뀝니다' }, { key: 'icon', label: '아이콘 주소', hint: '사이트 안의 그림 주소. 예: /portfolio/icon.webp' },
] as const;
export const platforms = ['iPhone', 'iPad', 'iPhone, iPad', 'Mac'] as const;
export const infoLabel = (key: string) => infoFields.find((field) => field.key === key)?.label ?? (key === 'languages' ? '지원 언어' : key);

/** The form as facts, or null when a value cannot be saved (private.app_info_ok decides again). */
export function infoFrom(get: (key: string) => string, languages: readonly string[]): AppInfo | null {
  const at = (key: string) => get(key).trim(), day = at('released_on');
  const info: AppInfo = { name: at('name'), app_id: at('app_id'), bundle_id: at('bundle_id'), version: at('version'), build: at('build'), released_on: day, platform: platforms.find((item) => item === at('platform')) ?? 'iPhone', min_os: at('min_os'),
    languages: policyLocales.filter((locale) => languages.includes(locale)), icon: at('icon'), store_url: at('store_url'), email: at('email') };
  const ok = info.name.length >= 1 && info.name.length <= 60 && !/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff[\](){}*]/u.test(info.name)
    && /^(\d{6,12})?$/.test(info.app_id) && /^([A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+)?$/.test(info.bundle_id) && info.bundle_id.length <= 155 && /^\d{1,4}(\.\d{1,4}){0,2}$/.test(info.version) && /^[\d.]{0,18}$/.test(info.build)
    && (day === '' || (/^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day))) && /^\d{1,2}(\.\d{1,2}){0,2}$/.test(info.min_os) && info.languages.length > 0
    && /^(\/[a-z0-9][a-z0-9/_.-]{0,150})?$/.test(info.icon) && !info.icon.includes('..') && /^(https:\/\/apps\.apple\.com\/[A-Za-z0-9/._-]{1,150})?$/.test(info.store_url)
    && info.email.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$/.test(info.email);
  return ok ? info : null;
}
/** What differs between two saved states, for the history. */
export const infoChanges = (before: AppInfo | null, after: AppInfo) => (Object.keys(after) as (keyof AppInfo)[]).filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after[key]))
  .map((key) => ({ key, label: infoLabel(key), before: before ? String(before[key]) : '', after: String(after[key]) }));

/** What to look at before a text is published: rules, unsettled words, links inside the app's pages, and the build of the translation. */
export function textProblems(text: AppText, app: string, ko: AppText | null): string[] {
  const own = new RegExp(`^/apps/${app}(/(support|privacy|terms))?(#[a-z0-9-]+)?$`);
  return [...appProblems(text).map((item) => item.text), ...(unwritten(text) ? ['빈 글의 안내 문장이 남아 있습니다.'] : []), ...(policyTexts(text).some((line) => unsettled.test(line)) ? ['‘확인 중’으로 적은 내용이 남아 있습니다.'] : []),
    ...appLinks(text).filter((href) => href.startsWith('/apps/') && !own.test(href)).map((href) => `이 앱의 화면이 아닌 주소입니다: ${href}`),
    ...(ko ? compareClauses(ko, text).filter(({ issue }) => issue).map(({ id }) => `한국어와 구성이 다른 조항: ${id}`) : [])];
}

/** Facts of the App Store record beside the saved ones. Only what differs. */
export function storeDifferences(info: AppInfo, record: { version?: unknown; minimumOsVersion?: unknown; bundleId?: unknown; trackId?: unknown } | null): string[] {
  if (!record) return ['App Store에서 이 앱 ID를 찾지 못했습니다.'];
  const rows: [string, string, unknown][] = [['버전', info.version, record.version], ['최소 OS', info.min_os, record.minimumOsVersion], ['번들 ID', info.bundle_id, record.bundleId], ['앱 ID', info.app_id, record.trackId]];
  return rows.filter(([, mine, theirs]) => mine !== String(theirs ?? '')).map(([label, mine, theirs]) => `${label}: 저장된 값 ${mine || '(없음)'}, App Store ${String(theirs ?? '(없음)').slice(0, 80)}`);
}
