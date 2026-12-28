'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { studioBase, studioPolicyReleasePath as here } from '@/lib/admin/paths';
import { releaseChecks, releaseReady, type ReleaseState } from '@/lib/admin/policy-release';
import { requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';

// The operator gate is checked here and again in SQL. Publication and restoration are one database transaction each: if the
// answer is an error, all twelve pages are as they were. The stored pages are made again only after it succeeded.
const uuid = (form: FormData) => { const id = String(form.get('release') ?? ''); if (!isUuid(id)) redirect(`${here}?error=CN_POLICY_RELEASE_STATE`); return id; };
const accepted = (form: FormData) => form.getAll('accepted').map(String);

/** Approves the twelve texts exactly as they were shown: their hashes come back with the form. */
export async function approveRelease(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const { data, error: unread } = await supabase.rpc('studio_policy_release');
  if (unread) redirect(`${here}?error=${errorCode(unread)}`);
  if (!releaseReady(releaseChecks((data as ReleaseState).candidates))) redirect(`${here}?error=CN_POLICY_INVALID`);
  const documents = form.getAll('text').map((value) => { const [document, sha256] = String(value).split(':'); return { document, sha256 }; });
  const { error } = await supabase.rpc('studio_policy_release_approve', { p_documents: documents });
  if (error) redirect(`${here}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${here}?saved=approved`);
}

export async function withdrawRelease(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const { error } = await supabase.rpc('studio_policy_release_withdraw', { p_release: uuid(form) });
  if (error) redirect(`${here}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${here}?saved=withdrawn`);
}

export async function publishRelease(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const day = String(form.get('effective_on') ?? '');
  const args = { p_release: uuid(form), p_effective_on: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null, p_accepted: accepted(form), p_confirmed: form.get('confirmed') === 'on' };
  // The Japanese disclosure page goes along in the same transaction when the operator ticked it, with exactly the text that was shown.
  const [document, sha256] = String(form.get('legal') ?? '').split(':');
  const { error } = document ? await supabase.rpc('studio_policy_release_publish_with_legal', { ...args, p_legal: isUuid(document) ? document : null, p_sha256: sha256 ?? '' })
    : await supabase.rpc('studio_policy_release_publish', args);
  if (error) redirect(`${here}?error=${errorCode(error)}`);
  refreshPublic('policies');
  redirect(`${here}?saved=published`);
}

export async function restoreRelease(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const { error } = await supabase.rpc('studio_policy_release_restore', { p_release: uuid(form), p_note: String(form.get('note') ?? ''),
    p_accepted: accepted(form), p_confirmed: form.get('confirmed') === 'on' });
  if (error) redirect(`${here}?error=${errorCode(error)}`);
  refreshPublic('policies');
  redirect(`${here}?saved=restored`);
}
