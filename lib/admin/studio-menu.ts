// The grouped menu of Studio while products are sold on outside platforms. Pure module. It names only pages that exist: a part that was not
// built has no entry. Like every list of addresses here it authorizes nothing.
import { studioBase, studioCatalogPath, studioGoodsPublishPath, studioPath, studioPricingPath, studioRegisterPath, studioSettingsPath } from './paths.ts';

export type MenuPage = { name: string; href: string };
export type MenuEntry = { group: string; name: string; icon: string; pages: readonly MenuPage[]; /** Orders made on this site, before products were sold elsewhere. */ earlier?: boolean };
const at = (name: string, href: string): MenuPage => ({ name, href }), setting = (name: string, key: string) => at(name, `${studioSettingsPath}/${key}`);

/** `shop`: whether the preserved own shop may be opened (switch shop_studio). */
export const studioMenu = (shop: boolean): MenuEntry[] => [
  { group: '', name: '대시보드', icon: 'home', pages: [at('대시보드', studioBase)] },
  { group: '스토어', name: '상품 관리', icon: 'box', pages: [at('전체 상품', studioCatalogPath), at('상품 등록', studioRegisterPath), at('검수와 공개', studioGoodsPublishPath), at('상품 문구', studioPath('texts')), setting('카테고리', 'categories'), at('이전 상품 관리', studioPath('products'))] },
  { group: '스토어', name: '판매처 관리', icon: 'store', pages: [at('판매 링크', studioPath('links'))] },
  { group: '스토어', name: '가격 및 수익', icon: 'money', pages: [at('수익 계산기', studioPricingPath)] },
  { group: '웹사이트', name: '콘텐츠 관리', icon: 'page', pages: [at('홈페이지', studioPath('home')), at('프로젝트', studioPath('projects')), at('앱', studioPath('apps'))] },
  { group: '웹사이트', name: '미디어', icon: 'image', pages: [at('미디어', studioPath('media'))] },
  { group: '웹사이트', name: '다국어 관리', icon: 'globe', pages: [setting('언어 관리', 'languages')] },
  { group: '성장 및 분석', name: '방문 분석', icon: 'chart', pages: [at('방문 분석', studioPath('analytics'))] },
  { group: '성장 및 분석', name: '검색 및 AI 노출', icon: 'search', pages: [setting('검색·AI 노출', 'search')] },
  { group: '운영', name: '정책 관리', icon: 'doc', pages: [setting('정책 및 약관', 'policies'), setting('일본 법정표시', 'legal')] },
  { group: '운영', name: '사업자 정보', icon: 'case', pages: [setting('판매자·고객지원', 'seller'), setting('AI 고객상담', 'assistant')] },
  { group: '운영', name: '활동 기록', icon: 'time', pages: [at('변경 기록', studioPath('audit'))] },
  { group: '시스템', name: '설정', icon: 'settings', pages: [setting('사이트 운영', 'site'), setting('보안', 'security'), setting('판매 준비', 'readiness'), ...(shop ? [setting('영업일', 'holidays'), setting('개인정보·탈퇴', 'privacy')] : [])] },
  ...(shop ? [{ group: '기존 구매 관리', name: '기존 구매', icon: 'time', earlier: true, pages: [at('주문·입금', studioPath('orders')), at('환불', studioPath('refunds')), at('다운로드', studioPath('downloads'))] }] : []),
];

/** The entry and the page an address belongs to: the longest address it begins with. The editors of goods belong to the page that lists them. */
export function menuPlace(menu: readonly MenuEntry[], path: string): { entry: MenuEntry; page: MenuPage } | null {
  let best: { entry: MenuEntry; page: MenuPage } | null = null;
  for (const entry of menu) for (const page of entry.pages) {
    if (path !== page.href && !(page.href !== studioBase && path.startsWith(`${page.href}/`))) continue;
    if (!best || page.href.length > best.page.href.length) best = { entry, page };
  }
  return best;
}
