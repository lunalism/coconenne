'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import s from '@/app/site.module.css';

/** Header 로그인 action for signed-out visitors; marked as the current page on /login, like the nav links. */
export function LoginLink() {
  const pathname = usePathname();
  return <Link className={s.loginLink} href="/login" aria-current={pathname === '/login' ? 'page' : undefined}>로그인</Link>;
}
