// Studio → 설정 → 언어 관리 (DEC-086): the rows shown and the change request. Pure module (relative imports) so
// node --test can load it. The database (migration 17) decides and records; this only shapes what it returns and
// what the form sends.
import { defaultLocale, isLocale, locales, localeSettings, type Locale } from '../i18n/config.ts';

/** One storefront language as Studio shows it. Languages the application knows but the database has no row for yet
 * are unpublished with revision 0 (their row appears with the first change). */
export type LanguageRow = {
  locale: Locale;
  nativeName: string;
  isDefault: boolean;
  published: boolean;
  revision: number;
  updatedAt: string | null;
  updatedBy: { name: string | null; email: string | null } | null;
};

export type LanguagesResult = { ok: true; rows: LanguageRow[] } | { ok: false; code: string };

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/**
 * Rows in the application's language order from public.studio_storefront_locales(). Rows for languages this
 * application does not know are left out; Korean is always shown as published (the database guarantees it too).
 * Anything malformed throws, and the page shows an error rather than a guess.
 */
export function languageRows(data: unknown): LanguageRow[] {
  if (!Array.isArray(data)) throw new Error('studio_storefront_locales: not a list');
  const stored = new Map<Locale, Record<string, unknown>>();
  for (const row of data) {
    if (!row || typeof row !== 'object') throw new Error('studio_storefront_locales: malformed row');
    const entry = row as Record<string, unknown>;
    if (typeof entry.locale !== 'string' || typeof entry.published !== 'boolean' || !Number.isInteger(entry.revision)) {
      throw new Error('studio_storefront_locales: malformed row');
    }
    if (isLocale(entry.locale)) stored.set(entry.locale, entry);
  }
  return locales.map((locale) => {
    const entry = stored.get(locale);
    const by = entry?.updated_by && typeof entry.updated_by === 'object' ? entry.updated_by as Record<string, unknown> : null;
    return {
      locale,
      nativeName: localeSettings[locale].nativeName,
      isDefault: locale === defaultLocale,
      published: locale === defaultLocale ? true : entry?.published === true,
      revision: entry ? Number(entry.revision) : 0,
      // The row's last change, shown only once an operator changed it (the migration's own insert is not a change).
      updatedAt: by && typeof entry?.updated_at === 'string' ? entry.updated_at : null,
      updatedBy: by ? { name: text(by.name), email: text(by.email) } : null,
    };
  });
}

/** Whether a language is public, for every screen that says so. A list that could not be read says nothing: it is neither open nor shut. */
export type LanguageState = 'public' | 'private' | 'unknown';
export function languageStates(data: unknown, failed = false): Record<Locale, LanguageState> {
  let rows: LanguageRow[] | null = null;
  try { rows = failed ? null : languageRows(data); } catch { /* malformed: unknown */ }
  return Object.fromEntries(locales.map((locale) => [locale, locale === defaultLocale ? 'public' : rows ? (rows.find((row) => row.locale === locale)?.published ? 'public' : 'private') : 'unknown'])) as Record<Locale, LanguageState>;
}

/** Asia/Seoul date and time of a change, e.g. “2026. 12. 16. 오후 3:05 KST”. */
const kst = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' });
export const changedAtKst = (iso: string) => `${kst.format(new Date(iso))} KST`;

/** The operator who made the last change: name and email when both are known, never one filled from the other. */
export function changedByLabel(by: LanguageRow['updatedBy']): string {
  if (!by) return '—';
  if (by.name && by.email) return `${by.name} (${by.email})`;
  return by.name ?? by.email ?? '이름·이메일 없음';
}

export type LanguageChangeState =
  | { status: 'idle' }
  | { status: 'changed' | 'unchanged'; locale: Locale; published: boolean }
  | { status: 'error'; code: string; locale?: Locale };

/** The change a Studio form asks for, or the error code that refuses it before the database is called. */
export function languageChangeRequest(form: { get(name: string): unknown }):
  { ok: true; locale: Locale; published: boolean; revision: number } | { ok: false; code: string } {
  const locale = form.get('locale');
  const published = form.get('published');
  const revision = Number(form.get('revision'));
  if (!isLocale(locale) || (published !== 'true' && published !== 'false') || !Number.isInteger(revision) || revision < 0) {
    return { ok: false, code: 'CN_LOCALE_INVALID' };
  }
  if (locale === defaultLocale) return { ok: false, code: 'CN_LOCALE_DEFAULT' };
  // The explicit confirmation step of the page; without it nothing is sent to the database.
  if (form.get('confirm') !== locale) return { ok: false, code: 'CN_LOCALE_UNCONFIRMED' };
  return { ok: true, locale, published: published === 'true', revision };
}

/** The code of a database error: its CN_ code, else PostgREST's or PostgreSQL's code (PGRST202 = function missing). */
export function languageErrorCode(error: unknown): string {
  const record = (error && typeof error === 'object' ? error : {}) as { message?: unknown; code?: unknown };
  const cn = /CN_[A-Z_]+/.exec(String(record.message ?? ''))?.[0];
  return cn ?? (typeof record.code === 'string' && record.code ? record.code : 'unknown');
}

/** Korean messages for the codes the change can end with. */
export function languageErrorText(code: string): string {
  switch (code) {
    case 'CN_LOCALE_STALE': return '다른 화면에서 이 언어의 공개 상태가 먼저 바뀌었습니다. 화면을 새로 고친 뒤 다시 확인해 주세요. 아무것도 바뀌지 않았습니다.';
    case 'CN_LOCALE_DEFAULT': return '한국어는 기본 언어라 항상 공개됩니다. 비공개로 바꿀 수 없습니다.';
    case 'CN_LOCALE_UNCONFIRMED': return '확인 단계를 거치지 않아 바꾸지 않았습니다.';
    case 'CN_LOCALE_INVALID': return '요청이 올바르지 않아 바꾸지 않았습니다.';
    case 'CN_ADMIN_REQUIRED': case '42501': return '운영 권한과 2단계 인증이 확인되지 않아 바꾸지 않았습니다. 다시 로그인해 주세요.';
    case 'PGRST202': return '데이터베이스에 언어 관리 기능(마이그레이션 17)이 아직 없습니다. 적용 전에는 한국어만 공개됩니다.';
    default: return `공개 상태를 바꾸지 못했습니다 (${code}). 아무것도 바뀌지 않았습니다.`;
  }
}
