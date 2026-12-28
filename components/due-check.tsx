'use client';

import { useEffect } from 'react';

/**
 * A page kept from before a planned publication asks once, when the time has come, whether it is still current, and loads the new
 * one. The host needs a few seconds to drop its copies: a page that still names this time is the old one, so it waits for the next.
 */
export function DueCheck({ at }: { at: string }) {
  useEffect(() => {
    const wait = Date.parse(at) - Date.now();
    if (!(wait < 2 ** 31)) return; // further away than a timer can wait: the next visit asks
    let stopped = false;
    const timer = setTimeout(async () => {
      const seen = `cn-due-${at}`;
      try {
        if (sessionStorage.getItem(seen)) return; // never more than one reload per time
        const answer = await fetch('/api/content/due', { method: 'POST', cache: 'no-store' });
        if (!answer.ok || !(await answer.json()).due) return;
        for (let turn = 0; turn < 10 && !stopped; turn++) {
          const page = await fetch(location.href, { cache: 'no-store' }).then((result) => (result.ok ? result.text() : at));
          if (!page.includes(at)) { sessionStorage.setItem(seen, '1'); location.reload(); return; }
          await new Promise((done) => setTimeout(done, 1500));
        }
      } catch { /* the page's own age still ends */ }
    }, Math.max(0, wait) + 400);
    return () => { stopped = true; clearTimeout(timer); };
  }, [at]);
  return null;
}
