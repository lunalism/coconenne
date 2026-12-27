// Studio → 다운로드: who downloaded and how often (DEC-082). Query parsing and the shapes returned by
// public.studio_download_attempts / public.studio_download_customers (migration 15). Pure: no I/O.

export const downloadResults = [
  ['verified', '전체 파일 수신 확인'],
  ['pending', '수신 확인 대기'],
  ['unverified', '확인 없이 종료'],
] as const;
export type DownloadResult = (typeof downloadResults)[number][0];

export type DownloadFilter = {
  /** Free text over customer name, email and order number; '' = no search. At most 100 characters. */
  search: string;
  result: DownloadResult | '';
  /** One customer's attempts (an auth user id), or ''. */
  customer: string;
  /** Page of the customer totals table (1-based). */
  customerPage: number;
  /** 'attempts' (the attempt list) or 'activity' (the download activity timeline). */
  view: 'attempts' | 'activity';
  /** Timeline order: oldest first (chronological, default) or newest first. */
  newestFirst: boolean;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (value: unknown) => (typeof value === 'string' ? value : '');

/** Unknown or malformed values are dropped, never errors; the search is trimmed and cut to 100 characters. */
export function parseDownloadFilter(query: Record<string, unknown>): DownloadFilter {
  const result = downloadResults.some(([key]) => key === one(query.result)) ? one(query.result) as DownloadResult : '';
  const customer = uuid.test(one(query.customer)) ? one(query.customer).toLowerCase() : '';
  const page = /^\d{1,5}$/.test(one(query.cpage)) ? Math.max(1, Number(one(query.cpage))) : 1;
  return { search: one(query.q).replace(/\s+/g, ' ').trim().slice(0, 100), result, customer, customerPage: page,
    view: one(query.view) === 'activity' ? 'activity' : 'attempts', newestFirst: one(query.order) === 'newest' };
}

/** The filter as URL parameters (empty values omitted), for links that must keep the current filters. */
export const downloadFilterQuery = (filter: Pick<DownloadFilter, 'search' | 'result' | 'customer'>) => ({
  q: filter.search || undefined, result: filter.result || undefined, customer: filter.customer || undefined,
});

export type DownloadCustomer = { id: string; name: string | null; email: string | null };
export type AttemptRpcRow = {
  id: string; order_number: string; title: string; state: 'issued' | 'transferring' | 'receipt_verified' | 'failed' | 'ambiguous';
  created_at: string; expires_at: string; received_at: string | null; customer: DownloadCustomer;
};
export type CustomerTotalsRow = DownloadCustomer & {
  orders: number; attempts: number; verified: number; last_received_at: string | null; last_attempt_at: string;
};
export type CustomerTotals = {
  total: number; totals: { customers: number; orders: number; attempts: number; verified: number }; rows: CustomerTotalsRow[];
};

/** How a missing name or email is shown: said plainly, never guessed from the other field. */
export const identityText = (customer: Pick<DownloadCustomer, 'name' | 'email'>) => ({
  // After an account is closed the sign-in address is a one-way code without '@' (never shown).
  name: customer.name ?? '이름 없음', email: customer.email && !customer.email.includes('@') ? '탈퇴한 회원' : customer.email ?? '이메일 없음', missingName: customer.name === null, missingEmail: customer.email === null,
});

/** The scope line above the customer totals: every active filter, in words. */
export function scopeText(rangeLabel: string, filter: DownloadFilter, productTitle: string | null) {
  const parts = [rangeLabel];
  if (productTitle) parts.push(`교재: ${productTitle}`);
  if (filter.result) parts.push(`결과: ${downloadResults.find(([key]) => key === filter.result)![1]}`);
  if (filter.search) parts.push(`검색: “${filter.search}”`);
  return parts.join(' · ');
}

// Download activity timeline (DEC-082, public.studio_download_activity).
export type ActivityKind = 'request' | 'receipt' | 'save';
export type ActivityRow = {
  kind: ActivityKind; id: string; at: string; attempt_id: string; order_number: string; title: string;
  state: AttemptRpcRow['state']; expires_at: string; customer: DownloadCustomer;
};
export type Activity = {
  total: number; counts: { events: number; requests: number; receipts: number; saves: number };
  /** The first recorded save click anywhere, or null: save clicks exist only from the release of tracking. */
  saves_since: string | null; rows: ActivityRow[];
};

/** Labels and where each event comes from. 'PDF 저장 클릭' says only that the button was pressed. */
export const activityKinds: Record<ActivityKind, { label: string; source: string; server: boolean }> = {
  request: { label: '파일 받기 요청', source: '서버 기록', server: true },
  receipt: { label: '파일 수신 완료', source: '서버 검증', server: true },
  save: { label: 'PDF 저장 클릭', source: '브라우저 보고', server: false },
};

const stampFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
/** A precise Korea time: "2026-12-13 15:57:31 KST". */
export function kstStamp(iso: string) {
  const parts = Object.fromEntries(stampFormat.formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second} KST`;
}
