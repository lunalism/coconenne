'use client';

import { useFormStatus } from 'react-dom';
import gLogo from '@/assets/brand/google/g-logo.svg';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/**
 * Sign in with Google, Light theme, built to Google's branding guidelines:
 * white fill, 1 px #747775 stroke, #1F1F1F Google Sans Medium 14/20, the
 * unmodified standard G at 20 px, 12 px before it, 10 px after it and 12 px
 * after the text. Submits the surrounding server-action form; while the request
 * is pending the button is disabled (no duplicate OAuth starts) and announced.
 */
export function GoogleSignInButton({ locale = defaultLocale }: { locale?: Locale }) {
  const { pending } = useFormStatus();
  const t = messages[locale].login;
  return <>
    <button type="submit" className={s.googleButton} disabled={pending} aria-busy={pending || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- brand asset must stay exactly as supplied */}
      <img src={gLogo.src} alt="" width={20} height={20} />
      <span>{pending ? t.googlePending : t.google}</span>
    </button>
    <p className={s.srOnly} role="status" aria-live="polite">{pending ? t.googlePendingStatus : ''}</p>
  </>;
}
