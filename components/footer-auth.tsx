import Link from 'next/link';
import { getSession } from '@/lib/auth/session';
import s from '@/app/site.module.css';

/**
 * Footer account links that follow the visitor's real Supabase session
 * (same verified check as protected pages). Display only: /library and the
 * admin routes authorize again on their own. If the session cannot be checked
 * (Auth outage), the footer falls back to the sign-in link instead of failing
 * the page. Demo sign-in lives only under /demo and /login on loopback hosts.
 */
export async function FooterAuth() {
  const session = await getSession().catch(() => null);
  if (!session) return <div className={s.footerAuth}><Link href="/login">로그인</Link></div>;
  return <div className={s.footerAuth}>
    <Link href="/library">내 서재</Link>
    <form method="post" action="/auth/logout"><button type="submit" className={s.linkButton}>로그아웃</button></form>
  </div>;
}
