'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { studioBase, studioLegalPath as here, studioPolicyPath, studioSellerPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { japanLegalText } from '@/lib/policies/japan';

// The operator gate is checked here and again in SQL (private.require_admin), as for every Studio action.

/** A new draft: from an earlier version, or from the text the site was built with. */
export async function startLegal(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const from = String(form.get('from') ?? ''), stored = isUuid(from) ? from : null;
  const { data, error } = await supabase.rpc('studio_policy_start', { p_slug: 'legal', p_locale: 'ja', p_from: stored, p_content: stored ? null : japanLegalText });
  if (error || typeof data !== 'string') redirect(`${here}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(studioPolicyPath(data));
}

export async function saveLegalDisplay(form: FormData) {
  const { supabase } = await requireAdmin(here);
  const { error } = await supabase.rpc('studio_legal_display', { p_visible: form.get('visible') === 'on', p_footer: form.get('footer') === 'on', p_accepted: form.getAll('accepted').map(String) });
  if (error) redirect(`${here}?error=${errorCode(error)}`);
  refreshPublic('policies');
  redirect(`${here}?saved=display`);
}

/** How far the report to the authority has come. Never shown to visitors. */
export async function saveFiling(form: FormData) {
  const { supabase } = await requireAdmin(studioSellerPath);
  const day = String(form.get('submitted_on') ?? '');
  const { error } = await supabase.rpc('studio_seller_filing_save', { p_status: String(form.get('status') ?? ''), p_submitted_on: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null });
  if (error) redirect(`${studioSellerPath}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${studioSellerPath}?saved=filing`);
}
