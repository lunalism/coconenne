import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { store } from './store';

export const sessionCookie = 'coconenne_demo';

export async function localHost() {
  const incoming = await headers();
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
  if (!session) redirect('/login');
  return session.profile;
}
