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
] as const;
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
  support_phone: { label: '고객 문의 전화', publicLabel: '전화', max: 13, required: true, hint: '국내 번호', example: '02-000-0000' },
  support_email: { label: '고객 문의 이메일', publicLabel: '이메일', max: 254, required: true, hint: '고객이 문의할 주소' },
  support_hours: { label: '문의 응대 시간 (선택)', publicLabel: '문의 시간', max: 200, required: false, hint: '적지 않으면 표시하지 않습니다' },
  confirmation_timing: { label: '입금 확인 시점 안내 (선택)', publicLabel: '입금 확인', max: 200, required: false, hint: '보장 시간이 아니라 안내 문구. 적지 않으면 표시하지 않습니다' },
};

export const emptySeller = (): SellerValues => Object.fromEntries(sellerKeys.map((key) => [key, null])) as SellerValues;

// Control characters and invisible formatting characters (zero-width, bidi overrides). Same set as SQL.
const forbidden = /[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/u;
const BUSINESS = /^[0-9]{3}-[0-9]{2}-[0-9]{5}$/;
const PHONE = /^(0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}|1[0-9]{3}-[0-9]{4})$/;
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63}$/;
const MAIL_ORDER = /^[0-9A-Za-z가-힣() .-]+$/u;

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
  if (d.startsWith('0') && (d.length === 10 || d.length === 11)) return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  return value;
}

/** Canonical stored form of one field, or null when empty. Does not validate. */
export function normalizeSellerField(key: SellerKey, raw: unknown): string | null {
  const text = cleanSellerText(raw);
  if (text === null) return null;
  if (key === 'business_number') return formatBusinessNumber(text);
  if (key === 'support_phone') return formatPhone(text);
  return text;
}

/** Why a canonical value is refused (Korean, for the form), or null when it is valid. Null values are valid (unset). */
export function sellerFieldError(key: SellerKey, value: string | null): string | null {
  if (value === null) return null;
  const field = sellerFields[key];
  if (forbidden.test(value)) return '보이지 않는 제어 문자는 넣을 수 없습니다.';
  if (chars(value) > field.max) return `${field.max}자 이내로 입력해 주세요.`;
  if (key === 'business_number' && !BUSINESS.test(value)) return '숫자 10자리로 입력해 주세요 (예: 000-00-00000).';
  if (key === 'support_phone' && !PHONE.test(value)) return '국내 전화번호 형식으로 입력해 주세요 (예: 02-000-0000, 010-0000-0000, 1500-0000).';
  if (key === 'support_email' && !EMAIL.test(value)) return '이메일 주소 형식이 올바르지 않습니다 (예: help@example.com).';
  if (key === 'mail_order_number' && (!/[0-9]/.test(value) || !MAIL_ORDER.test(value))) return '숫자를 포함해 한글·영문·숫자·하이픈·괄호·마침표로 입력해 주세요.';
  return null;
}

export type SellerParse = { ok: true; values: SellerValues } | { ok: false; values: SellerValues; errors: Partial<Record<SellerKey, string>> };

/** Normalize and validate every field (the form posts all ten; a missing input counts as empty). */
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

/** Required fields that are still unset, in form order. */
export const missingSeller = (values: SellerValues): SellerKey[] => sellerKeys.filter((key) => sellerFields[key].required && values[key] === null);
export const hasAnySeller = (values: SellerValues) => sellerKeys.some((key) => values[key] !== null);
export const changedSeller = (a: SellerValues, b: SellerValues): SellerKey[] => sellerKeys.filter((key) => a[key] !== b[key]);

/** mailto: only for a valid address (the pattern allows no ?, &, spaces or colons, so nothing can be injected). */
export const mailtoHref = (email: string | null): string | null => (email && EMAIL.test(email) && chars(email) <= 254 ? `mailto:${email}` : null);
/** tel: digits only, for a valid Korean number. */
export const telHref = (phone: string | null): string | null => (phone && PHONE.test(phone) ? `tel:${phone.replace(/-/g, '')}` : null);

/** Result of one Studio save (useActionState). values: what the form should show next (saved or as submitted). */
export type SellerSaveState =
  | { status: 'idle' }
  // updated_at: the stored instant read back after the save (null if it could not be read); never the browser clock.
  | { status: 'saved'; values: SellerValues; revision: number; changed: SellerKey[]; updated_at: string | null }
  | { status: 'unchanged'; values: SellerValues; revision: number }
  | { status: 'invalid'; values: SellerValues; errors: Partial<Record<SellerKey, string>> }
  | { status: 'error'; values: SellerValues; code: string };

/** The form's ten inputs (missing input → empty). Values are strings as typed; parseSeller normalizes them. */
export const sellerFormInput = (form: { get(name: string): unknown }) =>
  Object.fromEntries(sellerKeys.map((key) => [key, typeof form.get(key) === 'string' ? form.get(key) : ''])) as Record<SellerKey, string>;
