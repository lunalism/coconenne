// Studio → 설정 → 판매 준비: what visitors can buy and receive right now, in one list. Pure module with relative imports for node --test.
// Every row says what was read, and one of six things about it. What could not be read is “확인 불가”, never counted as open or as shut, and
// only what keeps a button from visitors is “판매 차단”: a missing text or a closed search is work to do, not a stop.
import { saleOf, worstOf, type LinkRow } from './links.ts';
import type { LanguageState } from './languages.ts';
import { sellsIn, type SaleControls } from '../commerce/controls.ts';
import { locales, type Locale } from '../i18n/config.ts';

export const openKinds = { block: '판매 차단', before: '오픈 전 확인', later: '오픈 뒤 개선', done: '완료', none: '해당 없음', unknown: '확인 불가' } as const;
export type OpenKind = keyof typeof openKinds;
export type OpenRow = { key: string; label: string; kind: OpenKind; detail: string; href?: string };
export type OpenFacts = {
  service: boolean; place: string; /** The server's own switches. */ linksOn: boolean; downloadsOn: boolean;
  /** Null: could not be read, and then visitors are offered nothing either. */ controls: SaleControls | null;
  languages: Record<Locale, LanguageState>; /** Paid products with a button on the pages of a language. */ selling: Record<Locale, number> | null;
  /** Files of this site that can be downloaded now, switches aside. */ freeFiles: readonly string[]; /** Free products whose outside page is known to open. */ freeOutside: number | null;
  links: readonly LinkRow[] | null; /** Places the list could not read. */ unread: readonly string[]; /** Registered as free and priced, or the other way round. */ freeMismatch: readonly string[];
  seller: { missing: number } | null; policies: { shown: number; all: number } | null; legal: { visible: boolean; /** Details of the seller that its text prints and that are empty. */ blank?: number } | null;
  search: { lock: 'not_the_real_site' | 'variable' | null; on: boolean; /** Null: the sitemap could not be made. */ pages: number | null } | null;
  assistant: { number: boolean; lookups: boolean } | null;
};
const names = { ko: '한국어', en: '영어', ja: '일본어' } as const;

export function openRows(facts: OpenFacts, base: string): OpenRow[] {
  const { controls, languages, links } = facts, at = (page: string) => `${base}/settings/${page}`, sales = `${base}/links`;
  const row = (key: string, label: string, kind: OpenKind, detail: string, href?: string): OpenRow => ({ key, label, kind, detail, href });
  const unread = (key: string, label: string, href?: string) => row(key, label, 'unknown', '저장된 상태를 읽지 못했습니다', href);

  const language = (code: Locale): OpenRow => {
    const label = `${names[code]} 화면의 유료 판매`, state = languages[code];
    if (state === 'unknown') return row(`sale-${code}`, label, 'unknown', '언어의 공개 상태를 읽지 못했습니다', at('languages'));
    if (state === 'private') return row(`sale-${code}`, label, 'none', '이 언어는 비공개라 상품 페이지도 구매 버튼도 없습니다', at('languages'));
    if (!facts.linksOn) return row(`sale-${code}`, label, 'block', '서버 설정에서 외부 판매 링크가 꺼져 있습니다', at('site'));
    if (!controls) return unread(`sale-${code}`, label, sales);
    if (!sellsIn(controls, code)) return row(`sale-${code}`, label, 'block', controls.all ? '이 언어의 구매 버튼을 꺼 두었습니다' : '전체 외부 판매를 꺼 두어 구매 버튼이 없습니다', sales);
    if (!facts.selling) return row(`sale-${code}`, label, 'unknown', '판매 상태를 읽지 못했습니다', sales);
    return facts.selling[code] ? row(`sale-${code}`, label, 'done', `구매 버튼이 있는 상품 ${facts.selling[code]}개`, sales) : row(`sale-${code}`, label, 'block', '구매 버튼이 있는 상품이 없습니다', sales);
  };

  const live = links?.filter((one) => one.state === 'live') ?? [], open = live.filter((one) => saleOf(one) === 'on_sale'), count = (check: string) => live.filter((one) => worstOf(one) === check).length;
  const bad = { link: count('link'), option: count('option'), price: count('price'), recheck: count('recheck'), unchecked: count('unchecked') }, free = facts.freeMismatch.length;
  const wrong = [bad.link && `링크 오류 ${bad.link}개`, bad.option && `옵션 불일치 ${bad.option}개`, bad.price && `가격 불일치 ${bad.price}개`, bad.recheck && `재검증 필요 ${bad.recheck}개`, bad.unchecked && `미검증 ${bad.unchecked}개`, free && `무료 표시와 가격이 맞지 않음 ${free}개 (${facts.freeMismatch.slice(0, 3).join(', ')}${free > 3 ? ' 외' : ''})`].filter(Boolean).join(' · ');

  return [
    row('place', '운영 환경과 판매 방식', facts.service ? 'done' : 'unknown', `${facts.place} · 외부 판매처에서 판매${facts.service ? '' : '. 아래는 이 사이트의 자료로 본 것이며, 운영 사이트의 상태는 여기서 알 수 없습니다'}`, at('site')),
    !facts.linksOn ? row('sale', '전체 외부 판매', 'block', '서버 설정에서 외부 판매 링크가 꺼져 있습니다', at('site')) : !controls ? unread('sale', '전체 외부 판매', sales)
      : controls.all ? row('sale', '전체 외부 판매', 'done', '켜짐', sales) : row('sale', '전체 외부 판매', 'block', '꺼 두었습니다. 세 언어의 유료 구매 버튼이 모두 닫혀 있습니다', sales),
    ...locales.map(language),
    !links || facts.unread.length ? row('products', '공개 상품과 판매 가능한 상품', 'unknown', `읽지 못한 자료가 있어 세지 않았습니다${facts.unread.length ? `: ${facts.unread.join(', ')}` : ''}`, sales)
      : row('products', '공개 상품과 판매 가능한 상품', !open.length ? 'block' : open.length < live.length ? 'before' : 'done', `공개 ${live.length}개 가운데 구매나 받기 버튼이 있는 상품 ${open.length}개`, sales),
    !links || facts.unread.length ? row('links', '구매 링크 검증과 가격', 'unknown', '읽지 못한 자료가 있어 세지 않았습니다', sales)
      : row('links', '구매 링크 검증과 가격', bad.link ? 'block' : wrong ? 'before' : 'done', bad.link ? `${wrong}. 링크 오류가 난 상품만 구매 버튼이 닫힙니다` : wrong || '공개 상품의 주소, 옵션, 가격이 마지막 확인과 같습니다', sales),
    !facts.downloadsOn ? row('free', '이 사이트의 무료 교재 받기', 'before', '서버 설정에서 꺼져 있습니다. 유료 판매는 막지 않습니다', at('site')) : !controls ? unread('free', '이 사이트의 무료 교재 받기', sales)
      : !controls.free ? row('free', '이 사이트의 무료 교재 받기', 'before', '꺼 두었습니다. 유료 판매는 막지 않습니다', sales)
      : facts.freeFiles.length ? row('free', '이 사이트의 무료 교재 받기', 'done', `받을 수 있는 파일: ${facts.freeFiles.join(', ')}`, sales) : row('free', '이 사이트의 무료 교재 받기', 'before', '켜져 있지만 받을 파일 주소가 설정되지 않았습니다', sales),
    !facts.linksOn ? row('outside-free', '외부 무료 상품 연결', 'before', '서버 설정에서 외부 판매 링크가 꺼져 있습니다', at('site')) : !controls ? unread('outside-free', '외부 무료 상품 연결', sales)
      : !controls.outside_free ? row('outside-free', '외부 무료 상품 연결', 'before', '꺼 두었습니다. 유료 판매는 막지 않습니다', sales)
      : facts.freeOutside === null ? row('outside-free', '외부 무료 상품 연결', 'unknown', '무료 상품의 상태를 읽지 못했습니다', sales) : row('outside-free', '외부 무료 상품 연결', facts.freeOutside ? 'done' : 'none', facts.freeOutside ? `연결된 무료 상품 ${facts.freeOutside}개` : '등록된 외부 무료 상품이 없습니다', sales),
    !facts.seller ? unread('seller', '판매자 정보', at('seller')) : row('seller', '판매자 정보', facts.seller.missing ? 'before' : 'done', facts.seller.missing ? `비어 있는 항목 ${facts.seller.missing}개. 아래 ‘사업자 정보’에 있습니다` : '필요한 항목이 모두 있습니다. 내용이 맞는지는 직접 확인해야 합니다', at('seller')),
    !facts.policies ? unread('policies', '정책', at('policies')) : row('policies', '정책', facts.policies.shown < facts.policies.all ? 'before' : 'done', `공개된 정책 ${facts.policies.shown} / ${facts.policies.all}`, at('policies')),
    languages.ja === 'private' ? row('legal', '일본 특정상거래법 표시', 'none', '일본어 사이트가 비공개입니다', at('legal')) : !facts.legal ? unread('legal', '일본 특정상거래법 표시', at('legal'))
      : row('legal', '일본 특정상거래법 표시', facts.legal.visible && !facts.legal.blank ? 'done' : 'before', `${facts.legal.visible ? '공개됨' : '일본어 사이트는 공개 중이지만 이 표시는 공개되지 않았습니다'}${facts.legal.blank ? ` · 비어 있는 사업자 정보 ${facts.legal.blank}개` : ''}`, at('legal')),
    !facts.search ? unread('search', '검색 노출과 사이트맵', at('search')) : facts.search.lock === 'not_the_real_site' ? row('search', '검색 노출과 사이트맵', 'none', `시험용 사이트라 항상 닫혀 있습니다${facts.search.pages === null ? '' : ` · 운영에서 켜면 알릴 후보 주소 ${facts.search.pages}개`}`, at('search'))
      : facts.search.pages === null ? row('search', '검색 노출과 사이트맵', 'unknown', '사이트맵에 넣을 주소를 읽지 못했습니다', at('search'))
      : row('search', '검색 노출과 사이트맵', facts.search.on ? 'done' : 'later', `${facts.search.on ? '열림' : facts.search.lock ? '서버 설정으로 닫혀 있습니다' : '닫혀 있습니다'} · 후보 주소 ${facts.search.pages}개. 검색엔진에 실제로 등록된 수가 아닙니다${facts.search.on ? '' : '. 판매는 막지 않습니다'}`, at('search')),
    !facts.assistant ? unread('assistant', 'AI 고객상담', at('assistant')) : row('assistant', 'AI 고객상담', facts.assistant.number && facts.assistant.lookups ? 'done' : 'later', `전화번호 ${facts.assistant.number ? '공개' : '비공개'} · 상품과 정책 조회 ${facts.assistant.lookups ? '켜짐' : '꺼짐'}. 판매와는 따로 움직입니다`, at('assistant')),
  ];
}
export const openCount = (rows: readonly OpenRow[]) => Object.fromEntries((Object.keys(openKinds) as OpenKind[]).map((kind) => [kind, rows.filter((row) => row.kind === kind).length])) as Record<OpenKind, number>;
