// Buying on an outside platform (migration 24). Pure module with relative imports for node --test.
// The rules here and in private.offer_url_valid are the same; the database applies its own copy to every save.
import type { Locale } from '../i18n/config.ts';
import type { Language } from '../i18n/editions.ts';
import type { ListingId } from './listings.ts';

export const platforms = {
  gumroad: { name: 'Gumroad', hosts: ['gumroad.com'], enabled: true },
  booth: { name: 'BOOTH', hosts: ['booth.pm'], enabled: false },
  etsy: { name: 'Etsy', hosts: ['etsy.com'], enabled: false },
  kmong: { name: '크몽', hosts: ['kmong.com'], enabled: false },
} as const;
export type PlatformCode = keyof typeof platforms;
export const isPlatform = (value: unknown): value is PlatformCode => typeof value === 'string' && Object.hasOwn(platforms, value);

export const priceModes = { exact: '정확한 가격', from: '시작 가격', about: '참고 가격', at_seller: '판매처에서 가격 확인', hidden: '가격 숨김' } as const;
export type PriceMode = keyof typeof priceModes;
export const offerStates = { on_sale: '판매 중', preparing: '판매 준비 중', stopped: '일시 판매 중단', ended: '판매 종료' } as const;
export type OfferState = keyof typeof offerStates;
export const currencies = { KRW: 0, USD: 2, JPY: 0, EUR: 2 } as const;
export type Currency = keyof typeof currencies;
export type OfferLocale = Locale | 'all';
export const offerLocales = { all: '모든 언어', ko: '한국어', en: '영어', ja: '일본어' } as const;

export type Offer = { platform: PlatformCode; locale: OfferLocale; state: 'on_sale' | 'stopped' | 'ended'; url: string | null; priceMode: PriceMode; priceMinor: number | null; currency: Currency | null; buttonLabel: string | null;
  /** From a product page record (lib/commerce/listings.ts): the language of the file, the name of the version there and whether the address opens it. */
  listing?: ListingId; language?: Language; option?: string | null; direct?: boolean; allColours?: boolean; /** The product's name there. */ title?: string;
  /** Given away on the outside page: registered as a free product and priced at nothing. Held back by the switch of the free links, not by those of the sale. */ free?: true };

export type UrlProblem = 'empty' | 'not_https' | 'wrong_host' | 'not_product' | 'parameters' | 'invalid';
export const urlProblems: Record<UrlProblem, string> = {
  empty: '판매 주소를 입력해 주세요.',
  not_https: 'https://로 시작하는 주소만 쓸 수 있습니다.',
  wrong_host: '이 판매처의 주소가 아닙니다. 주소창에 보이는 상품 페이지 주소를 그대로 붙여 넣어 주세요.',
  not_product: '상품 페이지 주소가 아닙니다. Gumroad 상품 주소는 “https://이름.gumroad.com/l/상품”처럼 생겼습니다.',
  parameters: '주소 뒤에는 옵션을 고르는 ?variant=만 붙일 수 있습니다. 나머지는 지워 주세요.',
  invalid: '주소 형식이 올바르지 않습니다.',
};
export type UrlCheck = { ok: true; url: string } | { ok: false; problem: UrlProblem };

/** The canonical address, or why it cannot be saved. Nothing is requested. */
export function checkOfferUrl(platform: PlatformCode, raw: unknown): UrlCheck {
  const no = (problem: UrlProblem): UrlCheck => ({ ok: false, problem });
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return no('empty');
  if (text.length > 500 || /[\s\\<>"'`]|[\u0000-\u001f\u007f]/.test(text)) return no('invalid');
  if (!/^https:\/\//i.test(text)) return no('not_https');
  let url: URL;
  try { url = new URL(text); } catch { return no('invalid'); }
  const { hosts, enabled } = platforms[platform];
  if (!enabled || url.username || url.password || url.port || !hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return no('wrong_host');
  if (url.hash) return no('parameters');
  if (platform === 'gumroad') {
    if (!/^([a-z0-9-]+\.)?gumroad\.com$/.test(url.hostname) || !/^\/l\/[A-Za-z0-9_-]{1,100}\/?$/.test(url.pathname)) return no('not_product');
    const keys = [...url.searchParams.keys()], variant = url.searchParams.get('variant');
    if (keys.some((key) => key !== 'variant') || keys.length > 1 || variant === '') return no('parameters');
    const clean = `https://${url.hostname}${url.pathname.replace(/\/$/, '')}${variant ? `?variant=${encodeURIComponent(variant).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}` : ''}`;
    return clean.length <= 500 ? { ok: true, url: clean } : no('invalid');
  }
  return { ok: true, url: url.href };
}

/** The same product page opened at one version (help.gumroad.com, “URL parameters”: ?variant=). */
export function withVariant(url: string, variant: string): string {
  const base = url.split('?')[0], name = variant.trim();
  const made = name ? checkOfferUrl('gumroad', `${base}?variant=${encodeURIComponent(name)}`) : checkOfferUrl('gumroad', base);
  return made.ok ? made.url : url;
}

/** Offers from the untrusted RPC answer: known values only, addresses checked again. */
export function publicOffers(data: unknown): Map<string, Offer[]> {
  const out = new Map<string, Offer[]>();
  if (!Array.isArray(data)) return out;
  for (const row of data as Record<string, unknown>[]) {
    if (!row || typeof row.slug !== 'string' || !isPlatform(row.platform) || !Object.hasOwn(offerLocales, String(row.locale))) continue;
    const checked = row.state === 'on_sale' ? checkOfferUrl(row.platform, row.url) : null;
    if (row.state !== 'stopped' && row.state !== 'ended' && !checked?.ok) continue;
    const priced = typeof row.price_minor === 'number' && Object.hasOwn(currencies, String(row.currency)) && ['exact', 'from', 'about'].includes(String(row.price_mode));
    const offer: Offer = { platform: row.platform, locale: row.locale as OfferLocale, state: row.state as Offer['state'], url: checked?.ok ? checked.url : null,
      priceMode: priced ? row.price_mode as PriceMode : row.price_mode === 'hidden' ? 'hidden' : 'at_seller', priceMinor: priced ? row.price_minor as number : null,
      currency: priced ? row.currency as Currency : null, buttonLabel: typeof row.button_label === 'string' && row.button_label.length <= 40 ? row.button_label : null };
    out.set(row.slug, [...(out.get(row.slug) ?? []), offer]);
  }
  return out;
}

/** Free is what the product is registered as and what the edition costs, both: a price of nothing alone, or the word alone, counts as sold. */
export const isFree = (registered: unknown, price: unknown) => registered === true && price === 0;
/** The offers a page in this language shows: its own, else those for every language. */
export function offersFor(offers: readonly Offer[] | undefined, locale: Locale): Offer[] {
  const own = (offers ?? []).filter((offer) => offer.locale === locale);
  return own.length ? own : (offers ?? []).filter((offer) => offer.locale === 'all');
}
/** `notice`: what Studio wrote for a pause of every sale, in the page's language (lib/commerce/controls.ts). */
export type OfferView = { state: 'on_sale'; offers: Offer[] } | { state: 'stopped'; notice?: string } | { state: 'ended' } | { state: 'preparing' };
export function offerView(offers: readonly Offer[]): OfferView {
  const open = offers.filter((offer) => offer.state === 'on_sale' && offer.url);
  return open.length ? { state: 'on_sale', offers: open } : !offers.length ? { state: 'preparing' } : offers.every((offer) => offer.state === 'ended') ? { state: 'ended' } : { state: 'stopped' };
}

export const moneyText = (minor: number, currency: Currency, locale: Locale) =>
  new Intl.NumberFormat({ ko: 'ko-KR', en: 'en-US', ja: 'ja-JP' }[locale], { style: 'currency', currency, currencyDisplay: currency === 'USD' && locale !== 'ko' ? 'symbol' : 'narrowSymbol' }).format(minor / 10 ** currencies[currency]);

const copy = {
  ko: { buy: (name: string) => `${name}에서 구매하기`, from: (p: string) => `${p}부터`, about: (p: string) => `약 ${p}`, at: (name: string) => `가격은 ${name}에서 확인`, soon: '판매 준비 중', stopped: '일시 판매 중단', ended: '판매 종료', onSale: (name: string) => `${name}에서 판매 중`,
    note: (name: string) => `coconenne이 만든 디지털 콘텐츠입니다. 구매와 결제, 파일 전달, 결제 관련 환불은 외부 판매 플랫폼인 ${name}에서 진행됩니다. 구매하기 전에 ${name}의 판매 조건과 환불 정책을 확인해 주세요.`, tab: '새 탭에서 열림',
    price: '여기 적힌 가격은 참고용입니다. 세금, 환율, 할인에 따라 실제 결제 금액이 달라질 수 있으니 결제 화면에서 확인해 주세요.', exact: '세금이나 카드사 환율이 더해질 수 있습니다. 최종 금액은 결제 화면에서 확인해 주세요.', option: '이 상품에 맞는 옵션이 골라져 있는지 결제 전에 확인해 주세요.',
    free: '무료', edition: { ko: (name: string) => `${name}에서 한국어판 구매하기`, en: (name: string) => `${name}에서 영어판 구매하기`, ja: (name: string) => `${name}에서 일본어판 구매하기` }, languages: { ko: '한국어판', en: '영어판', ja: '일본어판' }, inside: { ko: '한국어판은 PDF 안의 글이 한국어입니다.', en: '영어판은 PDF 안의 글이 영어입니다.', ja: '' }, noJapanese: '',
    colours: '한 번 구매하면 다섯 가지 색상을 모두 받을 수 있어요.', called: (list: string) => `판매처의 상품 이름: ${list}`, choose: (option: string) => `상품 페이지에서 ‘${option}’ 옵션을 골라 주세요.`,
    sets: '여러 달을 한 번에', half: '1~6월호 (6권)', full: '1~12월호 전체 (12권)', sample: '1월 무료 샘플 받아보기', sampleNote: (name: string) => `2027년 1월 한 달분, 35쪽, 오트밀 색상입니다. ${name} 페이지에서 무료로 받을 수 있어요.`,
    refund: '디지털 상품의 특성상 제공이 시작된 이후에는 관련 법령이 허용하는 범위에서 단순 변심에 따른 환불이 제한됩니다. 구매 전 미리보기와 상품 구성을 확인해 주세요.',
    soonText: '아직 살 수 있는 곳이 없습니다. 판매를 시작하면 이 자리에 구매 버튼이 나타납니다.', stoppedText: '지금은 판매를 잠시 멈췄습니다. 이미 구매한 파일은 구매한 곳에서 계속 받을 수 있습니다.', endedText: '이 상품의 판매가 끝났습니다. 이미 구매한 파일은 구매한 곳에서 계속 받을 수 있습니다.' },
  en: { buy: (name: string) => `Buy on ${name}`, from: (p: string) => `From ${p}`, about: (p: string) => `About ${p}`, at: (name: string) => `See the price on ${name}`, soon: 'Coming soon', stopped: 'Sales paused', ended: 'No longer on sale', onSale: (name: string) => `On sale on ${name}`,
    note: (name: string) => `This digital product is made by coconenne. ${name}, an outside store, handles the purchase, payment, file delivery and payment refunds. Please check its terms and refund policy before you buy.`, tab: 'opens in a new tab',
    price: 'The price here is a guide. Taxes, exchange rates and discounts can change what you pay, so please check the total at checkout.', exact: 'Tax or your card’s exchange rate may be added. Please check the total at checkout.', option: 'Before you pay, please check that the right option is selected.',
    free: 'Free', edition: { ko: (name: string) => `Buy the Korean edition on ${name}`, en: (name: string) => `Buy the English edition on ${name}`, ja: (name: string) => `Buy the Japanese edition on ${name}` }, languages: { ko: 'Korean edition', en: 'English edition', ja: 'Japanese edition' }, inside: { ko: 'In the Korean edition, the text inside the PDF is Korean.', en: 'In the English edition, the text inside the PDF is English.', ja: '' }, noJapanese: '',
    colours: 'All five colors are included with your purchase.', called: (list: string) => `Name on the store: ${list}`, choose: (option: string) => `Please choose “${option}” on the product page.`,
    sets: 'Several months at once', half: 'January to June (6 volumes)', full: 'January to December (12 volumes)', sample: 'Try January for free', sampleNote: (name: string) => `One month, January 2027: 35 pages in Oatmeal. Free from its page on ${name}.`,
    refund: 'Because this is a digital product, refunds for a change of mind are limited, to the extent the law allows, once delivery has begun. Please check the preview and what’s included before you buy.',
    soonText: 'There is nowhere to buy this yet. The link will appear here once it goes on sale.', stoppedText: 'Sales are paused for now. If you already bought it, you can still download it where you bought it.', endedText: 'This product is no longer sold. If you already bought it, you can still download it where you bought it.' },
  ja: { buy: (name: string) => `${name}で購入する`, from: (p: string) => `${p}から`, about: (p: string) => `約${p}`, at: (name: string) => `価格は${name}で確認`, soon: '販売準備中', stopped: '販売を一時停止中', ended: '販売終了', onSale: (name: string) => `${name}で販売中`,
    note: (name: string) => `coconenneが制作したデジタルコンテンツです。ご購入とお支払い、ファイルのお渡し、決済に関する返金は、外部の販売サイト${name}で行われます。ご購入の前に、${name}の販売条件と返金ポリシーをご確認ください。`, tab: '新しいタブで開きます',
    price: 'ここに表示する価格は目安です。税金や為替、割引により、実際のお支払い金額が変わることがあります。決済画面でご確認ください。', exact: '税金が加わったり、カード会社の為替レートが適用されたりすることがあります。最終金額は決済画面でご確認ください。', option: '決済の前に、正しいオプションが選ばれているかご確認ください。',
    free: '無料', edition: { ko: (name: string) => `${name}で韓国語版を購入する`, en: (name: string) => `${name}で英語版を購入する`, ja: (name: string) => `${name}で日本語版を購入する` }, languages: { ko: '韓国語版', en: '英語版', ja: '日本語版' }, inside: { ko: '韓国語版は、PDFの中の文章が韓国語です。', en: '英語版は、PDFの中の文章が英語です。', ja: '' }, noJapanese: '日本語版はまだありません。',
    colours: 'ご購入いただくと、全5色のPDFをダウンロードできます。', called: (list: string) => `販売サイトでの商品名：${list}`, choose: (option: string) => `商品ページで「${option}」をお選びください。`,
    sets: 'まとめて購入する', half: '1〜6月号（6冊）', full: '1〜12月号（全12冊）', sample: '1月分の無料サンプルを見る', sampleNote: (name: string) => `2027年1月の1か月分、35ページ、カラーはオートミールです。${name}のページから無料で受け取れます。`,
    refund: 'デジタル商品の性質上、提供が始まった後は、関係する法令が認める範囲で、お客様のご都合による返金が制限されます。ご購入の前に、プレビューと商品の内容をご確認ください。',
    soonText: 'まだ購入できる場所がありません。販売が始まると、ここに購入ボタンが表示されます。', stoppedText: '現在、販売を一時停止しています。すでにご購入いただいたファイルは、購入した販売サイトから引き続きダウンロードできます。', endedText: 'この商品の販売は終了しました。すでにご購入いただいたファイルは、購入した販売サイトから引き続きダウンロードできます。' },
} as const;
export const offerCopy = (locale: Locale) => copy[locale];

/** With `named` the button says which language's edition it buys: every one but a page's own. */
export const buttonLabel = (offer: Offer, locale: Locale, named = false) => offer.buttonLabel ?? (named && offer.language ? copy[locale].edition[offer.language](platforms[offer.platform].name) : copy[locale].buy(platforms[offer.platform].name));
/** The price line, or null when it is hidden. Never a promise of the amount charged. */
export function offerPrice(offer: Offer, locale: Locale): string | null {
  const t = copy[locale];
  if (offer.priceMode === 'hidden') return null;
  if (offer.priceMinor === null || !offer.currency) return t.at(platforms[offer.platform].name);
  if (offer.priceMinor === 0) return t.free;
  const money = moneyText(offer.priceMinor, offer.currency, locale);
  return offer.priceMode === 'from' ? t.from(money) : offer.priceMode === 'about' ? t.about(money) : money;
}
/** One short line for a card that stands for one or more products (the colours of a diary). */
export function cardOffer(list: readonly OfferView[], locale: Locale): string {
  const t = copy[locale], open = list.flatMap((view) => (view.state === 'on_sale' ? view.offers.slice(0, 1) : []));
  if (!open.length) return list.length && list.every((view) => view.state === 'ended') ? t.ended : list.length && list.every((view) => view.state === 'stopped' || view.state === 'ended') ? t.stopped : t.soon;
  const texts = new Set(open.map((offer) => offerPrice(offer, locale) ?? t.onSale(platforms[offer.platform].name)));
  return texts.size === 1 ? [...texts][0] : t.onSale(platforms[open[0].platform].name);
}
