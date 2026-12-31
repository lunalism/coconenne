// What a draft still needs before it may be public, in the operator's words. The database decides (private.goods_missing, migration 37);
// this says the same beforehand, and tests/goods-check.test.ts holds the two together. Pure module.
import { checkOfferUrl } from '../commerce/offers.ts';
import { list, str, type Content, type GoodsKind } from '../content/content.ts';
import { isDiaryEdition, itemKeyOk, pdfRef } from './keys.ts';

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : 0);
const speaks = (value: unknown): 'ko' | 'en' | 'ja' | null => (value === 'ko' || value === 'en' || value === 'ja' ? value : null);
const url = (value: unknown) => checkOfferUrl('gumroad', value).ok;
/** `series` the content of a series that is public (or goes public with it), `item` whether the product is. */
export type Around = { series: (key: string) => Content | null; item: (key: string) => boolean };

export function goodsMissing(kind: GoodsKind, key: string, content: Content, around: Around): string[] {
  const s = content.shared, out: string[] = [], words = (code: 'ko' | 'en' | 'ja', name: string) => str(content[code]?.[name]);
  if (kind === 'category') {
    if (!words('ko', 'title')) out.push('title');
    if (s.shelf !== 'books' && s.shelf !== 'diaries') out.push('shelf');
  } else if (kind === 'collection') {
    if (!words(speaks(s.explanation) ?? 'ko', 'title')) out.push('title');
    if (!str(s.category)) out.push('category');
    const urls = new Set<string>(), ranges = new Set<string>();
    for (const n of [1, 2, 3] as const) {
      const to = str(s[`bundle${n}_url`]), count = whole(s[`bundle${n}_count`]), range = `${whole(s[`bundle${n}_from`]) || 1}+${count}`;
      if (!to) continue;
      if (!url(to) || count < 2 || whole(s[`bundle${n}_price`]) < 1 || urls.has(to) || ranges.has(range)) out.push(`bundle${n}`);
      urls.add(to); ranges.add(range);
    }
  } else if (kind === 'item') {
    const within = str(s.collection), series = within ? around.series(within) : null;
    if (!itemKeyOk(key)) out.push('key');
    if (within ? !series : !str(s.category)) out.push(within ? 'collection' : 'category');
    const own = speaks(s.explanation) ?? speaks(series?.shared.explanation);
    if ((own ? [own] : (['ko', 'en', 'ja'] as const)).some((code) => !words(code, 'title') || !words(code, 'summary'))) out.push('text');
    if (!str(s.cover_media)) out.push('cover');
  } else {
    const parent = pdfRef(key)?.parent, shown = list(s.page_media), numbers = list(s.page_numbers), pages = whole(s.pages);
    if (!parent) out.push('key'); else if (!isDiaryEdition(parent) && !around.item(parent)) out.push('item');
    if (pages < 1) out.push('pages');
    if (!shown.length) out.push('preview'); else if (numbers.length !== shown.length || numbers.some((page) => !/^[1-9]\d{0,3}$/.test(page) || Number(page) > pages)) out.push('page_numbers');
    if (s.original_ok !== true) out.push('original');
    if (s.licence_ok !== true) out.push('licence');
    if (s.sale_state === 'on_sale') {
      if (!url(s.sale_url)) out.push('sale_url');
      if (typeof s.price_minor !== 'number') out.push('price');
      if (s.sale_ok !== true) out.push('sale_ok');
    } else if (s.sale_state !== 'stopped' && s.sale_state !== 'ended') out.push('sale_state');
  }
  return out;
}
export const missingWords: Readonly<Record<string, string>> = { title: '이름', shelf: '보이는 곳', category: '상품 분류', bundle1: '세트 1의 주소·권수·가격', bundle2: '세트 2의 주소·권수·가격 (다른 세트와 겹치지 않게)', bundle3: '세트 3의 주소·권수·가격 (다른 세트와 겹치지 않게)', key: '쓸 수 있는 주소 이름', collection: '공개된 시리즈', text: '이름과 소개 (진열할 언어)', cover: '표지',
  item: '공개된 상품', pages: '전체 페이지 수', preview: '공개할 내지', page_numbers: '내지의 PDF 쪽 번호', original: '최종 PDF 확인', licence: '이용 조건 확인', sale_url: 'Gumroad 주소', price: '가격', sale_ok: '구매 주소와 가격 확인', sale_state: '판매 상태', number: '숫자 칸' };
export const missingText = (codes: readonly string[]) => codes.map((code) => missingWords[code] ?? code).join(', ');

export type CheckLine = { name: string; state: 'done' | 'missing' | 'none'; note?: string };
const languages = [['ko', '한국어'], ['en', '영어'], ['ja', '일본어']] as const;
/** The list on a product's own Studio page. A language whose homepage does not show the product is “해당 없음”, not a gap. */
export function completeness(item: Content, series: Content | null, pdfs: readonly { language: string; content: Content }[]): CheckLine[] {
  const own = speaks(item.shared.explanation) ?? speaks(series?.shared.explanation), all = (test: (content: Content) => boolean) => pdfs.length > 0 && pdfs.every(({ content }) => test(content)), line = (name: string, ok: boolean, note?: string): CheckLine => ({ name, state: ok ? 'done' : 'missing', note });
  return [...languages.map(([code, name]): CheckLine => (own && own !== code ? { name: `${name} 상품 소개`, state: 'none', note: `${name} 홈페이지에는 진열하지 않습니다` } : line(`${name} 상품 소개`, !!str(item[code]?.title) && !!str(item[code]?.summary)))),
    line('표지', !!str(item.shared.cover_media)), line('PDF 판본', pdfs.length > 0),
    line('실제 내지 미리보기', all(({ shared }) => list(shared.page_media).length > 0 && list(shared.page_numbers).length === list(shared.page_media).length)), line('내지 설명', all((content) => { const code = own ?? 'ko', text = list(content[code]?.page_text); return text.length > 0 && text.every((entry) => entry.replace('|', '').trim()); }), '없어도 공개할 수 있습니다'),
    line('최종 PDF 확인', all(({ shared }) => shared.original_ok === true)), line('Gumroad 주소 확인', all(({ shared }) => url(shared.sale_url) && shared.sale_ok === true)), line('가격 확인', all(({ shared }) => typeof shared.price_minor === 'number' && shared.sale_ok === true)), line('이용 조건 확인', all(({ shared }) => shared.licence_ok === true))];
}
