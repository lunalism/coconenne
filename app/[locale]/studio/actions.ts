'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cleanLabel } from '@/lib/admin/labels';
import { productsReturnUrl, studioBase, studioOrderPath, studioPath, studioPaymentAccountsPath, studioNoticesPath, studioMfaPath, studioSecurityPath, studioSellerPath, studioLanguagesPath, studioHolidaysPath, studioPrivacyPath, studioReadinessPath } from '@/lib/admin/paths';
import { languageChangeRequest, languageErrorCode, type LanguageChangeState } from '@/lib/admin/languages';
import { finishClosure } from '@/lib/account/closure-server';
import { isReadinessKey, readinessStates } from '@/lib/admin/readiness';
import { refreshPublic } from '@/lib/cache/refresh';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { wonAmount } from '@/lib/commerce/readiness';
import { OPERATOR_NOTE_MAX, refundAmount, refundText, REJECTION_REASON_MAX, transferInstant } from '@/lib/commerce/refunds';
import {
  cleanNoticeBody, cleanNoticeNote, cleanNoticeTitle, isNoticeKind, noticeDraftErrors, noticeNoteError,
  type NoticeActivateState, type NoticeDraftState,
} from '@/lib/commerce/notices';
import { firstSellerKeys, secondSellerKeys, parseSeller, sellerFormInput, sellerKeys, type SellerKey, type SellerSaveState } from '@/lib/commerce/seller';
import { verifyStoredAsset } from '@/lib/admin/assets';
import { createServiceClient } from '@/lib/supabase/service';
import { deliverTransferNotice } from '@/lib/notify/operator';

/** The exact-order view for a lower-case UUID, otherwise the order list. */
const orderBack = (id: string, form?: FormData) =>
  form?.get('return') === 'order' && isUuid(id) && id === id.toLowerCase() ? studioOrderPath(id) : studioPath('orders');

// Server actions can be invoked by POST to any page with the action's id, so the
// /studio location protects nothing by itself. requireAdmin() is the server-side
// gate (grant + registered aal2 session, decided in SQL) and the SQL functions
// re-check it, so a forged action call without both changes nothing.

/**
 * Records a deposit the operator found in the bank account. The amount entered must equal the order
 * amount (checked again in SQL: CN_AMOUNT_MISMATCH); a repeated confirmation changes nothing.
 */
export async function confirmPayment(id: string, form: FormData) {
  const back = orderBack(id, form);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_ORDER_NOT_FOUND`);
  if (form.get('matched') !== 'on') redirect(`${back}?error=CN_MATCH_REQUIRED`);
  const amount = wonAmount(form.get('amount'));
  if (amount === null) redirect(`${back}?error=CN_AMOUNT_MISMATCH`);
  const { data, error } = await supabase.rpc('confirm_payment', { p_order: id, p_evidence_ref: String(form.get('evidence') ?? ''), p_amount_krw: amount });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  // 'expired' (migration 11): the deadline had passed without a customer notice, so the database cancelled the
  // order in this call instead of confirming it. A real deposit is then recorded as a deposit after cancellation.
  if (data === 'expired') redirect(`${studioOrderPath(id.toLowerCase())}?error=CN_ORDER_EXPIRED`);
  redirect(back === studioPath('orders') ? back : `${back}?saved=confirmed`);
}

// Migration 11 (DEC-061): operator decisions on unpaid and cancelled orders. Each re-checks full Studio
// authorization and the order state in SQL under the order row lock; repeats change nothing.
const orderDetail = (id: string) => {
  if (!isUuid(id) || id !== id.toLowerCase()) redirect(`${studioPath('orders')}?error=CN_ORDER_NOT_FOUND`);
  return studioOrderPath(id);
};

/** No deposit arrived (checked in the bank account): cancel an unpaid order, typically one held by a customer notice. */
export async function cancelUnpaid(id: string, form: FormData) {
  const back = orderDetail(id);
  const { supabase } = await requireAdmin(back);
  if (form.get('checked') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED`);
  const { error } = await supabase.rpc('studio_cancel_unpaid', { p_order: id, p_evidence_ref: String(form.get('evidence') ?? '') });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?saved=no_deposit`);
}

/** A deposit found for a cancelled order: reopen the order as paid, or record it as owed back. Never automatic. */
export async function recordLateDeposit(id: string, form: FormData) {
  const back = orderDetail(id);
  const { supabase } = await requireAdmin(back);
  if (form.get('matched') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED`);
  const resolution = form.get('resolution');
  if (resolution !== 'reinstate' && resolution !== 'refund') redirect(`${back}?error=CN_INVALID_STATUS`);
  const amount = wonAmount(form.get('amount'));
  if (amount === null || amount < 1) redirect(`${back}?error=CN_AMOUNT_MISMATCH`);
  const { data, error } = await supabase.rpc('studio_late_deposit', {
    p_order: id, p_amount_krw: amount, p_evidence_ref: String(form.get('evidence') ?? ''), p_resolution: resolution,
  });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?saved=${data === 'late_deposit_reinstated' ? 'reinstated' : 'refund_due'}`);
}

/** The refund transfer for a deposit recorded as owed was made. */
export async function markLateRefunded(id: string, form: FormData) {
  const back = orderDetail(id);
  const { supabase } = await requireAdmin(back);
  if (form.get('sent') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED`);
  const { error } = await supabase.rpc('studio_late_deposit_refunded', { p_order: id, p_evidence_ref: String(form.get('evidence') ?? '') });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?saved=refunded`);
}

/**
 * Operator retry of the order's “입금했습니다” Telegram notification. studio_notification_requeue re-checks
 * full Studio authorization in SQL and only re-queues a failed row or one whose attempt outcome is unknown
 * (lease passed); the server then claims and sends it once, awaited. A retry after an uncertain failure
 * may produce a second message. Payment is never confirmed here.
 */
export async function retryTransferNotice(id: string) {
  if (!isUuid(id) || id !== id.toLowerCase()) redirect(`${studioPath('orders')}?error=CN_ORDER_NOT_FOUND`);
  const back = studioOrderPath(id);
  const { supabase } = await requireAdmin(back);
  const { error } = await supabase.rpc('studio_notification_requeue', { p_order: id });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  const outcome = await deliverTransferNotice(id);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?notice=${outcome}`);
}

/** New price for new orders only; existing orders keep their price and payment snapshot. */
// Product actions return to the same list state (filters, open drawer, tab) through productsReturnUrl:
// only known list keys survive the `return` field, and the path is always /studio/products.
export async function setProductPrice(slug: string, form: FormData) {
  const { supabase } = await requireAdmin(studioPath('products'));
  const back = form.get('return');
  const price = wonAmount(form.get('price'));
  if (price === null) redirect(productsReturnUrl(back, { error: 'CN_PRICE_INVALID' }));
  const { error } = await supabase.rpc('studio_set_product_price', { p_slug: slug, p_price_krw: price });
  if (error) redirect(productsReturnUrl(back, { error: errorCode(error) }));
  refreshPublic('products');
  redirect(productsReturnUrl(back, { saved: 'price' }));
}

// Payment accounts (Studio → 설정 → 입금 계좌). Every function re-checks full Studio authorization in SQL.
async function accountCall(fn: string, args: Record<string, unknown>, done: string) {
  const back = studioPaymentAccountsPath;
  const { supabase } = await requireAdmin(back);
  const { error } = await supabase.rpc(fn, args);
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  refreshPublic();
  redirect(`${back}?saved=${done}`);
}

export async function savePaymentAccount(id: string | null, form: FormData) {
  if (id !== null && !isUuid(id)) redirect(`${studioPaymentAccountsPath}?error=CN_ACCOUNT_NOT_FOUND`);
  await accountCall('studio_payment_account_save', {
    p_id: id, p_bank: String(form.get('bank') ?? ''), p_number: String(form.get('number') ?? ''), p_holder: String(form.get('holder') ?? ''),
  }, id ? 'updated' : 'created');
}

export async function setPaymentAccountStatus(id: string, status: 'inactive' | 'active' | 'archived') {
  if (!isUuid(id)) redirect(`${studioPaymentAccountsPath}?error=CN_ACCOUNT_NOT_FOUND`);
  await accountCall('studio_payment_account_set_status', { p_id: id, p_status: status }, status);
}

export async function movePaymentAccount(id: string, offset: -1 | 1) {
  if (!isUuid(id)) redirect(`${studioPaymentAccountsPath}?error=CN_ACCOUNT_NOT_FOUND`);
  await accountCall('studio_payment_account_move', { p_id: id, p_offset: offset }, 'moved');
}

export async function deletePaymentAccount(id: string) {
  if (!isUuid(id)) redirect(`${studioPaymentAccountsPath}?error=CN_ACCOUNT_NOT_FOUND`);
  await accountCall('studio_payment_account_delete', { p_id: id }, 'deleted');
}

export async function setProductStatus(slug: string, status: 'draft' | 'published' | 'archived', form?: FormData) {
  const { supabase } = await requireAdmin(studioPath('products'));
  const back = form?.get('return');
  const { error } = await supabase.rpc('set_product_status', { p_slug: slug, p_status: status });
  if (error) redirect(productsReturnUrl(back, { error: errorCode(error) }));
  revalidatePath(studioBase, 'layout');
  redirect(productsReturnUrl(back, { saved: 'status' }));
}

/**
 * Streams the stored private object through SHA-256 (constant memory, no file
 * bytes in the response) and records the result with the secret key, since
 * asset_verifications has no API write privilege. Publishing requires the
 * latest verification of the current asset version to pass.
 */
export async function verifyAsset(assetId: string, form?: FormData) {
  const { supabase, viewer } = await requireAdmin(studioPath('products'));
  const back = form?.get('return');
  if (!isUuid(assetId)) redirect(productsReturnUrl(back, { error: 'CN_PRODUCT_NOT_FOUND' }));
  const result = await verifyStoredAsset(supabase, viewer.id, assetId);
  revalidatePath(studioBase, 'layout');
  redirect(productsReturnUrl(back, result.ok ? { saved: 'verify' } : { error: result.code }));
}

/**
 * Renames one of the operator's own approved authenticators. The factor is identified by its id
 * (never by position or time); public.studio_factor_rename re-checks full studio authentication
 * (is_admin: grant + registered aal2 session) and that the factor belongs to this user. Only the
 * display label changes: no factor, secret or session is touched.
 */
export async function renameFactor(factorId: string, form: FormData) {
  const back = studioSecurityPath;
  const { supabase } = await requireAdmin(back);
  if (!isUuid(factorId)) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  const label = cleanLabel(form.get('label'));
  if (!label) redirect(`${back}?error=CN_LABEL_INVALID`);
  const { error } = await supabase.rpc('studio_factor_rename', { p_factor: factorId, p_label: label });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?renamed=1`);
}

// ---------------------------------------------------------------------------
// Authenticator replacement (migration 6, DEC-048). Order and checks:
//  1. the operator's code for the authenticator they KEEP is counted (studio_mfa_attempt, secret key)
//     and verified by Supabase, so this session is freshly upgraded with the kept factor;
//  2. studio_replacement_begin (secret key) binds a 15-minute replacement to this session;
//  3. studio_replacement_revoke ends this app's approval of the replaced factor (SQL keeps the kept one);
//  4. Supabase removes the replaced factor (mfa.unenroll; aal2 needed), and studio_replacement_removed
//     confirms in SQL that it is gone. Then /studio/mfa may approve ONE new factor in this session.
// Every step is retry-safe; a failure after step 3 leaves the old factor unable to open the studio.
// No codes, secrets or tokens are logged or stored.
// ---------------------------------------------------------------------------

async function advanceReplacement(supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'], id: string, target: string) {
  const { data: stage, error } = await supabase.rpc('studio_replacement_revoke', { p_id: id });
  if (error) return errorCode(error);
  if (stage === 'revoked') {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: target });
    // Already gone counts as removed; the database checks auth.mfa_factors itself.
    if (unenrollError && unenrollError.code !== 'mfa_factor_not_found') return 'CN_REPLACE_UNENROLL_FAILED';
    const { error: removedError } = await supabase.rpc('studio_replacement_removed', { p_id: id });
    if (removedError) return errorCode(removedError);
  }
  return null;
}

/**
 * A fresh code from an approved authenticator, in this session: counted first (studio_mfa_attempt, secret key), then verified by
 * Supabase. Shared by a replacement and by adding a spare; a signed-in session alone is never enough for either.
 */
async function proveFactor(supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'], user: string, factorId: string, form: FormData) {
  const code = String(form.get('code') ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return { problem: 'CN_MFA_CODE_FORMAT', retry: true };
  const { data: verified } = await supabase.auth.getClaims();
  const sessionId = verified?.claims?.session_id;
  const service = createServiceClient();
  if (typeof sessionId !== 'string' || !isUuid(sessionId) || !service) return { problem: 'CN_MFA_SESSION_INVALID', retry: false };
  const { data: gate, error: gateError } = await service.rpc('studio_mfa_attempt', { p_user: user, p_session: sessionId });
  if (gateError) return { problem: errorCode(gateError), retry: false };
  if (!(gate as { allowed: boolean }).allowed) return { problem: 'CN_MFA_LOCKED', retry: false };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  return error ? { problem: 'CN_MFA_CODE_WRONG', retry: true } : { service, sessionId };
}

/**
 * Studio → 설정 → 보안 → 예비 인증 앱 추가 (migration 28): the code of the one authenticator in use opens a 10-minute window for
 * exactly one more, in this session only. The authenticator in use is never revoked or removed here.
 */
export async function beginSpare(form: FormData) {
  const back = studioSecurityPath;
  const { supabase, viewer, access } = await requireAdmin(back);
  const approved = access.approved_factors ?? [];
  if (approved.length !== 1) redirect(`${back}?error=${approved.length ? 'CN_MFA_FACTOR_LIMIT' : 'CN_MFA_FACTOR_INVALID'}`);
  if (access.replacement) redirect(`${back}?error=CN_REPLACE_OPEN`);
  if (access.spare) redirect(`${back}?error=CN_SPARE_OPEN`);
  const proof = await proveFactor(supabase, viewer.id, approved[0], form);
  if ('problem' in proof) redirect(`${back}?error=${proof.problem}${proof.retry ? '&spare=1' : ''}`);
  const { error } = await proof.service.rpc('studio_spare_begin', { p_user: viewer.id, p_session: proof.sessionId, p_factor: approved[0] });
  if (error) {
    // Verifying upgraded the session again; keep it registered under the authenticator in use.
    await proof.service.rpc('studio_mfa_register', { p_user: viewer.id, p_session: proof.sessionId, p_factor: approved[0] });
    redirect(`${back}?error=${errorCode(error)}`);
  }
  revalidatePath(studioBase, 'layout');
  redirect(`${studioMfaPath}?add=1&next=${encodeURIComponent(back)}`);
}

export async function cancelSpare(id: string) {
  const back = studioSecurityPath;
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_SPARE_NOT_FOUND`);
  const { error } = await supabase.rpc('studio_spare_cancel', { p_id: id });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  // An enrolment that was started but never confirmed; confirmed authenticators are not touched.
  const { data } = await supabase.auth.mfa.listFactors();
  for (const factor of data?.all ?? []) if (factor.factor_type === 'totp' && factor.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: factor.id });
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?spare=cancelled`);
}

export async function beginReplacement(targetId: string, form: FormData) {
  const back = studioSecurityPath;
  const { supabase, viewer, access } = await requireAdmin(back);
  const approved = access.approved_factors ?? [];
  // Only one of this operator's two approved factors; the other one is kept. Never the last factor.
  if (!isUuid(targetId) || !approved.includes(targetId) || approved.length !== 2) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  if (access.replacement) redirect(`${back}?error=CN_REPLACE_OPEN`);
  const retained = approved.find((id) => id !== targetId)!;
  const proof = await proveFactor(supabase, viewer.id, retained, form);
  if ('problem' in proof) redirect(`${back}?error=${proof.problem}${proof.retry ? `&replace=${targetId}` : ''}`);
  const { service, sessionId } = proof;
  const { data: id, error: beginError } = await service.rpc('studio_replacement_begin', {
    p_user: viewer.id, p_session: sessionId, p_retained: retained, p_target: targetId,
  });
  if (beginError) {
    // The session is now upgraded with the kept factor; register it under that (approved) factor so it stays a studio session.
    await service.rpc('studio_mfa_register', { p_user: viewer.id, p_session: sessionId, p_factor: retained });
    redirect(`${back}?error=${errorCode(beginError)}`);
  }
  const problem = await advanceReplacement(supabase, String(id), targetId);
  revalidatePath(studioBase, 'layout');
  redirect(problem ? `${back}?error=${problem}` : back);
}

export async function retryReplacement(id: string) {
  const back = studioSecurityPath;
  const { supabase, access } = await requireAdmin(back);
  const open = access.replacement;
  if (!open || open.id !== id) redirect(`${back}?error=CN_REPLACE_NOT_FOUND`);
  const problem = await advanceReplacement(supabase, open.id, open.target);
  revalidatePath(studioBase, 'layout');
  redirect(problem ? `${back}?error=${problem}` : back);
}

export async function cancelReplacement(id: string) {
  const back = studioSecurityPath;
  const { supabase } = await requireAdmin(back);
  if (!isUuid(id)) redirect(`${back}?error=CN_REPLACE_NOT_FOUND`);
  const { error } = await supabase.rpc('studio_replacement_cancel', { p_id: id });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}

/** Removes from Supabase Auth a factor whose studio approval was already revoked; only ids the database lists. */
export async function removeRevokedFactor(factorId: string) {
  const back = studioSecurityPath;
  const { supabase, access } = await requireAdmin(back);
  if (!(access.revoked_factors ?? []).some((factor) => factor.id === factorId)) redirect(`${back}?error=CN_MFA_FACTOR_INVALID`);
  const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
  if (unenrollError && unenrollError.code !== 'mfa_factor_not_found') redirect(`${back}?error=CN_REPLACE_UNENROLL_FAILED`);
  const { error } = await supabase.rpc('studio_revoked_factor_removed', { p_factor: factorId });
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(back);
}

/**
 * Studio → 설정 → 판매자·고객지원: “공개 정보 저장”. Full Studio authorization here and again in SQL
 * (public.studio_seller_settings_save). All ten fields are saved together and become public at once; the
 * revision guards against overwriting a save made elsewhere since the form was loaded. Values are never
 * logged; the audit row (SQL) lists changed field names only. Products, notices, prices and accounts are
 * not touched.
 */
export async function saveSellerSettings(_previous: SellerSaveState, form: FormData): Promise<SellerSaveState> {
  const { supabase } = await requireAdmin(studioSellerPath);
  const parsed = parseSeller(sellerFormInput(form));
  if (!parsed.ok) return { status: 'invalid', values: parsed.values, errors: parsed.errors };
  const revision = Number(form.get('revision'));
  if (!Number.isInteger(revision) || revision < 0) return { status: 'error', values: parsed.values, code: 'CN_SELLER_FIELDS' };
  let { data, error } = await supabase.rpc('studio_seller_settings_save', { p_values: parsed.values, p_revision: revision });
  // A database before migration 30 (or 18) knows fewer fields. Save those it knows when nothing else was entered.
  for (const known of [secondSellerKeys, firstSellerKeys]) {
    if (!error || errorCode(error) !== 'CN_SELLER_FIELDS' || !sellerKeys.every((key) => known.includes(key) || parsed.values[key] === null)) break;
    ({ data, error } = await supabase.rpc('studio_seller_settings_save', {
      p_values: Object.fromEntries(known.map((key) => [key, parsed.values[key]])), p_revision: revision }));
  }
  if (error) return { status: 'error', values: parsed.values, code: errorCode(error) };
  const result = data as { revision: number; changed: string[] };
  const changed = result.changed.filter((key): key is SellerKey => (sellerKeys as readonly string[]).includes(key));
  if (changed.length === 0) return { status: 'unchanged', values: parsed.values, revision: result.revision };
  refreshPublic('seller');
  // The save returns no time (migration 9 is applied and unchanged): read the stored instant back, and use it only
  // when it belongs to this revision (another save may have followed).
  const { data: stored } = await supabase.rpc('studio_seller_settings');
  const row = stored as { revision?: unknown; updated_at?: unknown } | null;
  const updated_at = row && Number(row.revision) === result.revision && typeof row.updated_at === 'string' ? row.updated_at : null;
  return { status: 'saved', values: parsed.values, revision: result.revision, changed, updated_at };
}

const sha256Pattern = /^[0-9a-f]{64}$/;

/**
 * Studio → 설정 → 구매·다운로드 안내: save a draft (create, or replace a draft whose text hash the form was loaded
 * with). Full Studio authorization here and in SQL (public.studio_consent_draft_save). Drafts are never shown to
 * customers or accepted; nothing is activated, published or priced here.
 */
export async function saveNoticeDraft(previous: NoticeDraftState, form: FormData): Promise<NoticeDraftState> {
  const { supabase } = await requireAdmin(studioNoticesPath);
  const kind = form.get('kind');
  const expected = String(form.get('expected') ?? '');
  if (!isNoticeKind(kind) || (expected && !sha256Pattern.test(expected))) return { status: 'error', code: 'CN_CONSENT_FIELDS' };
  const draft = { id: String(form.get('id') ?? '').trim(), kind, title: cleanNoticeTitle(form.get('title')), body: cleanNoticeBody(form.get('body')) };
  const errors = noticeDraftErrors(draft);
  if (Object.keys(errors).length > 0) return { status: 'invalid', errors };
  const { data, error } = await supabase.rpc('studio_consent_draft_save', {
    p_id: draft.id, p_kind: draft.kind, p_title: draft.title, p_body: draft.body, p_expected_sha256: expected || null,
  });
  if (error) {
    // The saving before this one got no answer: show the operator what is stored now. Any other conflict keeps the page as it was read.
    if (previous?.status === 'error' && previous.code === 'CN_CONSENT_UNANSWERED') revalidatePath(studioNoticesPath);
    return { status: 'error', code: errorCode(error) };
  }
  const result = data as { id: string; body_sha256: string; changed: boolean };
  revalidatePath(studioNoticesPath);
  return { status: 'saved', id: result.id, sha: result.body_sha256, changed: result.changed };
}

/** Delete a draft (never an active or retired version), guarded by the text hash the page showed. */
export async function deleteNoticeDraft(_previous: NoticeDraftState, form: FormData): Promise<NoticeDraftState> {
  const { supabase } = await requireAdmin(studioNoticesPath);
  const id = String(form.get('id') ?? '');
  const expected = String(form.get('expected') ?? '');
  if (!sha256Pattern.test(expected)) return { status: 'error', code: 'CN_CONSENT_FIELDS' };
  const { error } = await supabase.rpc('studio_consent_draft_delete', { p_id: id, p_expected_sha256: expected });
  if (error) return { status: 'error', code: errorCode(error) };
  revalidatePath(studioNoticesPath);
  return { status: 'saved', id, sha: expected, changed: true };
}

/**
 * Activate a draft: a separate, explicit action. Needs the exact text hash the operator reviewed, the version they
 * saw active (retired in the same transaction), an approval note and the review confirmation. From then on new
 * orders (purchase) or downloads (download) record this version; earlier records keep theirs. Does not publish
 * products or change prices or accounts.
 */
export async function activateNotice(_previous: NoticeActivateState, form: FormData): Promise<NoticeActivateState> {
  const { supabase } = await requireAdmin(studioNoticesPath);
  const id = String(form.get('id') ?? '');
  const sha = String(form.get('sha') ?? '');
  const active = String(form.get('active') ?? '');
  if (!sha256Pattern.test(sha)) return { status: 'error', code: 'CN_CONSENT_FIELDS' };
  if (form.get('reviewed') !== 'on') return { status: 'invalid', error: '미리보기의 문구를 검토하고 승인했다는 확인란을 선택해 주세요. 아무것도 활성화되지 않았습니다.' };
  const note = cleanNoticeNote(form.get('note'));
  const noteError = noticeNoteError(note);
  if (noteError) return { status: 'invalid', error: `${noteError} 아무것도 활성화되지 않았습니다.` };
  const { data, error } = await supabase.rpc('studio_consent_activate', {
    p_id: id, p_expected_sha256: sha, p_expected_active: active || null, p_approval_note: note,
  });
  if (error) return { status: 'error', code: errorCode(error) };
  const result = data as { id: string; retired: string | null };
  refreshPublic();
  return { status: 'activated', id: result.id, retired: result.retired };
}

/**
 * Studio → 설정 → 언어 관리 (DEC-086): publish or unpublish one storefront language after the page's explicit
 * confirmation. Full Studio authorization here and in SQL (public.studio_storefront_locale_set: grant + registered
 * aal2 session, row lock, revision check, audit row). Korean is refused before the database is called and by the
 * database itself. On a change, updateTag expires the cached publication read, so every page rendered after this
 * action sees the new state (the proxy reads it fresh for /en and /ja anyway). Nothing else changes: products,
 * prices, orders, downloads and libraries are independent of language publication.
 */
export async function setLanguagePublication(_previous: LanguageChangeState, form: FormData): Promise<LanguageChangeState> {
  const { supabase } = await requireAdmin(studioLanguagesPath);
  const request = languageChangeRequest(form);
  if (!request.ok) return { status: 'error', code: request.code };
  const { data, error } = await supabase.rpc('studio_storefront_locale_set', {
    p_locale: request.locale, p_published: request.published, p_revision: request.revision,
  });
  if (error) return { status: 'error', code: languageErrorCode(error), locale: request.locale };
  const result = data as { published?: unknown; changed?: unknown };
  const published = result?.published === true;
  if (result?.changed !== true) return { status: 'unchanged', locale: request.locale, published };
  refreshPublic('languages');
  return { status: 'changed', locale: request.locale, published };
}

// Refund management (migration 16, DEC-097). Each action re-runs requireAdmin() (grant + registered aal2 session) and
// a studio_refund_* function that re-checks it in SQL, locks the order then the request, and allows only the next
// state. Repeats return the current state; a conflicting decision is refused (CN_REFUND_STATE). No money moves here:
// “송금 완료 기록” records a transfer the operator already made in the bank.
const refundBack = (order: string) => {
  if (!isUuid(order) || order !== order.toLowerCase()) redirect(`${studioPath('refunds')}?error=CN_ORDER_NOT_FOUND`);
  return studioOrderPath(order);
};
const refundDone = (back: string, saved: string): never => {
  revalidatePath(studioBase, 'layout');
  redirect(`${back}?saved=${saved}#refund`);
};
const refundNote = (form: FormData, back: string) => {
  const note = refundText(form.get('note'), OPERATOR_NOTE_MAX);
  if (note === 'invalid') redirect(`${back}?error=CN_REFUND_NOTE_INVALID#refund`);
  return note;
};

export async function refundBeginReview(order: string, refund: string) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  const { error } = await supabase.rpc('studio_refund_begin_review', { p_refund: refund, p_note: null });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_reviewing');
}

export async function refundApprove(order: string, refund: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  if (form.get('checked') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED#refund`);
  const note = refundNote(form, back);
  const { error } = await supabase.rpc('studio_refund_approve', { p_refund: refund, p_note: note });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_approved');
}

export async function refundReject(order: string, refund: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  if (form.get('checked') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED#refund`);
  const reason = refundText(form.get('reason'), REJECTION_REASON_MAX);
  if (reason === null || reason === 'invalid') redirect(`${back}?error=CN_REJECTION_REASON_REQUIRED#refund`);
  const note = refundNote(form, back);
  const { error } = await supabase.rpc('studio_refund_reject', { p_refund: refund, p_reason: reason, p_note: note });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_rejected');
}

export async function refundComplete(order: string, refund: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  if (form.get('confirmed') !== 'on') redirect(`${back}?error=CN_TRANSFER_CONFIRM_REQUIRED#refund`);
  const amount = refundAmount(form.get('amount'));
  if (amount === null) redirect(`${back}?error=CN_REFUND_AMOUNT_MISMATCH#refund`);
  const at = transferInstant(form.get('transferred_at'));
  if (at === null) redirect(`${back}?error=CN_TRANSFER_TIME_INVALID#refund`);
  const evidence = refundText(form.get('evidence'), 200);
  if (evidence === null || evidence === 'invalid') redirect(`${back}?error=CN_EVIDENCE_REQUIRED#refund`);
  const note = refundNote(form, back);
  const { data, error } = await supabase.rpc('studio_refund_complete', {
    p_refund: refund, p_amount_krw: amount, p_transferred_at: at, p_evidence_ref: evidence, p_confirmed: true, p_note: note,
  });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, data === 'already_completed' ? 'paid_refund_already_completed' : 'paid_refund_completed');
}

export async function refundAddNote(order: string, refund: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  const note = refundNote(form, back);
  if (note === null) redirect(`${back}?error=CN_REFUND_NOTE_INVALID#refund`);
  const { error } = await supabase.rpc('studio_refund_note', { p_refund: refund, p_note: note });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_note');
}

/** Why an open request is not finished yet (internal). Empty text clears it; the deadline never moves. */
export async function refundHold(order: string, refund: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (!isUuid(refund)) redirect(`${back}?error=CN_REFUND_NOT_FOUND#refund`);
  const reason = refundText(form.get('hold'), 500);
  if (reason === 'invalid') redirect(`${back}?error=CN_REFUND_NOTE_INVALID#refund`);
  const { error } = await supabase.rpc('studio_refund_hold', { p_refund: refund, p_reason: reason });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_hold');
}

/** A refund asked for by message after the customer's account was closed (they can no longer press the button). */
export async function refundOpenClosed(order: string, form: FormData) {
  const back = refundBack(order);
  const { supabase } = await requireAdmin(back);
  if (form.get('checked') !== 'on') redirect(`${back}?error=CN_CHECK_REQUIRED#refund`);
  const at = transferInstant(form.get('received_at'));
  if (at === null) redirect(`${back}?error=CN_RECEIVED_TIME_INVALID#refund`);
  const note = refundText(form.get('note'), 500);
  if (note === 'invalid') redirect(`${back}?error=CN_REFUND_NOTE_INVALID#refund`);
  const { error } = await supabase.rpc('studio_refund_open_closed', { p_order: order, p_reason: String(form.get('reason') ?? ''), p_received_at: at, p_note: note });
  if (error) redirect(`${back}?error=${errorCode(error)}#refund`);
  refundDone(back, 'paid_refund_opened');
}

// Studio → 설정 → 영업일, 개인정보·탈퇴, 판매 준비 (migrations 19–21). Same gate as everything above. None of these deletes
// personal data: the check only counts, and destruction has no function an operator session can call.
const settingsDone = (path: string, error: unknown, saved: string): never => {
  if (error) redirect(`${path}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${path}?saved=${saved}`);
};
const field = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export async function addHoliday(form: FormData) {
  const { supabase } = await requireAdmin(studioHolidaysPath);
  const day = field(form, 'day');
  if (!isDay(day)) redirect(`${studioHolidaysPath}?error=CN_HOLIDAY_INVALID`);
  const { error } = await supabase.rpc('studio_holiday_add', { p_day: day, p_name: field(form, 'name'), p_kind: field(form, 'kind') });
  settingsDone(studioHolidaysPath, error, 'added');
}
export async function removeHoliday(day: string) {
  const { supabase } = await requireAdmin(studioHolidaysPath);
  if (!isDay(day)) redirect(`${studioHolidaysPath}?error=CN_HOLIDAY_INVALID`);
  const { error } = await supabase.rpc('studio_holiday_remove', { p_day: day });
  settingsDone(studioHolidaysPath, error, 'removed');
}
export async function confirmHolidayYear(year: number, form: FormData) {
  const { supabase } = await requireAdmin(studioHolidaysPath);
  if (form.get('checked') !== 'on') redirect(`${studioHolidaysPath}?error=CN_CHECK_REQUIRED`);
  const { error } = await supabase.rpc('studio_holiday_year_confirm', { p_year: Number(year), p_source: field(form, 'source') });
  settingsDone(studioHolidaysPath, error, 'confirmed');
}

export async function checkRetention() {
  const { supabase } = await requireAdmin(studioPrivacyPath);
  const { error } = await supabase.rpc('studio_retention_check');
  settingsDone(studioPrivacyPath, error, 'checked');
}
export async function holdRetention(form: FormData) {
  const { supabase } = await requireAdmin(studioPrivacyPath);
  const { error } = await supabase.rpc('studio_retention_hold', { p_order_number: field(form, 'order'), p_reason: field(form, 'reason') });
  settingsDone(studioPrivacyPath, error, 'held');
}
export async function releaseRetention(hold: string) {
  const { supabase } = await requireAdmin(studioPrivacyPath);
  if (!isUuid(hold)) redirect(`${studioPrivacyPath}?error=CN_HOLD_INVALID`);
  const { error } = await supabase.rpc('studio_retention_release', { p_hold: hold });
  settingsDone(studioPrivacyPath, error, 'released');
}
/** Retries the second step of a closure whose access already ended. Refused on Previews (finishClosure). */
export async function finishClosureNow(closure: string) {
  const { supabase } = await requireAdmin(studioPrivacyPath);
  if (!isUuid(closure)) redirect(`${studioPrivacyPath}?error=CN_ACCOUNT_NOT_CLOSED`);
  const { data, error } = await supabase.rpc('studio_closure_user', { p_closure: closure });
  if (error || typeof data !== 'string') redirect(`${studioPrivacyPath}?error=${errorCode(error)}`);
  if (!await finishClosure(data)) redirect(`${studioPrivacyPath}?error=CN_CLOSURE_REMOVE_FAILED`);
  settingsDone(studioPrivacyPath, null, 'finished');
}

export async function setReadiness(key: string, form: FormData) {
  const { supabase } = await requireAdmin(studioReadinessPath);
  const state = field(form, 'state');
  if (!isReadinessKey(key) || !(state in readinessStates)) redirect(`${studioReadinessPath}?error=CN_READINESS_INVALID`);
  const { error } = await supabase.rpc('studio_readiness_set', { p_key: key, p_state: state, p_note: field(form, 'note') || null });
  settingsDone(studioReadinessPath, error, 'updated');
}
