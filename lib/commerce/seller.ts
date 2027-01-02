// Seller and customer-support details (Studio → 설정 → 판매자·고객지원, migration 9).
// Pure module (no Next.js, Supabase or 'server-only' imports): shared by the Studio form and its
// preview, the server action, the public footer/order surfaces and node --test.
//
// The owner enters the real values in Studio. Nothing here supplies a default: an unset field stays
// unset and is shown as missing, never replaced by invented text. Every field below is PUBLIC once
// saved (footer, purchase and order pages). The SQL function public.studio_seller_settings_save
// re-validates the canonical form produced here; it is the authority.

export const sellerKeys = [
  'business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
  'support_phone', 'support_email', 'support_hours', 'confirmation_timing',
  // Migration 18: English names, days off and the privacy contact.
  'business_name_en', 'representative_en', 'address_en', 'closed_days', 'privacy_officer', 'privacy_email', 'privacy_phone',
  // Migration 30: Japanese spellings.
  'business_name_ja', 'representative_ja', 'address_ja',
] as const;
/** The fields a database before migration 18 knows. */
export const firstSellerKeys = sellerKeys.slice(0, 10);
/** The fields a database before migration 30 knows. */
export const secondSellerKeys = sellerKeys.slice(0, 17);
export type SellerKey = (typeof sellerKeys)[number];
export type SellerValues = Record<SellerKey, string | null>;

type Field = {
  label: string;
  /** Shown to customers next to the value. */
  publicLabel: string;
  max: number;
  /** Part of the seller identification customers must be able to find (shown as missing until set). */
  required: boolean;
  hint: string;
  example?: string;
};

export const sellerFields: Record<SellerKey, Field> = {
  business_name: { label: '상호', publicLabel: '상호', max: 100, required: true, hint: '사업자등록증의 상호' },
  representative: { label: '대표자', publicLabel: '대표자', max: 60, required: true, hint: '대표자 이름' },
  business_number: { label: '사업자등록번호', publicLabel: '사업자등록번호', max: 12, required: true, hint: '숫자 10자리', example: '000-00-00000' },
  address: { label: '사업장 주소', publicLabel: '주소', max: 200, required: true, hint: '사업자등록증의 사업장 소재지' },
  mail_order_number: { label: '통신판매업 신고번호', publicLabel: '통신판매업 신고번호', max: 60, required: true, hint: '신고증에 적힌 그대로' },
  registration_authority: { label: '신고 기관', publicLabel: '신고 기관', max: 60, required: true, hint: '통신판매업 신고를 받은 기관' },
  support_phone: { label: '고객 문의 전화', publicLabel: '대표전화', max: 14, required: true, hint: '대표전화로 공개합니다. AI 상담 번호는 아래에서 따로 관리합니다', example: '02-000-0000' },
  support_email: { label: '고객 문의 이메일', publicLabel: '이메일', max: 254, required: true, hint: '고객이 문의할 주소' },
  support_hours: { label: '문의 응대 시간 (선택)', publicLabel: '문의 시간', max: 200, required: false, hint: '적지 않으면 표시하지 않습니다' },
  confirmation_timing: { label: '입금 확인 시점 안내 (선택)', publicLabel: '입금 확인', max: 200, required: false, hint: '보장 시간이 아니라 안내 문구. 적지 않으면 표시하지 않습니다' },
  business_name_en: { label: '영문 상호 (선택)', publicLabel: 'Business name', max: 100, required: false, hint: '영어 화면에 표시합니다. 적지 않으면 한글 상호가 나옵니다' },
  representative_en: { label: '영문 대표자명 (선택)', publicLabel: 'Representative', max: 60, required: false, hint: '영어 화면에 표시합니다' },
  address_en: { label: '영문 주소 (선택)', publicLabel: 'Address', max: 200, required: false, hint: '영어 화면에 표시합니다' },
  business_name_ja: { label: '일본어 상호 (선택)', publicLabel: '商号', max: 100, required: false, hint: '일본어 화면에 표시합니다. 적지 않으면 영문 상호가 나옵니다' },
  representative_ja: { label: '일본어 대표자명 (선택)', publicLabel: '代表者', max: 60, required: false, hint: '일본어 화면에 표시합니다. 적지 않으면 영문 이름이 나옵니다' },
  address_ja: { label: '일본어 주소 (선택)', publicLabel: '所在地', max: 200, required: false, hint: '일본어 화면에 표시합니다. 적지 않으면 영문 주소가 나옵니다' },
  closed_days: { label: '휴무일 안내 (선택)', publicLabel: '휴무', max: 200, required: false, hint: '적지 않으면 표시하지 않습니다' },
  privacy_officer: { label: '개인정보 보호책임자', publicLabel: '개인정보 보호책임자', max: 60, required: false, hint: '저장하면 개인정보처리방침에 공개됩니다' },
  privacy_email: { label: '개인정보 문의 이메일', publicLabel: '개인정보 문의 이메일', max: 254, required: false, hint: '저장하면 개인정보처리방침에 공개됩니다' },
  privacy_phone: { label: '개인정보 문의 전화 (선택)', publicLabel: '개인정보 문의 전화', max: 14, required: false, hint: '저장하면 개인정보처리방침에 공개됩니다', example: '02-000-0000' },
};
const phoneKeys: readonly SellerKey[] = ['support_phone', 'privacy_phone'];
const emailKeys: readonly SellerKey[] = ['support_email', 'privacy_email'];

export const emptySeller = (): SellerValues => Object.fromEntries(sellerKeys.map((key) => [key, null])) as SellerValues;

// Control characters and invisible formatting characters (zero-width, bidi overrides). Same set as SQL.
const forbidden = /[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/u;
const BUSINESS = /^[0-9]{3}-[0-9]{2}-[0-9]{5}$/;
// 02, area codes, mobile, 070, 0505 and the 15xx/16xx/18xx business numbers.
const PHONE = /^(0[0-9]{1,3}-[0-9]{3,4}-[0-9]{4}|1[0-9]{3}-[0-9]{4})$/;
/** An example number (every digit after the first group is 0) is never a real contact: refused here and in SQL. */
const EXAMPLE_PHONE = /^[01][0-9]*(-0+)+$/;
/** A mobile number is somebody's own: never public here (also refused in SQL, migration 32). */
const MOBILE = /^01/;
const validPhone = (value: string) => PHONE.test(value) && !EXAMPLE_PHONE.test(value) && !MOBILE.test(value);
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$/;
const MAIL_ORDER = /^[0-9A-Za-z가-힣() .-]+$/u;

/** Hours and days off are one saved line each. It can hold a text per language as “한국어 | English | 日本語” (DEC-149): no new column. */
export const languageKeys = ['support_hours', 'closed_days'] as const satisfies readonly SellerKey[];
export type LanguageKey = (typeof languageKeys)[number];
export const isLanguageKey = (key: SellerKey): key is LanguageKey => (languageKeys as readonly SellerKey[]).includes(key);
/** The three texts of such a line; one text alone is the Korean one. */
export function languageParts(value: string | null): [ko: string, en: string, ja: string] {
  const parts = (value ?? '').split('|').map((part) => part.trim());
  return parts.length === 3 ? [parts[0], parts[1], parts[2]] : [(value ?? '').trim(), '', ''];
}
export function joinLanguages(parts: readonly string[]): string {
  const [ko, en, ja] = [0, 1, 2].map((n) => (parts[n] ?? '').replaceAll('|', ' '));
  return en.trim() || ja.trim() ? `${ko} | ${en} | ${ja}` : ko;
}
/** What readers of one language see. A missing text falls back: Japanese to English, English to Korean. */
const languageText = (locale: string, value: string | null): string | null => {
  const [ko, en, ja] = languageParts(value);
  return (locale === 'ja' ? ja || en || ko : locale === 'en' ? en || ko : ko || en || ja) || null;
};

const chars = (value: string) => [...value].length;
/** Trim and collapse every whitespace run (including line breaks) to one space. Empty → null. */
export const cleanSellerText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/gu, ' ').trim();
  return text ? text : null;
};

/** 10 digits with optional spaces/hyphens → 000-00-00000; anything else is returned as typed (then refused). */
export function formatBusinessNumber(value: string): string {
  if (!/^[0-9 -]+$/.test(value)) return value;
  const digits = value.replace(/[^0-9]/g, '');
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : value;
}

/** Korean numbers: spaces/dots become hyphens; digits only get the usual grouping (02, mobile/area codes, 15xx). */
export function formatPhone(value: string): string {
  if (!/^[0-9 .-]+$/.test(value)) return value;
  if (/[ .-]/.test(value)) return value.replace(/[ .]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const d = value;
  if (d.startsWith('02') && (d.length === 9 || d.length === 10)) return `02-${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
  if (d.startsWith('1') && d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`;
  if (d.startsWith('050') && (d.length === 11 || d.length === 12)) return `${d.slice(0, 4)}-${d.slice(4, d.length - 4)}-${d.slice(-4)}`;
  if (d.startsWith('0') && (d.length === 10 || d.length === 11)) return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  return value;
}

/** Canonical stored form of one field, or null when empty. Does not validate. */
export function normalizeSellerField(key: SellerKey, raw: unknown): string | null {
  const text = cleanSellerText(raw);
  if (text === null) return null;
  if (key === 'business_number') return formatBusinessNumber(text);
  if (phoneKeys.includes(key)) return formatPhone(text);
  return text;
}

/** Why a canonical value is refused (Korean, for the form), or null when it is valid. Null values are valid (unset). */
export function sellerFieldError(key: SellerKey, value: string | null): string | null {
  if (value === null) return null;
  const field = sellerFields[key];
  if (forbidden.test(value)) return '보이지 않는 제어 문자는 넣을 수 없습니다.';
  if (chars(value) > field.max) return `${field.max}자 이내로 입력해 주세요.`;
  if (key === 'business_number' && !BUSINESS.test(value)) return '숫자 10자리로 입력해 주세요 (예: 000-00-00000).';
  if (phoneKeys.includes(key) && !PHONE.test(value)) return '국내 전화번호 형식으로 입력해 주세요 (예: 02-000-0000, 070-0000-0000, 1500-0000).';
  if (phoneKeys.includes(key) && MOBILE.test(value) && !EXAMPLE_PHONE.test(value)) return '휴대전화 번호는 공개할 수 없습니다. 사업용 번호를 입력해 주세요.';
  if (phoneKeys.includes(key) && !validPhone(value)) return '예시 번호는 저장할 수 없습니다. 실제로 받는 번호를 입력해 주세요.';
  if (isLanguageKey(key) && languageParts(value).slice(1).some((part) => /[ㄱ-ㅎㅏ-ㅣ가-힣]/u.test(part))) return '영어와 일본어 칸에는 한글을 넣을 수 없습니다.';
  if (key.endsWith('_ja') && /[ㄱ-ㅎㅏ-ㅣ가-힣]/u.test(value)) return '일본어 칸에는 한글을 넣을 수 없습니다.';
  if (key.endsWith('_en') && /[ㄱ-ㅎㅏ-ㅣ가-힣]/u.test(value)) return '영문 칸에는 한글을 넣을 수 없습니다.';
  if (emailKeys.includes(key) && !EMAIL.test(value)) return '이메일 주소 형식이 올바르지 않습니다 (예: help@example.com).';
  if (key === 'mail_order_number' && (!/[0-9]/.test(value) || !MAIL_ORDER.test(value))) return '숫자를 포함해 한글·영문·숫자·하이픈·괄호·마침표로 입력해 주세요.';
  return null;
}

export type SellerParse = { ok: true; values: SellerValues } | { ok: false; values: SellerValues; errors: Partial<Record<SellerKey, string>> };

/** Normalize and validate every field (the form posts every field; a missing input counts as empty). */
export function parseSeller(input: Partial<Record<SellerKey, unknown>>): SellerParse {
  const values = emptySeller();
  const errors: Partial<Record<SellerKey, string>> = {};
  for (const key of sellerKeys) {
    values[key] = normalizeSellerField(key, input[key]);
    const error = sellerFieldError(key, values[key]);
    if (error) errors[key] = error;
  }
  return Object.keys(errors).length ? { ok: false, values, errors } : { ok: true, values };
}

/**
 * Public values from an untrusted row (the seller_info RPC): known keys only, and only values that pass
 * validation (a value the database would refuse is dropped, never rendered or linked).
 */
export function publicSeller(row: unknown): SellerValues {
  const values = emptySeller();
  if (!row || typeof row !== 'object') return values;
  for (const key of sellerKeys) {
    const value = (row as Record<string, unknown>)[key];
    if (typeof value === 'string' && value && sellerFieldError(key, value) === null && value === cleanSellerText(value)) values[key] = value;
  }
  return values;
}

/** Empty details that may be announced as “(준비중)”. Who the seller is never can: that must be entered. */
export const pendingKeys = ['support_phone', 'support_email', 'support_hours', 'closed_days', 'privacy_phone', 'privacy_email', 'card_payment'] as const;
export type PendingKey = (typeof pendingKeys)[number];
export const pendingLabel: Record<PendingKey, string> = { support_phone: '고객 문의 전화', support_email: '고객 문의 이메일', support_hours: '문의 응대 시간', closed_days: '휴무일 안내',
  privacy_phone: '개인정보 문의 전화', privacy_email: '개인정보 문의 이메일', card_payment: '카드·간편결제' };
export const pendingSeller = (value: unknown): PendingKey[] => (Array.isArray(value) ? pendingKeys.filter((key) => value.includes(key)) : []);
export const pendingText = (locale: string) => (locale === 'en' ? '(Coming soon)' : locale === 'ja' ? '（準備中）' : '(준비중)');

/** Required fields that are still unset, in form order. */
export const missingSeller = (values: SellerValues): SellerKey[] => sellerKeys.filter((key) => sellerFields[key].required && values[key] === null);
/**
 * What a shop needs before it opens, in form order: the one list for 판매자·고객지원, 판매 준비 and the dashboard. Besides the seller's
 * own details the privacy officer and one way to reach them, which the privacy policy prints.
 */
export const launchKeys = [...sellerKeys.filter((key) => sellerFields[key].required), 'privacy_officer', 'privacy_email'] as const satisfies readonly SellerKey[];
export const sellerGaps = (values: SellerValues): SellerKey[] => launchKeys.filter((key) => (key === 'privacy_email' ? values.privacy_email === null && values.privacy_phone === null : values[key] === null));

const checkDigit = (digits: string) => { const d = [...digits].map(Number), sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((total, weight, n) => total + d[n] * weight, 0) + Math.floor((d[8] * 5) / 10); return (10 - (sum % 10)) % 10 === d[9]; };
/** A value made for a test, or one that cannot be real: a test word, a reserved mail domain, zeros, a business number whose check digit is wrong. */
export function looksMade(key: SellerKey, value: string | null): boolean {
  if (value === null) return false;
  if (/TEST ONLY|테스트|시험용|합성|가상|예시|\bsample\b|\bdummy\b/iu.test(value)) return true;
  if (key === 'business_number') return /^000/.test(value) || !checkDigit(value.replace(/-/g, ''));
  if (emailKeys.includes(key)) return /@(.+\.)?(example\.(com|net|org)|[a-z0-9-]+\.(test|invalid|example))$/i.test(value);
  if (phoneKeys.includes(key)) return /^0[0-9]{1,3}-0{3,4}-/.test(value);
  return key === 'mail_order_number' && /^(TEST|제?0000)/i.test(value);
}

export type NameKey = 'business_name' | 'representative' | 'address';
export const nameKeys: readonly NameKey[] = ['business_name', 'representative', 'address'];
type Shown = 'ko' | 'en' | 'ja' | null;
/** Whose text the English and the Japanese pages print, in the order of sellerFor: Japanese, then English, then Korean. Null: nothing is printed. */
export function languageSources(values: SellerValues): { key: NameKey | LanguageKey; en: Shown; ja: Shown }[] {
  const pick = (ko: string | null, en: string | null, ja: string | null) => ({ en: en ? 'en' as const : ko ? 'ko' as const : null, ja: ja ? 'ja' as const : en ? 'en' as const : ko ? 'ko' as const : null });
  return [...nameKeys.map((key) => ({ key, ...pick(values[key], values[`${key}_en`], values[`${key}_ja`]) })), ...languageKeys.map((key) => { const [ko, en, ja] = languageParts(values[key]); return { key, ...pick(ko, en, ja) }; })];
}
export const hasAnySeller = (values: SellerValues) => sellerKeys.some((key) => values[key] !== null);
export const changedSeller = (a: SellerValues, b: SellerValues): SellerKey[] => sellerKeys.filter((key) => a[key] !== b[key]);

/** mailto: only for a valid address (the pattern allows no ?, &, spaces or colons, so nothing can be injected). */
export const mailtoHref = (email: string | null): string | null => (email && EMAIL.test(email) && chars(email) <= 254 ? `mailto:${email}` : null);
/** tel: digits only, for a valid Korean number. */
export const telHref = (phone: string | null): string | null => (phone && validPhone(phone) ? `tel:${phone.replace(/-/g, '')}` : null);

/**
 * For readers abroad: 02-000-0003 → +82 2-123-4567. Business numbers (15xx…) have no international form. 050x and 070 stay as they are
 * dialled in Korea: whether they can be reached from abroad is not confirmed, and +82 would say that they can.
 */
export const internationalPhone = (phone: string): string => (/^0(?!50|70)/.test(phone) ? `+82 ${phone.slice(1)}` : phone);

/** The values a page in one language shows: English pages use the English fields that are saved; Japanese pages the Japanese ones, then the English ones. Phone numbers are international. */
export function sellerFor(locale: string, values: SellerValues): SellerValues {
  const times = { support_hours: languageText(locale, values.support_hours), closed_days: languageText(locale, values.closed_days) };
  if (locale !== 'en' && locale !== 'ja') return { ...values, ...times };
  const own = (key: 'business_name' | 'representative' | 'address') => (locale === 'ja' ? values[`${key}_ja`] : null) ?? values[`${key}_en`] ?? values[key];
  return { ...values, ...times, business_name: own('business_name'), representative: own('representative'), address: own('address') };
}

/** What still keeps the seller details from being complete. Shown to the operator only. */
export type SellerReadiness = { ready: boolean; missing: SellerKey[] };
export const sellerReadiness = (values: SellerValues): SellerReadiness => { const missing = sellerGaps(values); return { ready: missing.length === 0, missing }; };

/** One save in the change history (public.studio_seller_history; operators only). */
export type SellerHistoryRow = { revision: number; saved_at: string; changed: SellerKey[]; before: Partial<SellerValues>; after: Partial<SellerValues> };
export function sellerHistory(data: unknown): SellerHistoryRow[] {
  if (!Array.isArray(data)) return [];
  const known = (key: unknown): key is SellerKey => (sellerKeys as readonly unknown[]).includes(key);
  return data.filter((row) => row && typeof row === 'object' && Array.isArray(row.changed)).map((row) => ({ revision: Number(row.revision), saved_at: String(row.saved_at),
    changed: row.changed.filter(known), before: row.before ?? {}, after: row.after ?? {} }));
}

/** Result of one Studio save (useActionState). values: what the form should show next (saved or as submitted). */
export type SellerSaveState =
  | { status: 'idle' }
  // updated_at: the stored instant read back after the save (null if it could not be read); never the browser clock.
  | { status: 'saved'; values: SellerValues; revision: number; changed: SellerKey[]; updated_at: string | null }
  | { status: 'unchanged'; values: SellerValues; revision: number }
  | { status: 'invalid'; values: SellerValues; errors: Partial<Record<SellerKey, string>> }
  | { status: 'error'; values: SellerValues; code: string };

/** The form's inputs (missing input → empty). Values are strings as typed; parseSeller normalizes them. */
export const sellerFormInput = (form: { get(name: string): unknown }) =>
  Object.fromEntries(sellerKeys.map((key) => [key, typeof form.get(key) === 'string' ? form.get(key) : ''])) as Record<SellerKey, string>;

/**
 * The Fair Trade Commission's page for one business (address and parameter as its developer guide gives them, read 2026-12-28).
 * It lists only mail-order businesses that have been reported, so without a saved report number there is no link: it would open
 * an empty result.
 */
export function businessCheckHref(values: Pick<SellerValues, 'business_number' | 'mail_order_number'>): string | null {
  const digits = (values.business_number ?? '').replace(/-/g, '');
  return values.mail_order_number && /^\d{10}$/.test(digits) ? `https://www.ftc.go.kr/bizCommPop.do?wrkr_no=${digits}` : null;
}

/** How far a report of changed business details has come. For the operator only (private.seller_filing, migration 30); visitors never see it. */
export const filingStates = { reported: '신고 완료', preparing: '변경신고 준비', processing: '변경신고 처리 중', accepted: '변경신고 완료', check: '추가 확인 필요' } as const;
export type FilingState = keyof typeof filingStates;
export type Filing = { status: FilingState; submitted_on: string | null; updated_at: string };
export const isFilingState = (value: unknown): value is FilingState => typeof value === 'string' && Object.hasOwn(filingStates, value);
