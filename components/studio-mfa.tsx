'use client';

import { Button, Radio, TextInput } from '@mantine/core';
import { useActionState } from 'react';
import { startEnrollment, verifyCode, type EnrollState, type VerifyState } from '@/app/studio/mfa/actions';
import s from '@/app/site.module.css';

type Factor = { id: string; name: string };

/**
 * Enrolment (QR code + manual key, then the first code) or a code prompt for an
 * approved factor. The QR code and key exist only in this page's memory while
 * enrolling; nothing is stored in the browser or logged.
 */
export function StudioMfa({ mode, factors, next, enrollUntil }: {
  mode: 'enroll' | 'challenge'; factors: Factor[]; next: string; enrollUntil: string | null;
}) {
  const [enrolment, startAction, starting] = useActionState<EnrollState, FormData>(startEnrollment, {});
  const [verification, verifyAction, verifying] = useActionState<VerifyState, FormData>(verifyCode, {});

  const codeField = <TextInput name="code" label="인증 앱의 6자리 코드" required inputMode="numeric" autoComplete="one-time-code"
    pattern="[0-9]{6}" maxLength={6} w={200} disabled={verifying} />;
  const error = verification.error && <p className={s.loginError} role="alert">{verification.error}</p>;

  if (mode === 'challenge') {
    return <form action={verifyAction} className={s.stack} aria-busy={verifying || undefined}>
      <input type="hidden" name="mode" value="challenge" />
      <input type="hidden" name="next" value={next} />
      {factors.length === 1 ? <input type="hidden" name="factorId" value={factors[0].id} />
        : <Radio.Group name="factorId" label="인증 앱" required defaultValue={factors[0]?.id}>
          {factors.map((factor) => <Radio key={factor.id} value={factor.id} label={factor.name} mt={6} />)}
        </Radio.Group>}
      {codeField}
      {error}
      <div><Button type="submit" loading={verifying}>확인</Button></div>
    </form>;
  }

  if (!enrolment.factorId) {
    return <form action={startAction} className={s.stack} aria-busy={starting || undefined}>
      <p>인증 앱(Google Authenticator, 1Password 등)을 등록합니다. 등록 기간{enrollUntil ? `: ${enrollUntil} KST까지` : ''}.
        분실에 대비해 두 번째 기기에도 등록해 두세요(최대 2개).</p>
      {enrolment.error && <p className={s.loginError} role="alert">{enrolment.error}</p>}
      <div><Button type="submit" loading={starting}>인증 앱 등록 시작</Button></div>
    </form>;
  }

  return <form action={verifyAction} className={s.stack} aria-busy={verifying || undefined}>
    <input type="hidden" name="mode" value="enroll" />
    <input type="hidden" name="next" value={next} />
    <input type="hidden" name="factorId" value={enrolment.factorId} />
    <p>1. 인증 앱으로 아래 QR 코드를 스캔하세요. 스캔할 수 없으면 키를 직접 입력하세요.</p>
    {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL, never sent to an optimizer */}
    <img src={enrolment.qr} alt="인증 앱 등록용 QR 코드" width={200} height={200} style={{ background: '#fff', padding: 8 }} />
    <p>설정 키: <code data-testid="totp-secret" style={{ overflowWrap: 'anywhere' }}>{enrolment.secret}</code></p>
    <p>2. 인증 앱에 표시된 코드를 입력해 등록을 마칩니다.</p>
    {codeField}
    {error}
    <div><Button type="submit" loading={verifying}>등록 확인</Button></div>
  </form>;
}
