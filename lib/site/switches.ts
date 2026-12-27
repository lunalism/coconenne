// How the site sells, and which parts of it are open. Pure module (node --test).
//
// external (default): the creative studio. Nobody but the operator signs in; paid products are bought on an outside platform
//   (Gumroad first). Library, orders, refunds and account pages answer 404 and their actions refuse.
// commerce: the site's own members, orders and payments, as preserved in commerce-v1.0.0-rc.1.
// The database refuses new orders and new members on its own as well (migration 24), so a switch here is never the only lock.
type Env = Record<string, string | undefined>;
export type SalesMode = 'external' | 'commerce';
export const salesMode = (env: Env = process.env): SalesMode => (env.COCONENNE_SALES_MODE?.trim() === 'commerce' ? 'commerce' : 'external');

export const switchLabels = {
  new_members: '신규 일반 회원가입',
  visitor_login: '일반 방문자 로그인 메뉴',
  member_login: '기존 회원 로그인',
  admin_login: '관리자 로그인',
  own_orders: '신규 자체 주문',
  bank_transfer: '계좌이체 신규 주문',
  card_checkout: '카드 결제 (Paddle)',
  external_links: '외부 판매 링크',
  free_downloads: '무료 교재 다운로드',
  library: '기존 고객 내 서재',
  refunds: '기존 구매자 환불 접수',
  closure: '회원 탈퇴',
  file_checks: '유료 파일 업로드·검증',
  shop_studio: '스튜디오의 주문·환불·결제 관리',
} as const;
export type SwitchName = keyof typeof switchLabels;
export const switchNames = Object.keys(switchLabels) as SwitchName[];
export type Switches = Record<SwitchName, boolean>;

const off: Record<SalesMode, readonly SwitchName[]> = {
  external: ['new_members', 'visitor_login', 'own_orders', 'bank_transfer', 'card_checkout', 'file_checks', 'member_login', 'library', 'refunds', 'closure', 'shop_studio'],
  commerce: ['external_links'],
};

/**
 * The mode's own settings, then single changes from COCONENNE_SWITCHES, e.g. “library=off, closure=off”. Unknown names
 * and values are ignored. A way to pay needs own orders; everything a member can do needs the member login.
 */
export function switchesFrom(env: Env = process.env): Switches {
  const mode = salesMode(env);
  const out = Object.fromEntries(switchNames.map((name) => [name, !off[mode].includes(name)])) as Switches;
  for (const part of (env.COCONENNE_SWITCHES ?? '').split(',')) {
    const [name, value] = part.split('=').map((text) => text.trim());
    if (Object.hasOwn(switchLabels, name) && (value === 'on' || value === 'off')) out[name as SwitchName] = value === 'on';
  }
  if (!out.own_orders) out.bank_transfer = out.card_checkout = false;
  if (!out.member_login) out.new_members = out.library = out.refunds = out.closure = false;
  return out;
}
export const switchedOn = (name: SwitchName, env: Env = process.env) => switchesFrom(env)[name];

/** Page sections that do not exist while members cannot sign in (proxy.ts answers 404 in every language). */
export const closedSections = (on: Switches): readonly string[] => [
  ...(on.library ? [] : ['library', 'orders']), ...(on.member_login ? [] : ['account']), ...(on.own_orders ? [] : ['checkout'])];
