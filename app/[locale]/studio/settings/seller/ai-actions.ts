'use server';

import { redirect } from 'next/navigation';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { studioSellerPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { parseAiSupport } from '@/lib/commerce/ai-support';
import { errorCode, errorMessage } from '@/lib/commerce/errors';

// The telephone assistant (migration 32). requireAdmin() here and private.require_admin() in SQL both decide. Values are never logged.
const invalid = (message: string): OfferSaveState => ({ status: 'invalid', errors: { form: message } });

export async function saveAiSupport(revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioSellerPath);
  const { data, error: problem } = parseAiSupport(form), note = String(form.get('note') ?? '').trim();
  if (problem) return invalid(problem);
  if (!Number.isInteger(revision) || form.get('confirmed') !== 'on') return invalid('바뀔 내용을 확인했다고 표시해 주세요.');
  const { error } = await supabase.rpc('studio_ai_support_save', { p_revision: revision, p_data: data, p_note: note || null, p_restore: null, p_confirmed: form.get('ready') === 'on' });
  if (error) return invalid(errorMessage(errorCode(error))!);
  refreshPublic('seller');
  redirect(`${studioSellerPath}?saved=ai#ai-support`);
}
export async function restoreAiSupport(id: number, revision: number, form: FormData) {
  const { supabase } = await requireAdmin(studioSellerPath);
  const { error } = await supabase.rpc('studio_ai_support_save', { p_revision: revision, p_data: null, p_note: null, p_restore: id, p_confirmed: form.get('confirmed') === 'on' });
  refreshPublic('seller');
  redirect(`${studioSellerPath}?${error ? `error=${errorCode(error)}` : 'saved=ai'}#ai-support`);
}
