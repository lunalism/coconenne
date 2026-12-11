import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { demoEnabled } from './mode';
import { store } from './store';

export const sessionCookie = 'coconenne_demo';

/** Demo access requires the explicit flag and a loopback host on every request. */
export async function localHost() {
  const incoming = await headers(); // request-time: the flag is never baked in at build
  if (!demoEnabled()) return false;
  const host = incoming.get('host') ?? '';
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)
    && (!incoming.has('x-forwarded-host') || incoming.get('x-forwarded-host') === host);
}

export async function currentSession() {
  if (!await localHost()) return;
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return;
  const profile = store().session(token);
  if (profile) return { profile, token };
}

export async function requireProfile() {
  const session = await currentSession();
  if (!session) redirect('/demo/login');
  return session.profile;
}
