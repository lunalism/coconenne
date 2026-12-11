import Link from 'next/link';
import { getSession } from '@/lib/auth/session';
import { AccountMenu } from '@/components/account-menu';
import s from '@/app/site.module.css';

/**
 * Header sign-in state from the same server-validated session as protected
 * pages (getSession is cached per request, so header and footer share one
 * check). Display only: /library and admin routes authorize again. Only the
 * name, email and a Google avatar URL reach the client.
 */
export async function HeaderAuth() {
  const session = await getSession().catch(() => null);
  if (!session) return <Link className={s.loginLink} href="/login">로그인</Link>;
  const { name, email, avatarUrl } = session.viewer;
  return <AccountMenu name={name} email={email} avatarUrl={avatarUrl} />;
}
