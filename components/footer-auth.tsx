import Link from 'next/link';
import { getSession } from '@/lib/auth/session';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import { switchesFrom } from '@/lib/site/switches';
import s from '@/app/site.module.css';

/**
 * Footer account link (sign in or sign out; the library is in the store list) that follows the visitor's real Supabase session
 * (same verified check as protected pages). Display only: /library and the
 * admin routes authorize again on their own. If the session cannot be checked
 * (Auth outage), the footer falls back to the sign-in link instead of failing
 * the page. Demo sign-in lives only under /demo and /login on loopback hosts.
 */
export async function FooterAuth({ locale = defaultLocale }: { locale?: Locale }) {
  const shell = messages[locale].shell;
  const on = switchesFrom();
  if (!on.member_login) return null;
  const session = await getSession().catch(() => null);
  if (!session && !on.visitor_login) return null;
  if (!session) return <div className={s.footerAuth}><Link href={localePath(locale, '/login')}>{shell.login}</Link></div>;
  return <div className={s.footerAuth}>
    <form method="post" action="/auth/logout">
      {locale !== defaultLocale && <input type="hidden" name="locale" value={locale} />}
      <button type="submit" className={s.linkButton}>{shell.logout}</button>
    </form>
  </div>;
}
