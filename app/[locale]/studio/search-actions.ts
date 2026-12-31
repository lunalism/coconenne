'use server';

import { redirect } from 'next/navigation';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { studioSearchPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { engineStates, isEngine, parseSearchSettings } from '@/lib/seo/settings';

// Search and AI crawler settings (migration 36). requireAdmin() here and private.require_admin() in SQL both decide.
const invalid = (message: string): OfferSaveState => ({ status: 'invalid', errors: { form: message } });

export async function saveSearch(revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioSearchPath);
  if (!Number.isInteger(revision) || form.get('confirmed') !== 'on') return invalid('바뀔 내용을 확인했다고 표시해 주세요.');
  const data = parseSearchSettings(form), note = String(form.get('note') ?? '').trim();
  if (!data) return invalid(errorMessage('CN_SEARCH_INVALID')!);
  const { error } = await supabase.rpc('studio_search_save', { p_revision: revision, p_data: data, p_note: note || null, p_restore: null });
  if (error) return invalid(errorMessage(errorCode(error))!);
  refreshPublic('search');
  redirect(`${studioSearchPath}?saved=settings`);
}
export async function restoreSearch(id: number, revision: number, form: FormData) {
  const { supabase } = await requireAdmin(studioSearchPath);
  if (form.get('confirmed') !== 'on') redirect(`${studioSearchPath}?error=CN_SEARCH_INVALID`);
  const { error } = await supabase.rpc('studio_search_save', { p_revision: revision, p_data: null, p_note: null, p_restore: id });
  if (!error) refreshPublic('search');
  redirect(`${studioSearchPath}?${error ? `error=${errorCode(error)}` : 'saved=settings'}`);
}
/** What the operator did at a search service, written down. Nothing is sent to that service and no page changes. */
export async function saveEngine(engine: string, revision: number, form: FormData) {
  const { supabase } = await requireAdmin(studioSearchPath);
  const state = String(form.get('state') ?? ''), date = String(form.get('checked_on') ?? ''), note = String(form.get('note') ?? '').trim();
  if (!isEngine(engine) || !Object.hasOwn(engineStates, state) || (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))) redirect(`${studioSearchPath}?error=CN_SEARCH_INVALID`);
  const { error } = await supabase.rpc('studio_search_engine_save', { p_engine: engine, p_revision: revision, p_state: state, p_checked_on: date || null, p_note: note || null });
  redirect(`${studioSearchPath}?${error ? `error=${errorCode(error)}` : 'saved=engine'}`);
}
