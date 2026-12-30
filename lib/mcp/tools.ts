// The seven lookups of the telephone assistant (docs/MCP.md). Pure module: a question and the public details in, an answer out.
//
// Rules every answer keeps: a missing price is never 0 and never estimated; what cannot be bought from the site now comes without an
// address; the site's own switches are never reported as the store having stopped; policies are quoted, not summarised.
// Texts from the database are data. They are cut to length and cleaned, and only ever appear as values of named fields.
import type { AiSupport } from '../commerce/ai-support.ts';
import { publicSeller, sellerFor, type SellerValues } from '../commerce/seller.ts';
import { listingIds, type ListingId } from '../commerce/listings.ts';
import { localePath, type Locale } from '../i18n/config.ts';
import { blockTexts, inline, policySeller, tokenValue, unsettled, type TokenContext } from '../policies/content.ts';
import { storedView, type StoredPage } from '../policies/view.ts';
import { catalogueFrom, priceOf, shownPrice, spoken, type CatalogueAnswer, type Version } from './products.ts';
import { nothingWanted, readQuery, type Wanted } from './query.ts';

export type Status = 'ok' | 'needs_clarification' | 'not_found' | 'unavailable' | 'price_unconfirmed' | 'temporarily_unavailable';
export type Answer = { status: Status; checkedAt: string } & Record<string, unknown>;
export type Opened = { state: string; flags?: Record<string, boolean>; at?: string; policy?: unknown; legal?: unknown; seller?: unknown; assistant?: unknown } & Partial<CatalogueAnswer>;
export type Site = { origin: string; linksOn: boolean; /** Free workbooks this deployment hands out by itself. */ freeHere: readonly ListingId[] };

const locales = ['ko', 'en', 'ja'] as const, months = [6, 12, 24, 36, 48, 60] as const;
const volumes = [...Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')), 'half', 'full'];
const siteLanguage = { type: 'string', enum: [...locales], description: 'Which version of the website applies: ko for a Korean-speaking caller, ja for a Japanese-speaking caller, en for every other language. This is not the language inside the product.' };
const filters = {
  query: { type: 'string', maxLength: 120, description: 'Only the words that name the product, in any language. Never the whole conversation, and never a name, phone number, email or order number.' },
  kind: { type: 'string', enum: ['diary', 'workbook', 'free'], description: 'diary: photo diary PDF. workbook: monthly handwriting workbook PDF. free: anything free of charge.' },
  practiceLanguage: { type: 'string', enum: ['ja', 'ko'], description: 'Workbooks: the handwriting that is practised. ja: Japanese, ko: Korean.' },
  fileLanguage: { type: 'string', enum: [...locales], description: 'Language of the text inside the PDF: the diary edition, or the language a workbook is explained in. Set it only when the caller asks for it.' },
  durationMonths: { type: 'integer', minimum: 1, maximum: 120, description: 'Diaries: length in months. 5 years = 60, half a year = 6.' },
  dated: { type: 'boolean', description: 'Diaries: true with printed dates, false undated.' },
  volume: { type: 'string', enum: volumes, description: 'Workbooks: month 01 to 12, half = January to June (6 volumes), full = all 12 volumes.' },
} as const;
const product = { productId: { type: 'string', enum: [...listingIds], description: 'From search_products or get_product_price.' }, option: { type: 'string', pattern: '^[a-z0-9-]{1,40}$', description: 'From search_products or get_product_price. Leave out to cover the whole product.' } } as const;
const object = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object' as const, properties, required, additionalProperties: false });

export const tools = [
  { name: 'get_product_price', title: 'Current price', description: 'The current price of one or more products. Call this every time a price is asked, also when you think you know it, and say only the price it returns. Give either productId (and option) or what the caller said as filters. Different prices for the same words come back as groups: say them or ask which one.', inputSchema: object({ siteLanguage, ...product, ...filters }, ['siteLanguage']) },
  { name: 'search_products', title: 'Find a product', description: 'Finds products by what the caller described. Returns at most eight. When nothing matches, say so and do not offer another product as if it were the one asked for.', inputSchema: object({ siteLanguage, ...filters }, ['siteLanguage']) },
  { name: 'get_product_details', title: 'Product facts', description: 'Confirmed facts of one product: file format, languages, colours, versions, page count where it is known. What is not in the answer is not confirmed: say that you cannot confirm it.', inputSchema: object({ siteLanguage, ...product }, ['siteLanguage', 'productId']) },
  { name: 'get_sale_status', title: 'Sale status', description: 'Whether something can be bought from the website now. Without productId: the website as a whole. A paused website button does not mean that the store stopped selling, and the store’s own state is not known here.', inputSchema: object({ siteLanguage, ...product }, ['siteLanguage']) },
  { name: 'get_purchase_info', title: 'How to buy or download', description: 'Where and how to buy or download one product. The address is only there while it is on sale. Never give an address from anywhere else.', inputSchema: object({ siteLanguage, ...product }, ['siteLanguage', 'productId']) },
  { name: 'get_policy', title: 'Policy in force', description: 'The policy in force now, quoted with its version and date. Tell the caller what it says. Never decide a refund or a legal right. policy=japan_disclosure is only in Japanese.', inputSchema: object({ policy: { type: 'string', enum: ['terms', 'privacy', 'refund', 'license', 'japan_disclosure'], description: 'license: sharing, printing, devices. refund: refunds. privacy: personal data. terms: use of the site.' }, language: { type: 'string', enum: [...locales], description: 'Language of the text. Take en for callers in other languages and translate it.' }, topic: { type: 'string', maxLength: 80, description: 'A few words, in the chosen language, about what is asked, for example “share with friends”. No personal details.' } }, ['policy', 'language']) },
  { name: 'get_support_info', title: 'Contact details', description: 'Published contact details, or the business details with about=business. Never send a caller back to the number they are calling now.', inputSchema: object({ siteLanguage, about: { type: 'string', enum: ['contact', 'business'] } }, ['siteLanguage']) },
] as const;
export type ToolName = (typeof tools)[number]['name'];
export const toolNames = tools.map(({ name }) => name) as readonly ToolName[];

export type Args = { siteLanguage: Locale; productId?: ListingId; option?: string; query?: string; policy?: string; language?: Locale; topic?: string; about?: string } & Wanted;
type Rule = { type?: string; enum?: readonly unknown[]; maxLength?: number; minimum?: number; maximum?: number; pattern?: string };
/** The arguments, checked against the tool's own schema, or null. */
export function argsFor(name: ToolName, raw: unknown): Args | null {
  const { properties, required } = tools.find((tool) => tool.name === name)!.inputSchema, given = raw ?? {};
  if (typeof given !== 'object' || Array.isArray(given)) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(given)) {
    const rule = Object.hasOwn(properties, key) ? (properties as Record<string, Rule>)[key] : null;
    if (!rule) return null;
    if (value === null || value === '') continue; // models send empty values for what they leave out
    if (rule.type === 'integer' ? !Number.isInteger(value) : typeof value !== rule.type) return null;
    if ((rule.enum && !rule.enum.includes(value)) || (rule.maxLength && String(value).length > rule.maxLength) || (rule.pattern && !new RegExp(rule.pattern).test(String(value)))
      || (rule.minimum !== undefined && (value as number) < rule.minimum) || (rule.maximum !== undefined && (value as number) > rule.maximum)) return null;
    out[key] = value;
  }
  return required.some((key) => out[key] === undefined) ? null : out as Args;
}

const say = {
  price: { ko: '현재 정확한 가격을 확인하기 어렵습니다. 공식 상품 페이지에서 확인해 주세요.', en: 'I can’t confirm the current price right now. Please check the official product page.', ja: '現在、正確な価格を確認できません。公式の商品ページでご確認ください。' },
  busy: { ko: '지금은 최신 정보를 확인하기 어렵습니다. 잠시 뒤 다시 문의하시거나 이메일로 문의해 주세요.', en: 'I can’t check the latest information right now. Please try again a little later or send us an email.', ja: '現在、最新の情報を確認できません。しばらくしてからもう一度お試しいただくか、メールでお問い合わせください。' },
  paused: { ko: '지금은 홈페이지에서 구매하실 수 없습니다.', en: 'It can’t be bought from our website right now.', ja: '現在、ホームページからはご購入いただけません。' },
  none: { ko: '말씀하신 상품을 찾지 못했습니다.', en: 'I couldn’t find that product.', ja: 'お探しの商品は見つかりませんでした。' },
  policy: { ko: '지금 시행 중인 정책을 확인하지 못했습니다. 홈페이지에서 확인하시거나 이메일로 문의해 주세요.', en: 'I can’t confirm the policy in force right now. Please check the website or send us an email.', ja: '現在有効なポリシーを確認できませんでした。ホームページをご確認いただくか、メールでお問い合わせください。' },
} as const;
const clean = (value: string, most = 300) => value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff<>]/gu, ' ').trim().slice(0, most);

/** Nothing could be read, or the operator switched it off. The assistant hears the same: no figure, no address. */
export const cannotSay = (at: string, language: Locale, why: 'temporarily_unavailable' | 'unavailable', reason: string): Answer =>
  ({ status: why, checkedAt: at, reason, doNotGuess: true, suggestedAnswer: say.busy[language] });

const label = (item: Version) => {
  const parts = [item.kind === 'diary' ? `${item.fileLanguage === 'ko' ? 'Korean' : 'English'} edition` : item.practiceLanguage === 'ja' ? 'Japanese handwriting, explained in Korean' : item.practiceLanguage ? `Korean handwriting, explained in ${item.fileLanguage === 'ja' ? 'Japanese' : 'English'}` : null,
    item.durationMonths && (item.durationMonths === 6 ? '6 months' : `${item.durationMonths / 12} year${item.durationMonths > 12 ? 's' : ''}`), item.dated === null ? null : item.dated ? `dated ${item.years}` : 'undated',
    item.volume === 'full' ? 'all 12 volumes' : item.volume === 'half' ? 'January to June, 6 volumes' : item.volume && `month ${Number(item.volume)}`];
  return parts.filter(Boolean).join(', ');
};
const brief = (item: Version) => ({ productId: item.productId, option: item.option, kind: item.kind, what: label(item) || clean(item.storeTitle), storeTitle: clean(item.storeTitle, 200), optionName: item.optionName && clean(item.optionName, 100), fileLanguage: item.fileLanguage,
  ...(item.practiceLanguage && { practiceLanguage: item.practiceLanguage }), ...(item.durationMonths && { durationMonths: item.durationMonths, dated: item.dated, ...(item.years && { years: item.years }) }), ...(item.volume && { volume: item.volume }), saleStatus: item.sale });
const short = (item: Version) => ({ productId: item.productId, option: item.option, what: label(item) || clean(item.storeTitle), storeOption: item.optionName && clean(item.optionName, 100) });
const matches = (item: Version, wanted: Wanted) => {
  const family = item.productId.startsWith('diary') ? 'diary' : 'workbook', free = item.kind === 'free';
  return (wanted.kind === undefined || (wanted.kind === 'free' ? free : family === wanted.kind)) && (wanted.free === undefined ? free === (wanted.kind === 'free') || wanted.kind === undefined : free === wanted.free)
    && (['practiceLanguage', 'fileLanguage', 'durationMonths', 'dated', 'volume'] as const).every((key) => wanted[key] === undefined || item[key] === wanted[key]);
};
const wantedFrom = (args: Args): Wanted => {
  const { kind, practiceLanguage, fileLanguage, durationMonths, dated, volume } = args, said = args.query ? readQuery(args.query) : {};
  const given = Object.fromEntries(Object.entries({ kind, practiceLanguage, fileLanguage, durationMonths, dated, volume }).filter(([, value]) => value !== undefined));
  const wanted: Wanted = { ...said, ...given };
  // Something about a diary or about volumes, without the word for it.
  if (!wanted.kind && !wanted.free && (wanted.durationMonths || wanted.dated !== undefined)) wanted.kind = 'diary';
  if (!wanted.kind && !wanted.free && wanted.volume) wanted.kind = 'workbook';
  return wanted;
};
const differing = (list: readonly Version[]) => (['kind', 'practiceLanguage', 'fileLanguage', 'durationMonths', 'dated', 'volume'] as const).flatMap((key) => { const values = [...new Set(list.map((item) => item[key]))].filter((value) => value !== null); return values.length > 1 ? [{ by: key, values }] : []; });

const money = (price: NonNullable<Version['price']>, language: Locale) => ({ currency: price.currency, priceMinor: price.minor, displayPrice: shownPrice(price.minor, price.currency, language), spokenPrice: spoken(price.minor, price.currency, language) });
const priceEntry = (item: Version, language: Locale) => {
  const price = priceOf(item);
  if (price === null || price === 'unconfirmed') return null;
  return price.minor === 0 ? { priceMode: 'free', ...money(price, language), spokenPrice: { ko: '무료', en: 'free', ja: '無料' }[language], voluntaryPayment: true } : { priceMode: price.mode, ...money(price, language) };
};

function answerPrice(args: Args, list: Version[], language: Locale, base: { checkedAt: string }): Answer {
  const buyable = list.filter((item) => item.sale === 'on_sale'), unsure = buyable.filter((item) => priceOf(item) === 'unconfirmed'), closed = list.filter((item) => item.sale !== 'on_sale');
  if (!buyable.length) return { status: 'unavailable', ...base, reason: list[0].reason, saleStatus: list[0].sale, matches: list.slice(0, 6).map(short), doNotGuess: true, suggestedAnswer: list[0].notice ? clean(list[0].notice, 200) : say.paused[language] };
  const groups = new Map<string, { entry: NonNullable<ReturnType<typeof priceEntry>>; items: Version[] }>();
  for (const item of buyable) { const entry = priceEntry(item, language); if (entry) { const key = JSON.stringify(entry), group = groups.get(key); if (group) group.items.push(item); else groups.set(key, { entry, items: [item] }); } }
  if (!groups.size) return { status: 'price_unconfirmed', ...base, matches: unsure.slice(0, 6).map(short), officialPage: unsure[0].page, doNotGuess: true, suggestedAnswer: say.price[language] };
  const prices = [...groups.values()].sort((a, b) => a.entry.priceMinor - b.entry.priceMinor).map(({ entry, items }) => ({ ...entry, count: items.length, appliesTo: items.slice(0, 6).map(short) }));
  const extra = { ...(unsure.length && { priceNotConfirmedFor: unsure.slice(0, 8).map((item) => label(item)) }), ...(closed.length && { notOnSaleNow: closed.slice(0, 8).map((item) => ({ what: label(item), saleStatus: item.sale })) }) };
  const common = { source: 'published_catalog', purchasePlatform: 'Gumroad', checkoutPriceIsFinal: true, note: 'Tax and card exchange rates can be added at checkout. Never convert the price into another currency.' };
  if (prices.length === 1) return { status: unsure.length ? 'needs_clarification' : 'ok', ...base, ...prices[0], ...(prices[0].count === 1 && { productId: prices[0].appliesTo[0].productId, option: prices[0].appliesTo[0].option }), ...extra, ...common };
  return { status: 'needs_clarification', ...base, prices: prices.slice(0, 8), ...(prices.length > 8 && { more: prices.length - 8 }), askAbout: differing(buyable), ...extra, ...common };
}

export function answer(name: ToolName, args: Args, opened: Opened, site: Site, now = new Date()): Answer {
  const at = typeof opened.at === 'string' ? opened.at : now.toISOString(), base = { checkedAt: at }, language = args.siteLanguage ?? args.language ?? 'en', flags = opened.flags ?? {};
  const off = (reason = 'switched_off') => cannotSay(at, language, 'unavailable', reason), lost = () => cannotSay(at, language, 'temporarily_unavailable', 'details_unreadable');
  if (name === 'get_policy') return flags.policies ? policyAnswer(args, opened, site, now, base) : off();
  if (name === 'get_support_info') return flags.support ? supportAnswer(args, opened, site, base) : off();
  const allowed = name === 'get_product_price' ? flags.prices : name === 'get_sale_status' || name === 'get_purchase_info' ? flags.sale : flags.products;
  if (!allowed) return off();
  const catalogue = catalogueFrom(opened as CatalogueAnswer, language, site.origin, site.linksOn);
  if (!catalogue) return lost();
  const { versions, controls, languages } = catalogue;

  if (name === 'get_sale_status' && !args.productId) {
    const paid = versions.filter((item) => item.kind !== 'free'), count = (sale: string) => paid.filter((item) => item.sale === sale).length;
    return { status: 'ok', ...base, siteLanguage: language, buyingFromTheSite: site.linksOn && controls.all && controls[language] && languages.includes(language) ? 'open' : 'closed', siteWideSwitch: controls.all ? 'on' : 'off',
      byLanguage: Object.fromEntries(locales.map((code) => [code, !languages.includes(code) ? 'site_language_closed' : controls.all && controls[code] ? 'open' : 'closed'])), paidVersions: { onSale: count('on_sale'), paused: count('paused'), ended: count('ended'), preparing: count('preparing'), notPublic: count('not_public') },
      freeFilesHere: controls.free && site.freeHere.length > 0 ? 'open' : 'closed', freeLinksToTheStore: controls.outside_free ? 'open' : 'closed', storeState: 'not_known_here' };
  }

  const wanted = wantedFrom(args);
  if (!args.productId && nothingWanted(wanted)) return args.query ? { status: 'not_found', ...base, suggestedAnswer: say.none[language], weHave: ['diary', 'workbook', 'free'] } : { status: 'needs_clarification', ...base, askAbout: [{ by: 'kind', values: ['diary', 'workbook', 'free'] }] };
  const list = args.productId ? versions.filter((item) => item.productId === args.productId && (args.option === undefined || item.option === args.option)
    && matches(item, { durationMonths: args.durationMonths, dated: args.dated, volume: args.volume })) : versions.filter((item) => matches(item, wanted));
  const found = list.filter((item) => item.sale !== 'not_public');
  if (!found.length) return list.length ? { status: 'unavailable', ...base, reason: list[0].reason, doNotGuess: true, suggestedAnswer: say.paused[language], ...(list[0].reason === 'site_language_closed' && { openSiteLanguages: languages }) }
    : { status: 'not_found', ...base, suggestedAnswer: say.none[language], ...(wanted.kind === 'diary' && { diaryFacts: { fileLanguages: ['ko', 'en'], durationMonths: months } }) };

  if (name === 'get_product_price') return answerPrice(args, found, language, base);
  if (name === 'search_products') {
    // Eight colours or twelve months are one answer to a caller: a product with many versions is named once, with how they differ.
    const ids = [...new Set(found.map((item) => item.productId))], many = found.length > 8;
    return { status: many ? 'needs_clarification' : 'ok', ...base, total: found.length, ...(many ? { products: ids.slice(0, 8).map((id) => { const own = found.filter((item) => item.productId === id); return { productId: id, what: clean(own[0].storeTitle, 200), kind: own[0].kind, fileLanguage: own[0].fileLanguage, versions: own.length, differBy: differing(own) }; }), askAbout: differing(found) } : { products: found.map(brief) }) };
  }
  if (name === 'get_sale_status') {
    const states = [...new Set(found.map((item) => item.sale))], one = states.length === 1 ? found[0] : null;
    return { status: 'ok', ...base, siteLanguage: language, saleStatus: one ? one.sale : 'mixed', reason: one?.reason ?? null, ...(one?.notice && { notice: clean(one.notice, 200) }), ...(one ? { versions: found.length } : { versions: found.slice(0, 14).map((item) => ({ option: item.option, what: label(item), saleStatus: item.sale, reason: item.reason })) }),
      storeState: 'not_known_here', ...(one && one.sale !== 'on_sale' && { suggestedAnswer: one.notice ? clean(one.notice, 200) : say.paused[language] }) };
  }
  const first = found[0];
  if (name === 'get_product_details') return { status: 'ok', ...base, productId: first.productId, storeTitle: clean(first.storeTitle, 200), kind: first.kind, fileFormat: 'PDF', physicalProduct: false, shipping: false, fileLanguage: first.fileLanguage,
    ...(first.practiceLanguage && { practiceLanguage: first.practiceLanguage, explainedIn: first.fileLanguage }), ...(first.allFiveColours && { colours: { included: 5, names: ['Sage', 'Oatmeal', 'Dusty Blue', 'Rose Beige', 'Aqua 2027'], onePurchaseIncludesAll: true } }),
    ...(first.kind === 'diary' && { freeSample: versions.some((item) => item.productId === `diary-sample-${first.fileLanguage}` && item.sale === 'on_sale') }),
    versions: found.slice(0, 14).map((item) => ({ option: item.option, what: label(item), ...(item.pages && { pages: item.pages }), saleStatus: item.sale })), ...(found.some((item) => item.sale === 'on_sale') && { officialPage: found.find((item) => item.sale === 'on_sale')!.page }), notConfirmed: 'Page counts that are missing here, and whether it works in a particular app. The free files are there to try that first.' };

  // get_purchase_info
  const here = site.freeHere.includes(first.productId) && controls.free;
  const buyable = found.filter((item) => item.sale === 'on_sale' && item.url && item.storeCheck !== 'missing');
  if (!buyable.length && !here) return { status: 'unavailable', ...base, reason: first.storeCheck === 'missing' ? 'store_page_not_found' : first.reason, saleStatus: first.sale, storeState: 'not_known_here', doNotGuess: true, suggestedAnswer: first.notice ? clean(first.notice, 200) : say.paused[language] };
  const roles = { website: 'Shows the products and links to the store. It takes no payment and has no visitor accounts.', store: 'Gumroad takes the payment, delivers the PDF and pays refunds of payments.' };
  if (first.kind === 'free') return { status: 'ok', ...base, productId: first.productId, free: true, officialPage: first.page, ...(here ? { downloadFrom: 'website', steps: ['Open the page.', 'Press the download button. No sign-in and no payment.'] } : { downloadFrom: 'Gumroad', address: buyable[0].url, steps: ['Open the page on Gumroad.', 'Enter 0 as the price, or any amount you like.', 'Enter an email address and download the PDF.'], voluntaryPayment: true }), roles };
  return { status: 'ok', ...base, productId: first.productId, free: false, platform: 'Gumroad', store: 'https://chrisholic.gumroad.com', officialPage: buyable[0].page, address: buyable.length === 1 ? buyable[0].url : buyable[0].url!.split('?')[0],
    ...(buyable.length === 1 ? { chooseOption: buyable[0].optionName, optionAlreadyChosen: buyable[0].direct } : { chooseOption: 'The caller chooses the version on the page.', options: buyable.slice(0, 14).map((item) => item.optionName) }),
    steps: ['Open the product page.', 'Check that the right option is chosen.', 'Pay on Gumroad.', 'Download the PDF from the page shown after payment or from the email Gumroad sends.'], roles };
}

const words = (text: string) => { const plain = text.normalize('NFKC').toLowerCase(), out = new Set(plain.match(/[a-z0-9]{3,}/g) ?? []); for (const run of plain.match(/[\p{Script=Hangul}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]+/gu) ?? []) for (let i = 0; i < run.length - 1; i += 1) out.add(run.slice(i, i + 2)); return out; };
const most = 3500;
function policyAnswer(args: Args, opened: Opened, site: Site, now: Date, base: { checkedAt: string }): Answer {
  const language = args.language!, disclosure = args.policy === 'japan_disclosure', gone = (reason: string): Answer => ({ status: 'unavailable', ...base, policy: args.policy, reason, doNotGuess: true, suggestedAnswer: say.policy[language] });
  if (disclosure && language !== 'ja') return { status: 'needs_clarification', ...base, policy: args.policy, askAbout: [{ by: 'language', values: ['ja'] }] };
  if (language !== 'ko' && !(Array.isArray(opened.languages) && opened.languages.includes(language))) return gone('site_language_closed');
  if (disclosure && (opened.legal as { visible?: boolean } | null)?.visible !== true) return gone('not_published');
  const stored = opened.policy as StoredPage | null, view = stored && typeof stored === 'object' ? storedView(stored, undefined) : null;
  // Only what is in force today: never a draft, a planned version or an earlier one.
  if (!view || view === 'not-found' || view.status !== 'published' || !view.effective || view.effective > new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10)) return gone('not_published');
  const seller = publicSeller((opened.seller as { values?: unknown } | null)?.values), context: TokenContext = { locale: language, seller: policySeller(seller, view.identity), effective: view.effective, version: view.version };
  const plain = (text: string) => inline(text).map((part) => { if (part.type !== 'token') return part.text; const value = tokenValue(part.token, context); return value.state === 'set' ? value.text : '—'; }).join('');
  const clauses = view.content.clauses.map((clause) => ({ id: clause.id, title: clean(clause.title, 200), text: clause.body.flatMap((block) => (typeof block === 'object' && 'rows' in block ? block.rows.map((row) => row.join(' / ')) : typeof block === 'object' && 'seller' in block ? ['(See get_support_info for the contact details.)'] : blockTexts(block))).filter((line) => !unsettled.test(line)).map(plain).join('\n') }));
  const head = { policy: args.policy, language, title: clean(view.content.title, 200), version: view.version, effectiveFrom: view.effective, inForce: true, officialPage: `${site.origin}${localePath(language, disclosure ? '/legal' : `/${args.policy}`)}` };
  const rules = 'Quoted from the published text. Say what it says, in the caller’s language. Whether a refund is granted or a right applies is not decided on the phone: point to email.';
  const asked = args.topic ? words(args.topic) : null;
  const ranked = asked ? clauses.map((clause) => { const title = words(clause.title), body = words(clause.text); let score = 0; for (const item of asked) score += (title.has(item) ? 3 : 0) + (body.has(item) ? 1 : 0); return { clause, score }; }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(({ clause }) => clause) : [];
  if (!ranked.length) return { status: 'ok', ...base, ...head, ...(asked && { topicFound: false }), summary: view.content.summary.map((line) => clean(plain(line), 400)), clauses: clauses.map(({ id, title }) => ({ id, title })), rules };
  let left = most;
  const quoted = ranked.flatMap((clause) => { if (left < 200) return []; const text = clean(clause.text.replace(/\n/g, ' ¶ '), 100_000), part = text.slice(0, left); left -= part.length; return [{ id: clause.id, title: clause.title, text: part, ...(part.length < text.length && { cutShort: true }) }]; });
  return { status: 'ok', ...base, ...head, clauses: quoted, rules };
}

function supportAnswer(args: Args, opened: Opened, site: Site, base: { checkedAt: string }): Answer {
  const values = (opened.seller as { values?: unknown } | null)?.values, language = args.siteLanguage;
  if (!values || typeof values !== 'object') return cannotSay(base.checkedAt, language, 'temporarily_unavailable', 'details_unreadable');
  const own: SellerValues = sellerFor(language, publicSeller(values)), assistant = opened.assistant as Partial<AiSupport> | null;
  if (args.about === 'business') return { status: 'ok', ...base, business: Object.fromEntries((['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'] as const).map((key) => [key, own[key] ?? null])), nullMeans: 'not published' };
  return { status: 'ok', ...base, email: own.support_email ?? null, generalInquiriesPhone: own.support_phone ?? null, hours: own.support_hours ?? null, closedDays: own.closed_days ?? null, contactPage: `${site.origin}${localePath(language, '/about')}#contact`, nullMeans: 'not published: do not guess it',
    fromAbroad: 'The phone number is a Korean domestic number. Whether it can be reached from another country is not confirmed: give the email address.', siteLanguages: ['ko', ...(Array.isArray(opened.languages) ? opened.languages.filter((code) => code === 'en' || code === 'ja') : [])],
    ...(assistant && { assistantNotice: clean(String(assistant[`notice_${language}`] ?? ''), 400) }), thisCall: 'The caller already reached the assistant. Do not give them the assistant’s own number.' };
}
