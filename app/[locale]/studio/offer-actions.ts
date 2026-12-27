'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { studioBase, studioPath, studioSitePath } from '@/lib/admin/paths';
import { defaultVariant, editionUrls, offerGroups, parseOffer, probeOffer, variantField, type OffersData } from '@/lib/admin/offers';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { validSlug } from '@/lib/commerce/readiness';

// Outside offers and site switches (migration 24). requireAdmin() here and private.require_admin() in SQL both decide.

export type OfferSaveState = { status: 'idle' } | { status: 'saved'; count: number } | { status: 'invalid'; errors: Record<string, string> };
const invalid = (message: string): OfferSaveState => ({ status: 'invalid', errors: { form: message } });
type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
const refresh = () => { revalidatePath(studioBase, 'layout'); revalidatePath('/', 'layout'); };

/** COCONENNE_OFFER_CHECK=off: nothing is requested from the platform and the operator confirms by eye (tests, or if it blocks servers). */
const look: typeof probeOffer = async (platform, url) => (process.env.COCONENNE_OFFER_CHECK?.trim() === 'off' ? { result: 'unknown' } : probeOffer(platform, url));

/** Looks at a saved address and records the outcome. `unknown` is not recorded: the row stays “링크 확인 전”. */
async function check(supabase: Client, id: string, platform: 'gumroad', url: string) {
  const seen = await look(platform, url);
  if (seen.result !== 'unknown') await supabase.rpc('studio_external_offer_checked', { p_id: id, p_url: url, p_ok: seen.result === 'ok', p_note: seen.note });
  return seen.result;
}

export async function saveOffer(slug: string, revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioPath('links'));
  if (!validSlug(slug) || !Number.isInteger(revision)) return invalid('화면을 새로 고친 뒤 다시 해 주세요.');
  const parsed = parseOffer(form);
  if (!parsed.ok) return { status: 'invalid', errors: parsed.errors };
  const { data, error } = await supabase.rpc('studio_external_offer_save', { p_slug: slug, p_platform: parsed.platform, p_locale: parsed.locale, p_revision: revision, p_values: parsed.values });
  if (error) return invalid(errorMessage(errorCode(error))!);
  const saved = data as { id: string; link_state: string };
  const seen = saved.link_state !== 'ok' && parsed.platform === 'gumroad' ? await check(supabase, saved.id, parsed.platform, parsed.values.url) : 'ok';
  refresh();
  // The form is drawn again with the new revision, which would drop a message kept in it: the page says it instead.
  return back(slug, `saved=${seen === 'ok' ? 'offer' : `offer_${seen}`}`);
}

/** The colours of one diary edition at once: one page on the platform, opened at each colour's version. */
export async function saveEdition(key: string, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioPath('links'));
  const { data, error } = await supabase.rpc('studio_external_offers');
  if (error) return invalid(errorMessage(errorCode(error))!);
  const all = data as OffersData, group = offerGroups(all.products).find((item) => item.edition && item.key === key), parsed = parseOffer(form);
  if (!group) return invalid('다이어리 묶음을 찾을 수 없습니다. 화면을 새로 고친 뒤 다시 해 주세요.');
  if (!parsed.ok) return { status: 'invalid', errors: parsed.errors };
  if (parsed.values.url.includes('?')) return { status: 'invalid', errors: { url: '색상을 붙이지 않은 기본 상품 주소를 넣어 주세요. 색상은 아래 이름으로 자동으로 붙습니다.' } };
  const urls = form.get('split') === 'on' ? editionUrls(parsed.values.url, group.products, (product) => String(form.get(variantField(product.slug)) ?? defaultVariant(product)).slice(0, 80))
    : group.products.map(({ slug }) => ({ slug, url: parsed.values.url }));
  const ids: { id: string; url: string }[] = [];
  for (const { slug, url } of urls) {
    const old = all.offers.find((row) => row.slug === slug && row.platform === parsed.platform && row.locale === parsed.locale);
    const saved = await supabase.rpc('studio_external_offer_save', { p_slug: slug, p_platform: parsed.platform, p_locale: parsed.locale, p_revision: old?.revision ?? 0, p_values: { ...parsed.values, url } });
    if (saved.error) { refresh(); return invalid(`${ids.length}개까지 저장한 뒤 멈췄습니다. ${errorMessage(errorCode(saved.error))}`); }
    ids.push({ id: (saved.data as { id: string }).id, url });
  }
  // One page: looking once is enough, and the answer holds for every version of it.
  if (parsed.platform === 'gumroad') {
    const seen = await look('gumroad', parsed.values.url);
    if (seen.result !== 'unknown') await Promise.all(ids.map(({ id, url }) => supabase.rpc('studio_external_offer_checked', { p_id: id, p_url: url, p_ok: seen.result === 'ok', p_note: seen.note })));
  }
  refresh();
  return { status: 'saved', count: ids.length };
}

const back = (slug: string, query: string): never => redirect(`${studioPath('links')}?${validSlug(slug) ? `edit=${slug}&` : ''}${query}`);
export async function checkOffer(id: string, slug: string, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  const { data, error } = await supabase.rpc('studio_external_offers');
  const row = error ? null : (data as OffersData).offers.find((item) => item.id === id);
  if (!row || row.platform !== 'gumroad') back(slug, 'error=CN_OFFER_STALE');
  const result = await check(supabase, row!.id, 'gumroad', row!.url);
  refresh();
  back(slug, `saved=link_${result}`);
}
/** The operator opened the address and saw the right product. */
export async function confirmOffer(id: string, url: string, slug: string, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  if (!isUuid(id)) back(slug, 'error=CN_OFFER_STALE');
  const { error } = await supabase.rpc('studio_external_offer_checked', { p_id: id, p_url: url, p_ok: true, p_note: 'operator' });
  refresh();
  back(slug, error ? `error=${errorCode(error)}` : 'saved=link_ok');
}
export async function removeOffer(id: string, revision: number, slug: string, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  const { error } = await supabase.rpc('studio_external_offer_remove', { p_id: id, p_revision: revision });
  refresh();
  back(slug, error ? `error=${errorCode(error)}` : 'saved=removed');
}

export async function setSiteSwitch(name: string, on: boolean, form: FormData) {
  const { supabase } = await requireAdmin(studioSitePath);
  if (form.get('confirmed') !== 'on') redirect(`${studioSitePath}?error=CN_SWITCH_INVALID`);
  const { error } = await supabase.rpc('studio_site_switch', { p_name: name, p_on: on });
  refresh();
  redirect(`${studioSitePath}?${error ? `error=${errorCode(error)}` : 'saved=switch'}`);
}
export async function saveSite(form: FormData) {
  const { supabase } = await requireAdmin(studioSitePath);
  const { error } = await supabase.rpc('studio_site_save', { p_hosting_provider: String(form.get('hosting') ?? '') });
  refresh();
  redirect(`${studioSitePath}?${error ? `error=${errorCode(error)}` : 'saved=site'}`);
}
