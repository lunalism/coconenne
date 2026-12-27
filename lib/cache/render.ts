import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { edition } from 'next/root-params';

/** True while a page of app/site-cache is made. Such a render is kept and shown to everybody: no cookies, no session, no drafts. */
export const isStoredRender = cache(async (): Promise<boolean> => (await edition()) !== undefined);

/** For settings read per request. A stored page reads them when it is made, never while the site is built. */
export async function perRequest(): Promise<void> {
  if (!(await isStoredRender())) await connection();
}
