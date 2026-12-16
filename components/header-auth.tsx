import { getSession } from '@/lib/auth/session';
import { AccountMenu } from '@/components/account-menu';
import { LoginLink } from '@/components/login-link';
import { defaultLocale, type Locale } from '@/lib/i18n/config';

/**
 * Header sign-in state from the same server-validated session as protected
 * pages (getSession is cached per request, so header and footer share one
 * check). Display only: /library and admin routes authorize again. Only the
 * name and email reach the client (no profile photo, no ids or tokens).
 */
export async function HeaderAuth({ locale = defaultLocale }: { locale?: Locale }) {
  const session = await getSession().catch(() => null);
  if (!session) return <LoginLink locale={locale} />;
  const { name, email } = session.viewer;
  return <AccountMenu name={name} email={email} locale={locale} />;
}
