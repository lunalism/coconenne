// Studio → 판매 링크 and 사이트 운영 (migration 24). Pure module with relative imports for node --test.
import { colourLabel } from '../commerce/diary.ts';
import { checkOfferUrl, currencies, isPlatform, offerLocales, offerStates, priceModes, urlProblems, withVariant, type Currency, type OfferLocale, type OfferState, type PlatformCode, type PriceMode } from '../commerce/offers.ts';

export type OfferRow = { id: string; slug: string; platform: PlatformCode; locale: OfferLocale; url: string; external_ref: string | null; price_mode: PriceMode; price_minor: number | null; currency: Currency | null;
  button_label: string | null; state: OfferState; visible: boolean; sort_order: number; link_state: 'unchecked' | 'ok' | 'problem'; link_note: string | null; checked_at: string | null; revision: number; updated_at: string };
export type OfferProduct = { slug: string; title: string; status: string; category: string; series: string | null; colour: string | null; duration_months: number | null; dated: boolean | null; year_from: number | null; year_to: number | null; price_krw: number | null };
export type OffersData = { platforms: { code: string; name: string; hosts: string[]; enabled: boolean }[]; products: OfferProduct[]; offers: OfferRow[] };
export type SwitchFact = { enabled: boolean; changed_at: string };
export type SiteFacts = { hosting_provider: string | null; switches: Record<'own_orders' | 'new_members', SwitchFact>; products: { published: number; draft: number };
  earlier: { members: number; operators: number; buyers: number; paid: number; unpaid: number; refunding: number; orders: number }; recent: { at: string; kind: string }[] };

export type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';
/** What a visitor sees because of this row, in the operator's words. */
export function offerStatus(row: OfferRow, published = true): { label: string; tone: Tone; live: boolean } {
  if (!published) return { label: '상품이 공개되지 않음', tone: 'muted', live: false };
  if (!row.visible) return { label: '숨김', tone: 'muted', live: false };
  if (row.state !== 'on_sale') return { label: offerStates[row.state], tone: 'muted', live: false };
  if (row.link_state === 'problem') return { label: '링크 확인 필요', tone: 'danger', live: false };
  if (row.link_state === 'unchecked') return { label: '링크 확인 전', tone: 'warn', live: false };
  return { label: '판매 중', tone: 'ok', live: true };
}
export const linkNotes: Record<string, string> = { http_200: '상품 페이지가 열렸습니다', operator: '운영자가 직접 열어 확인했습니다', not_found: '상품 페이지가 없습니다', moved: '다른 사이트로 이동합니다', broken: '판매처가 오류로 응답했습니다' };

export type OfferGroup = { key: string; name: string; products: OfferProduct[]; edition: boolean };
/** Diary colours of one edition together (they usually share one page on the platform); everything else by category. */
export function offerGroups(products: readonly OfferProduct[]): OfferGroup[] {
  const groups = new Map<string, OfferGroup>();
  for (const product of products) {
    const edition = product.series !== null && product.duration_months !== null && product.dated !== null;
    const months = product.duration_months ?? 0, years = product.dated ? `${product.year_from}${product.year_to && product.year_to !== product.year_from ? `–${product.year_to}` : ''} 날짜형` : '만년형';
    const key = edition ? `${product.series}|${months}|${years}` : product.category;
    const name = edition ? `다이어리 ${months % 12 ? `${months}개월` : `${months / 12}년`} · ${years}` : product.category === 'handwriting' ? '손글씨 교재' : product.category === 'diary' ? '다른 다이어리' : '다른 상품';
    const group = groups.get(key) ?? { key, name, products: [], edition };
    group.products.push(product);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export type OfferValues = { url: string; external_ref: string | null; price_mode: PriceMode; price_minor: number | null; currency: Currency | null; button_label: string | null; state: OfferState; visible: boolean; sort_order: number };
export type OfferParse = { ok: true; platform: PlatformCode; locale: OfferLocale; values: OfferValues } | { ok: false; errors: Partial<Record<'url' | 'price' | 'label' | 'ref' | 'form', string>> };

/** 9.90 with USD → 990; 10,000 with KRW → 10000. Null when it is not an amount of that currency. */
export function minorAmount(raw: unknown, currency: Currency): number | null {
  const text = String(raw ?? '').replace(/[,\s₩$¥€원]/g, ''), digits = currencies[currency];
  if (!(digits ? new RegExp(`^\\d{1,6}(\\.\\d{1,${digits}})?$`) : /^\d{1,8}$/).test(text)) return null;
  const minor = Math.round(Number(text) * 10 ** digits);
  return minor >= 1 && minor <= 100_000_000 ? minor : null;
}

export function parseOffer(form: { get(name: string): unknown }): OfferParse {
  const errors: Partial<Record<'url' | 'price' | 'label' | 'ref' | 'form', string>> = {};
  const text = (name: string) => { const value = form.get(name); return typeof value === 'string' ? value.trim() : ''; };
  const platform = text('platform') || 'gumroad', locale = text('locale'), mode = text('price_mode'), currency = text('currency'), state = text('state');
  if (!isPlatform(platform) || !Object.hasOwn(offerLocales, locale) || !Object.hasOwn(priceModes, mode) || !Object.hasOwn(offerStates, state)) return { ok: false, errors: { form: '선택한 값이 올바르지 않습니다. 화면을 새로 고친 뒤 다시 해 주세요.' } };
  const url = checkOfferUrl(platform, form.get('url'));
  if (!url.ok) errors.url = urlProblems[url.problem];
  const priced = ['exact', 'from', 'about'].includes(mode);
  const minor = priced && Object.hasOwn(currencies, currency) ? minorAmount(form.get('price'), currency as Currency) : null;
  if (priced && minor === null) errors.price = '통화에 맞는 금액을 입력해 주세요. 예: 9.90 (USD), 10000 (KRW)';
  const label = text('button_label').replace(/\s+/g, ' '), ref = text('external_ref');
  if ([...label].length > 40 || /[<>\u0000-\u001f]/.test(label)) errors.label = '버튼 문구는 40자 이내로 적어 주세요.';
  if (ref && !/^[A-Za-z0-9_=.-]{1,100}$/.test(ref)) errors.ref = '판매처 상품 번호는 영문, 숫자와 _ = . - 만 쓸 수 있습니다.';
  const order = Number(text('sort_order') || 100);
  if (Object.keys(errors).length || !url.ok) return { ok: false, errors };
  return { ok: true, platform, locale: locale as OfferLocale, values: { url: url.url, external_ref: ref || null, price_mode: mode as PriceMode, price_minor: minor, currency: minor === null ? null : currency as Currency, button_label: label || null,
    state: state as OfferState, visible: form.get('visible') === 'on', sort_order: Number.isInteger(order) && order >= 0 && order <= 100000 ? order : 100 } };
}

/** One address per colour: the platform page of the edition, opened at that colour's version. */
export const variantField = (slug: string) => `variant:${slug}`;
export const defaultVariant = (product: OfferProduct) => (product.colour ? colourLabel(product.colour) : product.title);
export const editionUrls = (base: string, products: readonly OfferProduct[], name: (product: OfferProduct) => string) => products.map((product) => ({ slug: product.slug, url: withVariant(base, name(product)) }));

/**
 * Opens the address the way a visitor would and says what is there. Only the platform's own hosts are ever contacted, also
 * after a redirect. `unknown` (a timeout, a refusal to answer a server) decides nothing: the operator looks for themselves.
 */
export async function probeOffer(platform: PlatformCode, url: string, fetcher: typeof fetch = fetch): Promise<{ result: 'ok' | 'problem'; note: string } | { result: 'unknown' }> {
  let next = url;
  for (let hop = 0; hop < 4; hop += 1) {
    if (!checkOfferUrl(platform, next).ok) return { result: 'problem', note: 'moved' };
    let response: Response;
    try { response = await fetcher(next, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { Accept: 'text/html' }, cache: 'no-store' }); } catch { return { result: 'unknown' }; }
    void response.body?.cancel().catch(() => {});
    if (response.status === 200) return { result: 'ok', note: 'http_200' };
    if (response.status === 404 || response.status === 410) return { result: 'problem', note: 'not_found' };
    const target = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
    if (!target) return { result: 'unknown' };
    try { next = new URL(target, next).href; } catch { return { result: 'unknown' }; }
  }
  return { result: 'unknown' };
}

/** For the dashboard: how the links of published products stand. */
export function offerSummary(data: OffersData) {
  const published = data.products.filter((product) => product.status === 'published');
  const live = new Set(published.map((product) => product.slug));
  const rows = data.offers.filter((row) => live.has(row.slug)), statuses = rows.map((row) => offerStatus(row));
  const selling = new Set(rows.filter((_, index) => statuses[index].live).map((row) => row.slug));
  return { published: published.length, selling: selling.size, without: published.length - new Set(rows.map((row) => row.slug)).size,
    problem: rows.filter((row) => row.state === 'on_sale' && row.link_state === 'problem').length, unchecked: rows.filter((row) => row.state === 'on_sale' && row.link_state === 'unchecked').length };
}
