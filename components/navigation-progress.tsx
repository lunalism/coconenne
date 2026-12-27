'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useInsertionEffect, useRef, useState } from 'react';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/** Wait this long before showing anything, so fast (prefetched) navigations never flash. */
const SHOW_DELAY_MS = 180;

const here = () => `${window.location.pathname}${window.location.search}`;

/**
 * Thin top bar while an App Router navigation is actually in progress.
 * - Start: instrumentation-client.ts forwards Next's onRouterTransitionStart (links, next/form, router
 *   calls, back/forward). A navigation to the URL already shown (same path and query; a hash-only change)
 *   is not a page load and shows nothing; it also cancels a pending one (for example clicking back to
 *   the current page).
 * - End: the committed URL changed (pathname or query), which covers success, error boundaries,
 *   not-found pages and redirects. Rapid clicks simply retarget; the newest navigation wins.
 * - Failure: when a client navigation cannot complete, Next falls back to a full page load, which
 *   replaces this document; a bfcache restore resets the bar.
 * Indeterminate by design: no fake percentage and no completion timers. Respects reduced motion (CSS).
 * Announced once per navigation through a polite status region; skeletons are aria-hidden.
 */
export function NavigationProgress({ locale = defaultLocale }: { locale?: Locale }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [visible, setVisible] = useState(false);
  const from = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const fresh = useRef(false);

  // A page opened through a link starts at the very top. Insertion effects run in the same commit, before Next.js decides
  // whether to scroll, so app/base.css can take part in that decision; the mark is gone right after. Not set for
  // back/forward or a #target. (Set at the click instead, WebKit would move the page being left.)
  useInsertionEffect(() => { if (fresh.current) document.documentElement.dataset.pageChange = ''; }, [pathname]);
  useEffect(() => { fresh.current = false; delete document.documentElement.dataset.pageChange; }, [pathname]);

  useEffect(() => {
    const finish = () => {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      from.current = null;
      setVisible(false);
    };
    const onStart = (event: Event) => {
      const { url, navigationType } = (event as CustomEvent<{ url: string; navigationType: string }>).detail;
      const target = new URL(url, window.location.href);
      fresh.current = navigationType !== 'traverse' && !target.hash;
      if (target.origin !== window.location.origin || `${target.pathname}${target.search}` === here()) { finish(); return; }
      if (from.current === null) from.current = here();
      // Keep the first start time across rapid clicks: the delay is not extended.
      if (timer.current === undefined) timer.current = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    };
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) finish(); };
    window.addEventListener('coconenne:navigation-start', onStart);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('coconenne:navigation-start', onStart);
      window.removeEventListener('pageshow', onShow);
      window.clearTimeout(timer.current);
    };
  }, []);

  // The router committed a new URL: the navigation is over.
  useEffect(() => {
    if (from.current !== null && here() !== from.current) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      from.current = null;
      setVisible(false);
    }
  }, [pathname, search]);

  return <>
    <div className={s.navProgress} data-nav-progress data-visible={visible ? 'true' : undefined} aria-hidden="true"><span /></div>
    <p className={s.srOnly} role="status" aria-live="polite" data-nav-status>{visible ? messages[locale].shell.loading : ''}</p>
  </>;
}
