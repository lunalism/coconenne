'use server';

import { forbidden, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { safeStudioPath, studioBase, studioMfaPath, studioSecurityPath } from '@/lib/admin/paths';
import { requireCustomer, studioAccess } from '@/lib/auth/session';
import { seoul } from '@/lib/catalog';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { cleanLabel, sameLabel } from '@/lib/admin/labels';
import { createServiceClient } from '@/lib/supabase/service';

// Second factor for /studio. Nothing here logs codes, secrets, QR data or tokens.
// Server actions are reachable by POST from any page, so each one re-checks the
// grant in SQL; the database decides operator access (public.is_admin).

export type EnrollState = { factorId?: string; qr?: string; secret?: string; label?: string; error?: string };
export type VerifyState = { error?: string };

const failed = (error: unknown) => errorMessage(errorCode(error)) ?? errorMessage('CN_UNKNOWN')!;

/** Starts a TOTP enrolment inside the owner-set window (the window is enforced again at approval, in SQL). */
export async function startEnrollment(_previous: EnrollState, form: FormData): Promise<EnrollState> {
  const { supabase } = await requireCustomer(studioMfaPath);
  const access = await studioAccess(supabase);
  if (!access.granted) forbidden();
  // The owner-set window, or this session's single-use authorization to replace (migration 6) or to add a spare (migration 28).
  if (!access.enroll_open && !access.replacement?.can_enroll && !access.spare?.can_enroll) return { error: errorMessage('CN_ENROLL_CLOSED') };
  if ((access.approved_factors?.length ?? 0) >= 2) return { error: errorMessage('CN_MFA_FACTOR_LIMIT') };
  // The operator's own name for this authenticator, stored by Supabase as the factor's friendly_name.
  const label = cleanLabel(form.get('label'));
  if (!label) return { error: errorMessage('CN_LABEL_INVALID') };
  if ((access.factors ?? []).some((factor) => sameLabel(factor.label, label))) return { error: errorMessage('CN_LABEL_TAKEN') };
  const mfa = supabase.auth.mfa;
  // Abandoned enrolments leave unverified factors behind; clear them so the limit is not reached.
  const listed = await mfa.listFactors();
  for (const factor of listed.data?.all ?? []) {
    if (factor.factor_type === 'totp' && factor.status === 'unverified') await mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await mfa.enroll({
    factorType: 'totp', issuer: 'coconenne studio', friendlyName: label,
  });
  if (error || !data || data.type !== 'totp') {
    return { error: error?.code === 'insufficient_aal'
      ? '이미 인증 앱이 등록되어 있습니다. 먼저 2단계 인증을 마친 뒤 추가하세요.'
      : error?.code === 'mfa_factor_name_conflict' ? errorMessage('CN_LABEL_TAKEN')
      : '인증 앱 등록을 시작하지 못했습니다. 다시 시도해 주세요.' };
  }
  // supabase-js returns the SVG behind a raw data-URI prefix; re-encode it so it is a valid image URL.
  const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '');
  return { factorId: data.id, qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, secret: data.totp.secret, label };
}

/**
 * Verifies a 6-digit code. Order matters:
 *  1. public.studio_mfa_attempt (secret key only) counts the attempt for this verified user and
 *     session in its own committed RPC (row-locked upsert), so failures survive later errors and
 *     parallel submissions cannot outrun the limit. API roles cannot record or reset attempts;
 *  2. Supabase verifies the code (the session becomes aal2 with this factor);
 *  3. public.studio_mfa_register (secret key only) approves a new factor inside the window and
 *     registers this session. Without step 3 the database does not accept the aal2 session.
 */
export async function verifyCode(_previous: VerifyState, form: FormData): Promise<VerifyState> {
  const next = safeStudioPath(form.get('next'));
  const factorId = String(form.get('factorId') ?? '');
  const code = String(form.get('code') ?? '').replace(/\s+/g, '');
  const enrolling = form.get('mode') === 'enroll';
  if (!isUuid(factorId)) return { error: '인증 앱을 선택해 주세요.' };
  if (!/^\d{6}$/.test(code)) return { error: '인증 앱에 표시된 6자리 숫자를 입력해 주세요.' };

  const { supabase, viewer } = await requireCustomer(studioMfaPath);
  const access = await studioAccess(supabase);
  if (!access.granted) forbidden();
  if (enrolling ? !(access.enroll_open || access.replacement?.can_enroll || access.spare?.can_enroll) : !(access.approved_factors ?? []).includes(factorId)) {
    return { error: enrolling ? errorMessage('CN_ENROLL_CLOSED') : '확인할 수 없는 인증 앱입니다.' };
  }
  // The session id does not change when Supabase raises the session to aal2.
  const { data: verified } = await supabase.auth.getClaims();
  const sessionId = verified?.claims?.session_id;
  if (typeof sessionId !== 'string' || !isUuid(sessionId)) return { error: errorMessage('CN_MFA_SESSION_INVALID') };

  const service = createServiceClient();
  if (!service) return { error: errorMessage('CN_MFA_SESSION_INVALID') };
  const { data: gate, error: gateError } = await service.rpc('studio_mfa_attempt', { p_user: viewer.id, p_session: sessionId });
  if (gateError) return { error: failed(gateError) };
  const attempt = gate as { allowed: boolean; remaining?: number; retry_after?: string };
  if (!attempt.allowed) {
    return { error: `확인 시도 횟수를 넘었습니다. ${attempt.retry_after ? `${seoul(attempt.retry_after)} KST 이후` : '잠시 후'} 다시 시도해 주세요.` };
  }
  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (verifyError) {
    return { error: `코드가 맞지 않거나 만료되었습니다.${attempt.remaining !== undefined ? ` 남은 시도 ${attempt.remaining}회.` : ''}` };
  }
  const { error: registerError } = await service.rpc('studio_mfa_register', { p_user: viewer.id, p_session: sessionId, p_factor: factorId });
  if (registerError) {
    // The window closed between the page and the code: do not leave an authenticator behind that Studio never approved.
    if (enrolling) {
      const { data: now, error: unread } = await supabase.rpc('studio_access');
      if (!unread && now && !((now as { approved_factors?: string[] }).approved_factors ?? []).includes(factorId)) await supabase.auth.mfa.unenroll({ factorId });
    }
    return { error: failed(registerError) };
  }
  revalidatePath(studioBase, 'layout');
  redirect(enrolling && access.spare?.can_enroll ? `${studioSecurityPath}?spare=added` : next);
}
