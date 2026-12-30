'use server';

import { redirect } from 'next/navigation';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { listingViews, storePrices, type ListingRow, type StorePrice } from '@/lib/admin/listings';
import { studioAssistantPath } from '@/lib/admin/paths';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { mcpFlags, mcpKeyDays } from '@/lib/mcp/studio';

// The assistant's lookups (migration 33). requireAdmin() here and private.require_admin() in SQL both decide. No visitor page changes.
const invalid = (message: string): OfferSaveState => ({ status: 'invalid', errors: { form: message } });
const back = (error: { code?: string; message: string } | null, saved: string): never => redirect(`${studioAssistantPath}?${error ? `error=${errorCode(error)}` : `saved=${saved}`}`);

export async function saveMcp(revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioAssistantPath), note = String(form.get('note') ?? '').trim();
  const { error } = await supabase.rpc('studio_mcp_save', { p_revision: revision, p_data: Object.fromEntries(mcpFlags.map((flag) => [flag, form.get(flag) === 'on'])), p_note: note || null, p_restore: null, p_confirmed: form.get('confirmed') === 'on' });
  if (error) return invalid(errorMessage(errorCode(error))!);
  redirect(`${studioAssistantPath}?saved=settings`);
}
export async function restoreMcp(id: number, revision: number, form: FormData) {
  const { supabase } = await requireAdmin(studioAssistantPath);
  const { error } = await supabase.rpc('studio_mcp_save', { p_revision: revision, p_data: null, p_note: null, p_restore: id, p_confirmed: form.get('confirmed') === 'on' });
  back(error, 'settings');
}
/** Only the hash arrives here: the key is made in the operator's browser and shown there once. */
export async function addMcpKey(hash: string, label: string, days: number | null): Promise<{ ok: true } | { ok: false; message: string }> {
  const admin = await adminForAction();
  if (!admin.ok) return { ok: false, message: '다시 로그인한 뒤 해 주세요. 키는 등록되지 않았습니다.' };
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash) || typeof label !== 'string' || !label.trim() || !mcpKeyDays.some((item) => item.days === days)) return { ok: false, message: errorMessage('CN_MCP_INVALID')! };
  const { error } = await admin.supabase.rpc('studio_mcp_key_add', { p_hash: hash, p_label: label.trim(), p_days: days });
  return error ? { ok: false, message: errorMessage(errorCode(error))! } : { ok: true };
}
export async function revokeMcpKey(id: number, form: FormData) {
  const { supabase } = await requireAdmin(studioAssistantPath);
  if (form.get('confirmed') !== 'on') return back({ message: 'CN_MCP_CONFIRM' }, '');
  const { error } = await supabase.rpc('studio_mcp_key_revoke', { p_id: id });
  back(error, 'revoked');
}
/** Opens the eleven public product pages once and keeps what they say next to our own prices. Nothing on the store changes. */
export async function checkMcpPrices() {
  const { supabase } = await requireAdmin(studioAssistantPath);
  const { data, error } = await supabase.rpc('studio_external_listings');
  if (error) return back(error, '');
  const views = listingViews(data as ListingRow[]), off = process.env.COCONENNE_OFFER_CHECK?.trim() === 'off';
  const rows = (await Promise.all(views.map(({ listing }) => storePrices(listing, off ? async () => { throw new Error('off'); } : fetch)))).flat() satisfies StorePrice[];
  const { error: failed } = await supabase.rpc('studio_mcp_check_save', { p_rows: rows });
  back(failed, 'checked');
}
