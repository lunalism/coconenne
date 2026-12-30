import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { signInWithGoogle } from '@/app/auth/actions';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { PolicyLinks } from '@/components/policy-links';
import { googleSans } from '@/lib/google-sans';
import { safeNextPath } from '@/lib/auth/policy';
import { getSession } from '@/lib/auth/session';
import { demoEnabled } from '@/lib/demo/mode';
import { defaultLocale, localePath } from '@/lib/i18n/config';
import { currentAvailability, currentMessages } from '@/lib/i18n/server';
import { siteOrigin, supabaseConfig } from '@/lib/supabase/config';
import { isStudioPath, signInOpen } from '@/lib/auth/admission';
import { switchesFrom } from '@/lib/site/switches';
import s from '@/app/site.module.css';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await currentMessages();
  return pageMetadata({ page: { kind: 'login' }, title: t.login.title, description: t.meta.description, card: `home-${locale}` });
}

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { locale, t } = await currentMessages();
  const problems: Record<string, string> = {
    unconfigured: t.login.unconfigured,
    oauth: t.login.oauth,
    exchange: t.login.exchange,
    google_only: t.login.googleOnly,
    signout_incomplete: t.login.signoutIncomplete,
    members_closed: t.login.membersClosed, // replaced below for the operator's sign-in
    no_access: t.login.studio.noAccess,
    check_failed: t.login.checkFailed,
    switched_off: t.login.switchedOff,
  };
  const query = await searchParams;
  // Signing in from another language returns to that language's page (same account, same library).
  const next = safeNextPath(query.next, localePath(locale, '/library'), (await currentAvailability()).served);
  const on = switchesFrom(), studio = isStudioPath(next);
  // The operator's sign-in is reached from /studio alone; to anyone else this address does not exist.
  if (!on.member_login && !studio) notFound();
  if (await getSession()) redirect(next);
  const open = signInOpen(next, on);
  const ready = open && !!supabaseConfig() && !!siteOrigin();
  // Without a login menu for visitors this page serves two groups only: earlier customers and operators.
  const words = on.visitor_login ? null : studio ? t.login.studio : t.login.earlier;
  if (studio && words) problems.members_closed = t.login.studio.closed;
  const problem = query.error ? problems[query.error] ?? problems.oauth : open ? undefined : t.login.switchedOff;
  return <div className={`${s.loginPage} ${googleSans.variable}`}>
    <section className={s.loginBlock} aria-labelledby="login-title">
      <p className={s.loginEyebrow}>{studio && words ? 'STUDIO' : 'MY LIBRARY'}</p>
      <h1 id="login-title">{words?.heading ?? t.login.heading}</h1>
      <p className={s.loginLede}>{words?.lede ?? t.login.lede}</p>
      {problem && <p className={s.loginError} role="alert">{problem}</p>}
      {ready ? <form action={signInWithGoogle} className={s.loginForm}>
        <input type="hidden" name="next" value={next} />
        <GoogleSignInButton locale={locale} />
      </form> : !problem && <p className={s.loginError} role="status">{t.login.unconfiguredStatus}</p>}
      {ready && on.new_members && <p className={s.loginMeta}>{t.login.firstTime}</p>}
      {ready && words && !studio && <p className={s.loginMeta}>{t.login.earlier.note}</p>}
      {/* PRIV-01: describes verified behaviour only (what the app uses, what it never receives). Not a consent form.
          English and Japanese are translations of the same statement for preview; not separately approved notices. */}
      {ready && <p className={s.loginNotice}><span>{studio && words ? t.login.studio.privacy : t.login.privacy[0]}</span> <span>{t.login.privacy[1]}</span></p>}
      {ready && <PolicyLinks locale={locale} show={['terms', 'privacy']} />}
      <Link className={s.loginSecondary} href={localePath(locale, '/free-workbook')}>{`${t.login.secondary} `}<span aria-hidden>↗</span></Link>
      {locale === defaultLocale && demoEnabled() && <p className={s.loginMeta}>로컬 실행 중입니다. 합성 계정은 <Link href="/demo/login">데모 로그인</Link>에서 사용할 수 있습니다. 실제 계정과 연결되지 않습니다.</p>}
    </section>
  </div>;
}
