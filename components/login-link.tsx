'use client';

import Link from 'next/link';
import { useVisitorPath } from '@/components/visitor-path';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/** Header 로그인 action for signed-out visitors; marked as the current page on /login, like the nav links. */
export function LoginLink({ locale = defaultLocale }: { locale?: Locale }) {
  const pathname = useVisitorPath();
  return <Link className={s.loginLink} href={localePath(locale, '/login')} aria-current={pathname === '/login' ? 'page' : undefined}>{messages[locale].shell.login}</Link>;
}
