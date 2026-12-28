'use client';

import { useEffect } from 'react';

/** A page kept from before a planned publication asks once, when the time has come, whether it is still current; and loads the new one. */
export function DueCheck({ at }: { at: string }) {
  useEffect(() => {
    const wait = Date.parse(at) - Date.now();
    if (!(wait < 2 ** 31)) return; // further away than a timer can wait: the next visit asks
    const timer = setTimeout(async () => {
      const seen = `cn-due-${at}`;
      try {
        if (sessionStorage.getItem(seen)) return; // never more than one reload per time
        const answer = await fetch('/api/content/due', { method: 'POST', cache: 'no-store' });
        if (!answer.ok || !(await answer.json()).due) return;
        sessionStorage.setItem(seen, '1');
        location.reload();
      } catch { /* the page's own age still ends */ }
    }, Math.max(0, wait) + 400);
    return () => clearTimeout(timer);
  }, [at]);
  return null;
}
