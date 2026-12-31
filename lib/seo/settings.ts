// Studio → 설정 → 검색·AI 노출 (migration 36). Pure module with relative imports for node --test.
//
// `indexing` alone opens nothing: lib/seo/indexing.ts also asks whether this is the real site. Everything here starts closed
// or in the state the owner chose (2026-12-31): out of search, AI search allowed, AI training refused, Google-Extended refused.
export const searchSwitches = {
  indexing: '전체 검색 노출',
  ai_search: 'AI 검색 수집',
  ai_training: 'AI 학습 수집',
  google_extended: 'Google-Extended (Gemini 학습과 답변 근거)',
  faq: '자주 묻는 질문 페이지',
} as const;
export type SearchSwitch = keyof typeof searchSwitches;
export const searchSwitchNames = Object.keys(searchSwitches) as SearchSwitch[];
/** Codes that search services give out to prove a site is ours. Each is a public <meta> of the home page. */
export const verifications = {
  verify_google: { label: 'Google 확인 코드', meta: 'google-site-verification' },
  verify_naver: { label: '네이버 확인 코드', meta: 'naver-site-verification' },
  verify_bing: { label: 'Bing 확인 코드', meta: 'msvalidate.01' },
} as const;
export type Verification = keyof typeof verifications;
export const verificationNames = Object.keys(verifications) as Verification[];
export type SearchSettings = Record<SearchSwitch, boolean> & Record<Verification, string | null>;

/** Nothing saved, a database before migration 36, or an answer that could not be read. */
export const closedSettings: SearchSettings = { indexing: false, ai_search: true, ai_training: false, google_extended: false, faq: false, verify_google: null, verify_naver: null, verify_bing: null };

const codePattern = /^[A-Za-z0-9_-]{8,100}$/;
/** The stored settings; null when anything in them is not what it should be. `null` as stored means nothing was saved. */
export function searchSettingsFrom(data: unknown): SearchSettings | null {
  if (data === null || data === undefined) return closedSettings;
  if (typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if (searchSwitchNames.some((name) => typeof row[name] !== 'boolean') || verificationNames.some((name) => row[name] !== null && !(typeof row[name] === 'string' && codePattern.test(row[name])))) return null;
  return Object.fromEntries(Object.keys(closedSettings).map((name) => [name, row[name]])) as SearchSettings;
}

/** The code itself, also when the whole <meta> tag was pasted. */
export function verificationCode(raw: unknown): string | null | undefined {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return null;
  const code = /content\s*=\s*["']([^"']+)["']/i.exec(text)?.[1] ?? text;
  return codePattern.test(code) ? code : undefined;
}
/** The form: a switch that is not sent is off. Null when a code is not one. */
export function parseSearchSettings(form: { get(name: string): unknown }): SearchSettings | null {
  const codes = verificationNames.map((name) => [name, verificationCode(form.get(name))] as const);
  if (codes.some(([, code]) => code === undefined)) return null;
  return searchSettingsFrom({ ...Object.fromEntries(searchSwitchNames.map((name) => [name, form.get(name) === 'on'])), ...Object.fromEntries(codes) });
}

const states: Record<SearchSwitch, readonly [string, string]> = { indexing: ['켜기', '끄기'], ai_search: ['허용', '차단'], ai_training: ['허용', '차단'], google_extended: ['허용', '차단'], faq: ['공개', '비공개'] };
export const switchState = (name: SearchSwitch, on: boolean) => states[name][on ? 0 : 1];
/** What differs, in words, for the confirmation and the history. */
export function searchChanges(from: SearchSettings, to: SearchSettings): string[] {
  return [...searchSwitchNames.filter((name) => from[name] !== to[name]).map((name) => `${searchSwitches[name]}: ${switchState(name, to[name])}`),
    ...verificationNames.filter((name) => from[name] !== to[name]).map((name) => `${verifications[name].label}: ${to[name] ? '넣기' : '빼기'}`)];
}
export type SearchRow = { id: number; data: unknown; note: string | null; restored_from: number | null; at: string };

/** Search services, as the operator keeps track of them. Nothing here is asked of the services themselves. */
export const engines = {
  google: { name: 'Google Search Console', url: 'https://search.google.com/search-console', how: 'GoDaddy에 TXT 한 줄을 더하거나, 아래에 확인 코드를 넣습니다.' },
  bing: { name: 'Bing Webmaster Tools', url: 'https://www.bing.com/webmasters', how: 'Search Console에서 가져오면 확인 코드가 필요 없습니다.' },
  naver: { name: '네이버 서치어드바이저', url: 'https://searchadvisor.naver.com', how: '아래에 확인 코드를 넣은 뒤 소유 확인을 누릅니다.' },
  daum: { name: 'Daum 검색등록', url: 'https://register.search.daum.net/index.daum', how: '신청서를 내고 심사를 기다립니다.' },
  yahoo_japan: { name: 'Yahoo! JAPAN', url: null, how: 'Google 검색 기술을 쓰며, 따로 등록하는 곳을 찾지 못했습니다.' },
  indexnow: { name: 'IndexNow', url: 'https://www.indexnow.org', how: '바뀐 주소를 Bing과 네이버 등에 알리는 방식입니다. 가입은 없습니다.' },
} as const;
export type Engine = keyof typeof engines;
export const engineNames = Object.keys(engines) as Engine[];
export const isEngine = (value: unknown): value is Engine => typeof value === 'string' && Object.hasOwn(engines, value);
export const engineStates = { none: '등록 안 함', preparing: '준비 중', submitted: '신청함', verified: '등록 완료', problem: '확인 필요' } as const;
export type EngineState = keyof typeof engineStates;
export type EngineRow = { engine: Engine; state: EngineState; checked_on: string | null; note: string | null; revision: number; updated_at: string };
