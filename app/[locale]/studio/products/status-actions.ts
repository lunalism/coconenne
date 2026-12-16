'use server';

// Studio → 상품 list: status and workbook-language changes for selected products (DEC-072). Each call is
// re-authorized here (adminForAction: grant + aal2 session registered by this app) and again inside the database
// function (private.require_admin). The input is only a list of slugs and a value; nothing about a product is
// trusted from the browser. Answers carry per-product outcomes, so a lost answer can be retried safely: the database
// reports 'already' for products that changed the first time.
import { revalidatePath } from 'next/cache';
import { revalidateCatalog } from '@/lib/seo/catalog';
import { adminForAction } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';

export type StatusOutcome = { slug: string; outcome: 'changed' | 'already' | 'blocked' | 'not_found'; code: string | null; from_status: string | null };
export type LanguageOutcome = { slug: string; outcome: 'changed' | 'already' | 'not_workbook' | 'not_found'; previous: string | null };
/**
 * A refusal. `uncertain` is set when the database call failed without a known reason (a lost or broken answer):
 * the change may or may not have been made, so the browser shows "결과 확인 필요" and offers a safe resend.
 * Every other refusal is known to have changed nothing.
 */
type Refusal = { ok: false; code: string; message: string; uncertain?: true };

const SLUG = /^[a-z0-9-]{1,63}$/;
const refuse = (code: string): Refusal => code === 'CN_UNKNOWN'
  ? { ok: false, code: 'CN_UNCERTAIN', message: errorMessage('CN_UNCERTAIN')!, uncertain: true }
  : { ok: false, code, message: errorMessage(code) ?? '처리하지 못했습니다.' };
/** 1–300 distinct, well-formed slugs, or null. */
const slugList = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length >= 1 && value.length <= 300 && value.every((slug) => typeof slug === 'string' && SLUG.test(slug))
    && new Set(value).size === value.length ? value as string[] : null;

export async function setProductsStatus(slugs: unknown, status: unknown): Promise<{ ok: true; rows: StatusOutcome[] } | Refusal> {
  const gate = await adminForAction();
  if (!gate.ok) return refuse(gate.code);
  const list = slugList(slugs);
  if (!list) return refuse('CN_BATCH_INVALID');
  if (status !== 'draft' && status !== 'published' && status !== 'archived') return refuse('CN_INVALID_STATUS');
  const { data, error } = await gate.supabase.rpc('studio_set_products_status', { p_slugs: list, p_status: status });
  if (error) return refuse(errorCode(error));
  // The storefront lists and product pages read status; Studio lists too.
  revalidateCatalog();
  return { ok: true, rows: (data ?? []) as StatusOutcome[] };
}

export async function setProductsLanguage(slugs: unknown, field: unknown, code: unknown): Promise<{ ok: true; rows: LanguageOutcome[] } | Refusal> {
  const gate = await adminForAction();
  if (!gate.ok) return refuse(gate.code);
  const list = slugList(slugs);
  if (!list) return refuse('CN_BATCH_INVALID');
  if ((field !== 'target' && field !== 'explanation') || (code !== null && (typeof code !== 'string' || !/^[a-z]{2,3}$/.test(code)))) return refuse('CN_LANGUAGE_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_set_product_language', { p_slugs: list, p_field: field, p_code: code });
  if (error) return refuse(errorCode(error));
  revalidatePath('/studio', 'layout');
  return { ok: true, rows: (data ?? []) as LanguageOutcome[] };
}
