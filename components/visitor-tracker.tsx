'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { countablePath, sanitizeAnalyticsPayload, type AnalyticsEvent, type TrackingConfig } from '@/lib/analytics/policy';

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
const current = (path: string) => (props: Record<string, unknown>) => ({ ...props, url: `${window.location.origin}${path}` });

/** Records a minimal custom event if the tracker is present; never throws, never delays the click. */
export function trackEvent(name: AnalyticsEvent, data: { placement: string }) {
  try {
    const path = countablePath(window.location.pathname);
    if (!path) return;
    void window.umami?.track((props: Record<string, unknown>) => ({ ...current(path)(props), referrer: undefined, name, data }));
  } catch { /* analytics must never break the page */ }
}

/**
 * Umami tracker with automatic tracking off (data-auto-track="false"): pageviews are sent here, only for
 * countable public paths, and every payload passes the before-send filter (sanitizeAnalyticsPayload), which
 * rebuilds it from an allowlist or cancels it. The script is not even loaded until a countable page is shown,
 * so a visit that starts in Studio, login, the library or an order page loads nothing.
 * No cookies, no identify, no session replay, no error or performance collection.
 */
export function VisitorTracker({ config }: { config: TrackingConfig }) {
  const pathname = usePathname();
  const countable = countablePath(pathname);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    window[BEFORE_SEND] = (type, payload) => sanitizeAnalyticsPayload(type, payload, window.location.origin);
  }, []);
  useEffect(() => { if (countable) setLoad(true); }, [countable]);
  useEffect(() => {
    if (!ready || !countable || sent.current === countable) return;
    sent.current = countable;
    try {
      const keepReferrer = firstPageview;
      firstPageview = false;
      void window.umami?.track((props: Record<string, unknown>) => ({ ...current(countable)(props), ...(keepReferrer ? {} : { referrer: undefined }) }));
    } catch { /* ignore */ }
  }, [ready, countable]);
  useEffect(() => { if (!countable) sent.current = null; }, [countable]);

  if (!load) return null;
  return <Script src={config.scriptUrl} strategy="afterInteractive" data-website-id={config.websiteId}
    {...(config.hostUrl ? { 'data-host-url': config.hostUrl } : {})}
    data-auto-track="false" data-exclude-search="true" data-exclude-hash="true" data-do-not-track="true"
    data-before-send={BEFORE_SEND} onReady={() => setReady(true)} onError={() => setReady(false)} />;
}
