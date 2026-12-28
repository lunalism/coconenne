'use client';

import { Button, Radio, TextInput } from '@mantine/core';
import Link from 'next/link';
import { useActionState } from 'react';
import { startEnrollment, verifyCode, type EnrollState, type VerifyState } from '@/app/[locale]/studio/mfa/actions';
import { LABEL_MAX } from '@/lib/admin/labels';
import s from '@/app/site.module.css';

type Factor = { id: string; name: string; approvedAt: string };

/**
 * Enrolment (name, then QR code + manual key, then the first code) or a code prompt
 * for an approved factor. Factors are chosen by id; the label is display text only.
 * The QR code and key exist only in this page's memory while enrolling; nothing is
 * stored in the browser or logged.
 */
export function StudioMfa({ mode, factors, next, enrollUntil, adding, replacing = false, back }: {
  mode: 'enroll' | 'challenge'; factors: Factor[]; next: string; enrollUntil: string | null; adding: boolean; replacing?: boolean; back?: string;
}) {
  const [enrolment, startAction, starting] = useActionState<EnrollState, FormData>(startEnrollment, {});
  const [verification, verifyAction, verifying] = useActionState<VerifyState, FormData>(verifyCode, {});

  const codeField = <TextInput name="code" label="인증 앱의 6자리 코드" required inputMode="numeric" autoComplete="one-time-code"
    pattern="[0-9]{6}" maxLength={6} disabled={verifying} />;
  const leave = back && <p className={s.mfaHint}><Link href={back}>등록하지 않고 보안 설정으로 돌아가기</Link></p>;
  const error = verification.error && <p className={s.loginError} role="alert">{verification.error}</p>;

  if (mode === 'challenge') {
    return <form action={verifyAction} className={s.mfaForm} aria-busy={verifying || undefined}>
      <input type="hidden" name="mode" value="challenge" />
      <input type="hidden" name="next" value={next} />
      {factors.length === 1 ? <>
        <input type="hidden" name="factorId" value={factors[0].id} />
        <p><strong>{factors[0].name}</strong>에 표시된 코드를 입력하세요.</p>
      </> : <Radio.Group name="factorId" label="사용할 인증 앱" required defaultValue={factors[0]?.id}>
        {factors.map((factor) => <Radio key={factor.id} value={factor.id} label={factor.name}
          description={`등록 ${factor.approvedAt} KST`} mt={10} />)}
      </Radio.Group>}
      {codeField}
      {error}
      <Button type="submit" fullWidth loading={verifying}>확인</Button>
    </form>;
  }

  if (!enrolment.factorId) {
    return <form action={startAction} className={s.mfaForm} aria-busy={starting || undefined}>
      <p>{replacing ? '교체할 새 인증 앱을 등록합니다. 한 개만 등록할 수 있습니다.' : adding ? '예비 인증 앱을 등록합니다.' : '인증 앱(Microsoft Authenticator, Google Authenticator 등)을 등록합니다.'}
        {enrollUntil && (replacing ? ` ${enrollUntil} KST까지 마쳐 주세요.` : ` 등록 기간: ${enrollUntil} KST까지.`)}</p>
      <TextInput name="label" label="인증 앱 이름" required maxLength={LABEL_MAX} autoComplete="off" disabled={starting}
        description="여러 기기를 구분할 수 있게 적어 주세요. 예: 아이폰 · Microsoft Authenticator" />
      {!adding && <p className={s.mfaHint}>분실에 대비해 두 번째 기기에도 등록해 두세요(최대 2개).</p>}
      {enrolment.error && <p className={s.loginError} role="alert">{enrolment.error}</p>}
      <Button type="submit" fullWidth loading={starting}>인증 앱 등록 시작</Button>
      {leave}
    </form>;
  }

  return <form action={verifyAction} className={s.mfaForm} aria-busy={verifying || undefined}>
    <input type="hidden" name="mode" value="enroll" />
    <input type="hidden" name="next" value={next} />
    <input type="hidden" name="factorId" value={enrolment.factorId} />
    <p>1. <strong>{enrolment.label}</strong>: 인증 앱으로 아래 QR 코드를 스캔하세요. 스캔할 수 없으면 설정 키를 직접 입력하세요.</p>
    {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL, never sent to an optimizer */}
    <img className={s.mfaQr} src={enrolment.qr} alt="인증 앱 등록용 QR 코드" width={200} height={200} />
    <p className={s.mfaHint}>설정 키<code className={s.mfaKey} data-testid="totp-secret">{enrolment.secret}</code></p>
    <p>2. 인증 앱에 표시된 코드를 입력해 등록을 마칩니다.</p>
    {codeField}
    {error}
    <Button type="submit" fullWidth loading={verifying}>등록 확인</Button>
    {leave}
  </form>;
}
