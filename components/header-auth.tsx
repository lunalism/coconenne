import { studioBase } from '@/lib/admin/paths';
import { getSession, hasStudioGrant } from '@/lib/auth/session';
import { messages } from '@/lib/i18n/messages';
import { switchesFrom } from '@/lib/site/switches';
import { AccountMenu } from '@/components/account-menu';
import { LoginLink } from '@/components/login-link';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';

/**
 * Header sign-in state from the same server-validated session as protected
 * pages (getSession is cached per request, so header and footer share one
 * check). Display only: /library and admin routes authorize again. Only the
 * name and email reach the client (no profile photo, no ids or tokens).
 */
export async function HeaderAuth({ locale = defaultLocale }: { locale?: Locale }) {
  const on = switchesFrom();
  // The creative studio has no accounts: nothing here, not even for the operator, whose sign-out is inside Studio.
  if (!on.member_login) return null;
  const session = await getSession().catch(() => null);
  if (!session) return on.visitor_login ? <LoginLink locale={locale} /> : null;
  const { name, email } = session.viewer;
  // While visitors have no login menu, the pages of a signed-in customer or operator are reached from here alone.
  const links = on.visitor_login ? [] : [...(on.library ? [{ href: localePath(locale, '/library'), label: messages[locale].shell.nav.library }] : []),
    ...(await hasStudioGrant() ? [{ href: studioBase, label: '스튜디오' }] : [])];
  return <AccountMenu name={name} email={email} locale={locale} links={links} />;
}
