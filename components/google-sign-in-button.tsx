'use client';

import { useFormStatus } from 'react-dom';
import gLogo from '@/assets/brand/google/g-logo.svg';
import s from '@/app/site.module.css';

/**
 * Sign in with Google, Light theme, built to Google's branding guidelines:
 * white fill, 1 px #747775 stroke, #1F1F1F Google Sans Medium 14/20, the
 * unmodified standard G at 20 px, 12 px before it, 10 px after it and 12 px
 * after the text. Submits the surrounding server-action form; while the request
 * is pending the button is disabled (no duplicate OAuth starts) and announced.
 */
export function GoogleSignInButton() {
  const { pending } = useFormStatus();
  return <>
    <button type="submit" className={s.googleButton} disabled={pending} aria-busy={pending || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- brand asset must stay exactly as supplied */}
      <img src={gLogo.src} alt="" width={20} height={20} />
      <span>{pending ? 'Google로 이동하는 중…' : 'Google로 계속하기'}</span>
    </button>
    <p className={s.srOnly} role="status" aria-live="polite">{pending ? 'Google 로그인 화면으로 이동하고 있습니다.' : ''}</p>
  </>;
}
