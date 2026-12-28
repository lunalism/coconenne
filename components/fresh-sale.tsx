'use client';

import { useEffect } from 'react';

const minutes = 5;
let asked = 0;
/** The sale state a page was made with (components/content-mark.tsx). */
const sale = (marks: (string | null)[]) => marks.join(' ').split(' ').find((mark) => mark.startsWith('offers-')) ?? null;

/**
 * A page left open keeps its buy button after Studio took it away. When the visitor comes back to the tab after a while, or
 * with the browser's back button, the page looks once at its current version and opens it again only if the sale changed.
 * Not router.refresh(): when the visitor leaves while that request is under way, Safari cancels it and Next.js answers a
 * cancelled request by opening the old address, which takes the visitor back.
 */
export function FreshSale() {
  useEffect(() => {
    const opened = Date.now();
    let leaving = false;
    const again = async (wait: number) => {
      if (document.hidden || Date.now() - Math.max(opened, asked) < wait) return;
      asked = Date.now();
      const here = location.href, shown = sale([...document.querySelectorAll('[data-content-mark]')].map((item) => item.getAttribute('data-content-mark')));
      const page = await fetch(here, { cache: 'no-cache' }).then((answer) => (answer.ok ? answer.text() : null)).catch(() => null);
      const now = page && sale([...page.matchAll(/data-content-mark="([^"]*)"/g)].map((found) => found[1]));
      if (shown && now && now !== shown && !leaving && location.href === here) location.reload();
    };
    const seen = () => void again(minutes * 60_000), left = () => { leaving = true; }, back = (event: PageTransitionEvent) => { leaving = false; if (event.persisted) void again(1000); };
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('beforeunload', left);
    window.addEventListener('pagehide', left);
    window.addEventListener('pageshow', back);
    return () => { document.removeEventListener('visibilitychange', seen); window.removeEventListener('beforeunload', left); window.removeEventListener('pagehide', left); window.removeEventListener('pageshow', back); };
  }, []);
  return null;
}
