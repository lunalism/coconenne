// What 特定商取引法に基づく表記 should say, held against its text and the details saved in Studio. Pure module with relative imports for node --test.
// It sorts the rows for the operator. It does not say whether the law applies to this shop: no row is ever called lawful.
import { sellerFields, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import { policyTexts } from './content.ts';
import type { PolicyText } from './types.ts';

export const legalKinds = { must: '필수', when: '조건부', advise: '권장', ask: '전문가 확인 필요' } as const;
export type LegalKind = keyof typeof legalKinds;
export const legalStates = { ok: '있음', blank: '값이 비어 있음', missing: '항목 없음', typed: '직접 적은 글', none: '해당할 때만', ask: '확인 필요' } as const;
export type LegalItemState = keyof typeof legalStates;
type Item = { key: string; label: string; kind: LegalKind; /** The row of the page, by its address. */ clause?: string; /** Details that the row prints. */ seller?: readonly SellerKey[]; token?: string; note: string };
/** In the order of the page. */
export const legalItems: readonly Item[] = [
  { key: 'name', label: '판매사업자 명칭', kind: 'must', clause: 'maker', seller: ['business_name'], token: 'business.name', note: '개인사업자는 상호만 적어서는 부족합니다. 아래 책임자 칸에 대표자의 공식 이름이 함께 나와야 합니다.' },
  { key: 'representative', label: '대표자·운영 책임자', kind: 'must', clause: 'representative', seller: ['representative'], token: 'business.representative', note: '책임자 표시 의무는 법인에 대한 것입니다. 개인사업자는 이 칸이 공식 이름을 밝히는 자리입니다.' },
  { key: 'address', label: '사업자 소재지', kind: 'must', clause: 'address', seller: ['address'], token: 'business.address', note: '실제로 일하는 곳의 주소입니다. 한국 주소도 그대로 적습니다.' },
  { key: 'phone', label: '전화번호', kind: 'must', clause: 'phone', seller: ['support_phone'], token: 'support.phone', note: '확실히 연락되는 번호여야 합니다. 요청하면 바로 알려 준다고 적고 생략하는 방법이 있지만, 그때도 알려 줄 번호가 있어야 합니다.' },
  { key: 'contact', label: '이메일과 고객지원', kind: 'when', clause: 'contact', seller: ['support_email'], token: 'support.email', note: '광고 메일을 보낼 때는 의무입니다. 보내지 않아도 문의할 길로 적어 두는 편이 좋습니다.' },
  { key: 'price', label: '판매가격과 통화', kind: 'must', clause: 'price', note: '가격과 통화가 상품 페이지에 보여야 합니다.' },
  { key: 'extra', label: '세금과 추가 비용', kind: 'when', clause: 'extra-costs', note: '상품 가격 말고 고객이 내는 돈이 있으면 그 내용을 적습니다.' },
  { key: 'method', label: '결제 수단', kind: 'must', clause: 'payment-method', note: '판매처의 결제 화면에서 고를 수 있는 방법입니다.' },
  { key: 'time', label: '결제 시기', kind: 'must', clause: 'payment-time', note: '언제 결제되는지 적습니다.' },
  { key: 'delivery', label: '상품 제공 시기', kind: 'must', clause: 'delivery-time', note: '기간이나 기한이 드러나야 합니다.' },
  { key: 'how', label: '제공 방법과 다운로드 조건', kind: 'advise', clause: 'delivery-method', note: '파일을 어디에서 받는지 적습니다.' },
  { key: 'returns', label: '취소·환불과 파일 오류 대응', kind: 'must', clause: 'returns', note: '반품을 받는지와 조건을 분명히 적습니다. “문의해 주시면 상담합니다”만으로는 부족합니다. 책임 범위를 따로 정했다면 그 내용도 적습니다.' },
  { key: 'environment', label: '이용 환경과 필요한 프로그램', kind: 'when', clause: 'environment', note: '소프트웨어 거래에는 의무입니다. PDF에도 해당하는지는 확인하지 못했습니다.' },
  { key: 'limits', label: '판매 수량·신청 기간·특별 조건', kind: 'when', note: '판매 기간이나 수량을 정했을 때만 적습니다. 정하지 않았다면 없어도 됩니다.' },
  { key: 'seller', label: '판매처와 맺는 계약 구조', kind: 'ask', clause: 'store', note: '누가 일본법의 판매업자인지는 판매처마다 다르게 볼 수 있습니다. 아래 판매처별 조건을 함께 확인해 주세요.' },
  { key: 'checkout', label: '최종 구매 확인 화면', kind: 'ask', note: '이 사이트에는 결제 화면이 없습니다. 판매처의 결제 화면에 금액, 결제 시기, 제공 시기, 환불 조건이 나오는지는 그 화면에서 확인해야 합니다.' },
];
export type LegalLine = Item & { state: LegalItemState };
/** One line per thing to show. `text` null: nothing is written yet. `seller` null: the details could not be read, and nothing is said of them. */
export function legalLines(text: PolicyText | null, seller: SellerValues | null): LegalLine[] {
  return legalItems.map((item) => {
    const clause = item.clause ? text?.clauses.find(({ id }) => id === item.clause) : undefined, words = clause ? policyTexts({ title: '', description: '', summary: [], clauses: [clause] }).join('\n') : '';
    const state: LegalItemState = item.kind === 'ask' ? 'ask' : !clause ? (item.kind === 'must' ? 'missing' : 'none') : item.token && !words.includes(`{{${item.token}}}`) ? 'typed' : seller && item.seller?.some((key) => !seller[key]) ? 'blank' : 'ok';
    return { ...item, state };
  });
}
/** Of the rows always asked for: how many are there with their value. */
export const legalDone = (lines: readonly LegalLine[]) => { const must = lines.filter((line) => line.kind === 'must'); return { done: must.filter((line) => line.state === 'ok').length, all: must.length, lacking: must.filter((line) => line.state !== 'ok').map((line) => line.label) }; };

const name = (key: SellerKey) => sellerFields[key].label.replace(' (선택)', ''), digits = (value: string) => value.replace(/\D/g, '').replace(/^82/, '0');
/** What is written by hand and differs from the saved details. The value itself is not repeated here. */
export function legalMismatches(text: PolicyText | null, seller: SellerValues | null): string[] {
  if (!text || !seller) return [];
  const words = policyTexts(text).join('\n'), out: string[] = [], mails = words.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [], phones = words.match(/(?:\+82[ -]?|\b0)\d{1,3}[ -]\d{3,4}[ -]\d{4}\b/g) ?? [];
  if (mails.some((mail) => mail.toLowerCase() !== seller.support_email?.toLowerCase())) out.push(`글에 직접 적은 이메일이 저장된 ${name('support_email')}과 다릅니다.`);
  if (phones.some((phone) => digits(phone) !== digits(seller.support_phone ?? ''))) out.push(`글에 직접 적은 전화번호가 저장된 ${name('support_phone')}와 다릅니다.`);
  return out;
}
/** Japanese spellings that were not saved: the page prints the English one, else the Korean one. Nothing is translated here. */
export const japaneseGaps = (seller: SellerValues | null): string[] => (seller ? (['business_name_ja', 'representative_ja', 'address_ja'] as const).filter((key) => !seller[key]).map(name) : []);

/** What changes with the store. Read from each store's own terms; who the seller is under Japanese law stays a question for an expert. */
export const storeTerms: readonly { store: string; who: string; buyer: string; page: string }[] = [
  { store: 'Gumroad', who: 'Gumroad 약관은 Gumroad를 재판매자이자 결제상의 판매자로 정합니다.', buyer: '결제, 세금, 영수증, 결제 환불은 Gumroad가 처리합니다.', page: '상품을 만든 사람과 결제를 맡은 회사를 나눠 적습니다. 지금 준비된 글이 이 구조입니다.' },
  { store: 'BOOTH', who: 'BOOTH 약관은 구매자와 상점 주인이 직접 거래한다고 정합니다. BOOTH는 계약 당사자가 아니고 대금을 대신 받습니다.', buyer: '상품 제공과 하자 대응은 상점 주인이 맡습니다.', page: 'BOOTH에서 판매하는 상품이 있으면 판매자, 결제, 제공, 환불 칸을 판매처별로 나눠 적어야 합니다. BOOTH 상점 안의 표시는 그쪽에서 따로 관리합니다.' },
];
