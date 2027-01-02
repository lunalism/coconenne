'use server';

import { redirect } from 'next/navigation';
import { studioBase, studioPath, studioSitePath } from '@/lib/admin/paths';
import { defaultVariant, editionUrls, offerGroups, parseOffer, probeOffer, variantField, type OffersData } from '@/lib/admin/offers';
import { compareStore, inspectListing, listingViews, parseListing, type ListingRow } from '@/lib/admin/listings';
import { isListingId, storedShape } from '@/lib/commerce/listings';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { validSlug } from '@/lib/commerce/readiness';
import { parseControls } from '@/lib/commerce/controls';
import { salesMode } from '@/lib/site/switches';

// Outside offers and site switches (migration 24). requireAdmin() here and private.require_admin() in SQL both decide.

export type OfferSaveState = { status: 'idle' } | { status: 'saved'; count: number } | { status: 'invalid'; errors: Record<string, string> };
const invalid = (message: string): OfferSaveState => ({ status: 'invalid', errors: { form: message } });
type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
const refresh = () => refreshPublic('offers', 'hosting');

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

/** Sale state and price of many links at once. Each keeps its address, so nothing has to be checked again. It says how many were done if it has to stop. */
export async function bulkOffers(rows: { id: string; revision: number }[], state: string, price: { mode: string; currency: string; amount: string } | null): Promise<{ ok: boolean; count: number; message: string }> {
  const gate = await adminForAction();
  if (!gate.ok) return { ok: false, count: 0, message: errorMessage(gate.code) ?? '다시 로그인해 주세요.' };
  const no = (message: string, count = 0) => ({ ok: false, count, message }), { data, error } = await gate.supabase.rpc('studio_external_offers');
  if (error || !Array.isArray(rows) || !rows.length || rows.length > 200) return no('판매 링크를 불러오지 못했습니다. 아무것도 바뀌지 않았습니다.');
  const all = (data as OffersData).offers, found = rows.map((row) => all.find((item) => item.id === row.id && item.revision === row.revision));
  if (found.some((row) => !row)) return no('그 사이 바뀐 판매 링크가 있습니다. 화면을 새로 고친 뒤 다시 해 주세요. 아무것도 바뀌지 않았습니다.');
  const next = found.map((row) => {
    const form = new Map<string, unknown>([['platform', row!.platform], ['locale', row!.locale], ['url', row!.url], ['external_ref', row!.external_ref ?? ''], ['button_label', row!.button_label ?? ''], ['sort_order', String(row!.sort_order)],
      ['visible', row!.visible ? 'on' : ''], ['state', state || row!.state], ['price_mode', price?.mode ?? 'at_seller'], ['currency', price?.currency ?? ''], ['price', price?.amount ?? '']]);
    const parsed = parseOffer(form);
    return parsed.ok ? { row: row!, values: price ? parsed.values : { ...parsed.values, price_mode: row!.price_mode, price_minor: row!.price_minor, currency: row!.currency } } : null;
  });
  if (next.some((item) => !item)) return no('가격이나 판매 상태를 확인해 주세요. 아무것도 바뀌지 않았습니다.');
  let count = 0;
  for (const item of next) {
    const { error: failed } = await gate.supabase.rpc('studio_external_offer_save', { p_slug: item!.row.slug, p_platform: item!.row.platform, p_locale: item!.row.locale, p_revision: item!.row.revision, p_values: item!.values });
    if (failed) { refresh(); return no(`${count}개까지 바꾼 뒤 멈췄습니다. ${errorMessage(errorCode(failed)) ?? ''}`, count); }
    count += 1;
  }
  refresh();
  return { ok: true, count, message: `${count}개를 바꿨습니다.` };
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
  // Sold elsewhere: nothing in Studio brings this site's own orders or membership back. Going back is a planned step with its own SQL.
  if (on && salesMode() === 'external') redirect(`${studioSitePath}?error=CN_SWITCH_CLOSED`);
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

/** Selling as a whole and per language (migration 31). The form says what will change; the server takes it only with that confirmed. */
export async function saveSaleControls(revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioPath('links'));
  const data = parseControls(form), note = String(form.get('note') ?? '').trim();
  if (!Number.isInteger(revision) || form.get('confirmed') !== 'on') return invalid('바뀔 내용을 확인했다고 표시해 주세요.');
  if (!data) return invalid(errorMessage('CN_SALE_INVALID')!);
  const { error } = await supabase.rpc('studio_sale_controls_save', { p_revision: revision, p_data: data, p_note: note || null, p_restore: null });
  if (error) return invalid(errorMessage(errorCode(error))!);
  refresh();
  redirect(`${studioPath('links')}?saved=controls`);
}
export async function restoreSaleControls(id: number, revision: number, form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  if (form.get('confirmed') !== 'on') redirect(`${studioPath('links')}?error=CN_SALE_INVALID`);
  const { error } = await supabase.rpc('studio_sale_controls_save', { p_revision: revision, p_data: null, p_note: null, p_restore: id });
  refresh();
  redirect(`${studioPath('links')}?${error ? `error=${errorCode(error)}` : 'saved=controls'}`);
}

/** Opens the public page of every store record once and keeps what it says next to our prices, as the assistant's settings do. Nothing on the store or on the pages here changes. */
export async function compareLinks(_form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links')), to = (query: string): never => redirect(`${studioPath('links')}?${query}`), { data, error } = await supabase.rpc('studio_external_listings');
  if (error) to(`error=${errorCode(error)}`);
  const rows = await compareStore(data as ListingRow[], process.env.COCONENNE_OFFER_CHECK?.trim() === 'off');
  if (rows.every((row) => row.result === 'unknown')) to('saved=compared_unknown'); // no answer at all: the last comparison stays
  const { error: failed } = await supabase.rpc('studio_mcp_check_save', { p_rows: rows });
  to(failed ? `error=${errorCode(failed)}` : 'saved=compared');
}

const toListing = (id: string, query: string): never => redirect(`${studioPath('links')}?listing=${encodeURIComponent(id)}&${query}`);
type Checked = { result: 'ok' | 'problem' | 'unknown'; differs: string[] };
/** Opens the page once and records which versions are there under exactly these names. */
async function inspect(supabase: Client, id: string): Promise<Checked> {
  const { data, error } = await supabase.rpc('studio_external_listings'), row = error ? undefined : (data as ListingRow[]).find((item) => item.id === id);
  const view = listingViews(row ? [row] : []).find((item) => item.listing.id === id);
  if (!row || !view) return { result: 'unknown', differs: [] };
  const seen = process.env.COCONENNE_OFFER_CHECK?.trim() === 'off' ? { result: 'unknown' as const } : await inspectListing(view.listing);
  if (seen.result === 'unknown') return { result: 'unknown', differs: [] };
  const { error: failed } = await supabase.rpc('studio_external_listing_checked', { p_id: id, p_revision: row.revision, p_ok: seen.result === 'ok', p_note: seen.note, p_keys: seen.result === 'ok' ? seen.keys : [] });
  return failed ? { result: 'unknown', differs: [] } : { result: seen.result, differs: seen.result === 'ok' ? seen.differs : [] };
}
const outcome = ({ result, differs }: Checked) => `saved=listing_${result === 'ok' && differs.length ? 'differs' : result}`;

export async function saveListing(id: string, revision: number, _previous: OfferSaveState, form: FormData): Promise<OfferSaveState> {
  const { supabase } = await requireAdmin(studioPath('links'));
  if (!isListingId(id) || !Number.isInteger(revision)) return invalid('화면을 새로 고친 뒤 다시 해 주세요.');
  const parsed = parseListing(id, form);
  if (!parsed.ok) return { status: 'invalid', errors: parsed.errors };
  const { error } = await supabase.rpc('studio_external_listing_save', { p_id: id, p_revision: revision, p_data: storedShape(parsed.values) });
  if (error) return invalid(errorMessage(errorCode(error))!);
  const seen = await inspect(supabase, id);
  refresh();
  return toListing(id, outcome(seen));
}
export async function checkListing(id: string, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  const seen = await inspect(supabase, id);
  refresh();
  toListing(id, outcome(seen));
}
/** The operator opened the address and saw the product, with every version under exactly these names. */
export async function confirmListing(id: string, revision: number, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  if (!isListingId(id)) toListing(id, 'error=CN_LISTING_STALE');
  const { data } = await supabase.rpc('studio_external_listings'), row = (data as ListingRow[] | null)?.find((item) => item.id === id);
  const keys = row ? listingViews([row]).find((item) => item.listing.id === id)!.listing.options.map((option) => option.key) : [];
  const { error } = await supabase.rpc('studio_external_listing_checked', { p_id: id, p_revision: revision, p_ok: true, p_note: 'operator', p_keys: keys });
  refresh();
  toListing(id, error ? `error=${errorCode(error)}` : 'saved=listing_ok');
}
export async function resetListing(id: string, revision: number, _form: FormData) {
  const { supabase } = await requireAdmin(studioPath('links'));
  const { error } = await supabase.rpc('studio_external_listing_reset', { p_id: id, p_revision: revision });
  refresh();
  toListing(id, error ? `error=${errorCode(error)}` : 'saved=listing_reset');
}
