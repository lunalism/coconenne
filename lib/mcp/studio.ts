// Studio → 설정 → AI 고객상담 (migration 33): what the operator sees. Pure module.
import type { CheckRow } from './products.ts';

export const mcpFlags = ['enabled', 'products', 'prices', 'sale', 'policies', 'support'] as const;
export type McpFlag = (typeof mcpFlags)[number];
export type McpSettings = Record<McpFlag, boolean>;
export const mcpFlagLabels: Record<McpFlag, { name: string; about: string }> = {
  enabled: { name: 'AI 상담 정보 조회 전체', about: '끄면 아래 설정과 관계없이 아무것도 조회할 수 없습니다. 홈페이지와 전화 통화는 그대로입니다.' },
  products: { name: '상품 정보', about: '상품 찾기, 파일 언어와 구성' }, prices: { name: '가격', about: '상품과 옵션의 표시 가격' }, sale: { name: '판매 상태와 구매 안내', about: '구매할 수 있는지, 구매하거나 받는 주소' },
  policies: { name: '정책', about: '지금 시행 중인 정책과 일본 법정표시. 고객지원 연락처가 꺼져 있으면 정책 속 연락처와 사업자 정보도 빼고 답합니다' }, support: { name: '고객지원 연락처', about: '이메일, 대표전화, 공개한 사업자 정보' } };
export const mcpOff: McpSettings = { enabled: false, products: false, prices: false, sale: false, policies: false, support: false };
export const mcpSettingsFrom = (data: unknown): McpSettings | null => data && typeof data === 'object' && mcpFlags.every((flag) => typeof (data as McpSettings)[flag] === 'boolean') ? Object.fromEntries(mcpFlags.map((flag) => [flag, (data as McpSettings)[flag]])) as McpSettings : null;
/** What a question gets an answer about right now. Null settings: they could not be read, so everything is refused. */
export const mcpAnswers = (now: McpSettings | null, keys: number) => (now?.enabled && keys > 0 ? mcpFlags.filter((flag) => flag !== 'enabled' && now[flag]) : []);
export const mcpChanges = (before: McpSettings, after: McpSettings) => mcpFlags.filter((flag) => before[flag] !== after[flag]).map((flag) => `${mcpFlagLabels[flag].name}: ${after[flag] ? '켜기' : '끄기'}`);

export type McpData = { settings: { id: number; data: unknown; note: string | null; restored_from: number | null; at: string }[]; keys: { id: number; label: string; at: string; last_used_at: string | null; revoked_at: string | null; expires_at?: string | null }[];
  days: { day: string; tool: string; n: number }[]; refusals: { kind: string; n: number; last_at: string }[]; policies: { slug: string; locale: string; version: number; in_force: boolean }[]; check: { at: string; rows: CheckRow[] } | null };
export const mcpRefusals: Record<string, string> = { denied: '맞지 않는 키', limited: '1분 조회 한도 초과', off: '꺼진 항목을 물음', unknown: '알 수 없는 요청' };
export const mcpToolNames: Record<string, string> = { connect: '연결 확인', search_products: '상품 찾기', get_product_details: '상품 정보', get_product_price: '가격', get_sale_status: '판매 상태', get_purchase_info: '구매 안내', get_policy: '정책', get_support_info: '고객지원' };
/** How long a new key may work. The operator chooses each time: a real connection that ends unnoticed is as bad as a test key that never ends. */
export const mcpKeyDays: readonly { days: number | null; name: string }[] = [{ days: 14, name: '14일 (시험용)' }, { days: 30, name: '30일' }, { days: 90, name: '90일' }, { days: 365, name: '1년' }, { days: null, name: '만료 없음' }];
export const mcpKeyState = (key: McpData['keys'][number], now: Date) => key.revoked_at ? 'revoked' as const : key.expires_at && new Date(key.expires_at) <= now ? 'expired' as const : 'active' as const;
export function mcpUsage(days: McpData['days']) {
  const sum = (rows: McpData['days']) => rows.reduce((total, row) => total + row.n, 0), lookups = days.filter((row) => row.tool !== 'connect');
  return { requests: sum(days), lookups: sum(lookups), byTool: Object.entries(Object.groupBy(days, (row) => row.tool)).map(([tool, rows]) => ({ tool, n: sum(rows!) })).sort((a, b) => b.n - a.n) };
}
/** Rows of the last look at the store whose site price is still the one compared. */
export function mcpCheckState(check: McpData['check'], now: (row: CheckRow) => number | null | undefined) {
  const rows = check?.rows ?? [], changed = rows.filter((row) => now(row) !== row.site), standing = rows.filter((row) => now(row) === row.site), of = (result: CheckRow['result']) => standing.filter((row) => row.result === result);
  return { same: of('same').length, different: of('different'), missing: of('missing'), unknown: of('unknown').length, changed: changed.length };
}
