'use client';

import { useEffect } from 'react';

/** Notes that this page has opened, for app/global-error.tsx: a later failure is something the visitor did, not a page that cannot be made. */
export function Opened() {
  useEffect(() => { (window as { coconenneOpened?: boolean }).coconenneOpened = true; }, []);
  return null;
}
