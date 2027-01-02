'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { countableAddress, sanitizeAnalyticsPayload, visitCounts, visitMark, type AnalyticsEvent, type TrackingConfig } from '@/lib/analytics/policy';

type Umami = { track: (payload?: unknown, data?: unknown) => Promise<unknown> | void };
declare global {
  interface Window { umami?: Umami; coconenneAnalyticsFilter?: (type: unknown, payload: unknown) => unknown }
}

const BEFORE_SEND = 'coconenneAnalyticsFilter';

// With automatic tracking off the tracker never updates its own idea of the current URL or referrer after
// client-side navigation (it learns them only at load or through its own history hooks). So every payload
// gets the current countable URL from here, and the external referrer is kept only for the first pageview
// of a document (later pageviews are internal moves, which are not referrers).
let firstPageview = true;
let settings: TrackingConfig | null = null;
/** Addresses whose page said, in this document, that it is public (lib/seo/structured-data.tsx). Nothing else is ever sent. */
const confirmed = new Set<string>();
const current = (path: string) => (props: Record<string, unknown>) => ({ ...props, url: `${window.location.origin}${path}` });

/** Asked before the script is loaded, before every report and once more as it leaves: a device taken out a moment ago sends nothing. */
function counts(): boolean {
  if (!settings) return false;
  let excluded = true; // storage that cannot be read may hold the operator's choice
  try { excluded = localStorage.getItem(visitMark) === 'off' || localStorage.getItem('umami.disabled') !== null; } catch { /* not counted */ }
  return visitCounts(settings, { hostname: window.location.hostname, automated: navigator.webdriver === true, excluded, drafts: document.querySelector('[data-draft-bar]') !== null });
}
const says = (path: string) => Array.from(document.querySelectorAll<HTMLElement>('[data-countable]')).some((mark) => mark.dataset.countable === path);

/** Records a minimal custom event if the tracker is present; never throws, never delays the click. */
export function trackEvent(name: AnalyticsEvent, data: { placement: string }) {
  try {
    const path = countableAddress(window.location.pathname);
    if (!path || !confirmed.has(path) || !counts()) return;
    void Promise.resolve(window.umami?.track((props: Record<string, unknown>) => ({ ...current(path)(props), referrer: undefined, name, data }))).catch(() => {});
  } catch { /* analytics must never break the page */ }
}

function sendPageview(path: string) {
  try {
    const keepReferrer = firstPageview;
    firstPageview = false;
    void Promise.resolve(window.umami?.track((props: Record<string, unknown>) => ({ ...current(path)(props), ...(keepReferrer ? {} : { referrer: undefined }) }))).catch(() => {});
  } catch { /* ignore */ }
}

/**
 * Umami tracker with automatic tracking off (data-auto-track="false"): pageviews are sent here, only for public pages that
 * say so themselves (a page that is not found, hidden or a draft says nothing), and every payload passes the before-send
 * filter (sanitizeAnalyticsPayload), which rebuilds it from an allowlist or cancels it. The script is not even loaded until
 * such a page is shown to a visitor who counts (visitCounts), so a visit that starts in Studio, login, the library or an
 * order page, on a preview, or in the operator's own browser loads nothing.
 * No cookies, no identify, no session replay, no error or performance collection.
 */
export function VisitorTracker({ config }: { config: TrackingConfig }) {
  const pathname = usePathname();
  const [page, setPage] = useState<string | null>(null);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    settings = config;
    window[BEFORE_SEND] = (type, payload) => (counts() ? sanitizeAnalyticsPayload(type, payload, window.location.origin, confirmed) : null);
  }, [config]);
  useEffect(() => {
    // The address in the bar: usePathname() may be the inner one of a stored page.
    const path = countableAddress(window.location.pathname);
    if (sent.current !== path) sent.current = null;
    setPage(null);
    if (!path || !counts()) return;
    const see = () => { if (!says(path)) return false; confirmed.add(path); setPage(path); setLoad(true); return true; };
    if (see()) return;
    // The page is still coming in. One that never says it is public (not found) is waited for in vain, and not for long.
    const watch = new MutationObserver(() => { if (see()) stop(); }), late = setTimeout(() => stop(), 15_000);
    const stop = () => { watch.disconnect(); clearTimeout(late); };
    watch.observe(document.body, { childList: true, subtree: true });
    return stop;
  }, [pathname]);
  useEffect(() => {
    if (!ready || !page || sent.current === page) return;
    sent.current = page;
    sendPageview(page);
  }, [ready, page]);
  useEffect(() => {
    // Back to a page the browser had kept whole: shown again, like any other way back.
    const shown = (event: PageTransitionEvent) => { if (event.persisted && ready && page) sendPageview(page); };
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, [ready, page]);

  if (!load) return null;
  return <Script src={config.scriptUrl} strategy="afterInteractive" data-website-id={config.websiteId}
    {...(config.hostUrl ? { 'data-host-url': config.hostUrl } : {})}
    data-auto-track="false" data-exclude-search="true" data-exclude-hash="true" data-do-not-track="true"
    data-before-send={BEFORE_SEND} onReady={() => setReady(true)} onError={() => setReady(false)} />;
}
