'use server';

import { createHash, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { profiles, store, DemoError, operatorKey, type Profile } from '@/lib/demo/store';
import { localHost, requireProfile, sessionCookie } from '@/lib/demo/session';

function handle(work: () => void, path: string) {
  try {
    work();
  } catch (error) {
    if (!(error instanceof DemoError)) throw error;
    redirect(`${path}?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath('/', 'layout');
  redirect(path);
}

export async function login(form: FormData) {
  if (!await localHost()) redirect('/demo/login');
  const profile = profiles.find(({ id, role }) => role === 'customer' && id === form.get('profile'));
  if (!profile) redirect('/demo/login');
  await setSession(profile);
}

export async function loginOperator(form: FormData) {
  if (!await localHost()) redirect('/demo/login');
  const candidate = form.get('operatorKey');
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (typeof candidate !== 'string' || !timingSafeEqual(digest(candidate.trim()), digest(operatorKey()))) {
    redirect('/demo/login?error=' + encodeURIComponent('운영자 키를 확인해 주세요.'));
  }
  const profile = profiles.find(({ role }) => role === 'admin');
  if (!profile) redirect('/demo/login');
  await setSession(profile);
}

async function setSession(profile: Profile) {
  const jar = await cookies();
  const prior = jar.get(sessionCookie)?.value;
  if (prior) store().endSession(prior);
  jar.set(sessionCookie, store().createSession(profile), {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: 8 * 3600,
  });
  redirect(profile.role === 'admin' ? '/demo/admin' : '/demo/library');
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token && await localHost()) store().endSession(token);
  jar.delete(sessionCookie);
  redirect('/');
}

export async function placeOrder(slug: string) {
  const profile = await requireProfile();
  let id: string;
  try {
    id = store().placeOrder(profile, slug);
  } catch (error) {
    if (!(error instanceof DemoError)) throw error;
    redirect(`/demo/books/${encodeURIComponent(slug)}?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath('/', 'layout');
  redirect(`/demo/orders/${id}`);
}

export async function confirm(id: string, form: FormData) {
  const profile = await requireProfile();
  handle(() => {
    if (form.get('matched') !== 'on') throw new DemoError('가상 입금 대조 여부를 확인해 주세요.');
    store().confirm(profile, id);
  }, '/demo/admin/orders');
}

export async function archive(slug: string, archived: boolean) {
  const profile = await requireProfile();
  handle(() => store().setArchived(profile, slug, archived), '/demo/admin/products');
}

export async function requestRefund(id: string, form: FormData) {
  const profile = await requireProfile();
  handle(() => store().requestRefund(profile, id, String(form.get('reason'))), `/demo/orders/${encodeURIComponent(id)}`);
}
