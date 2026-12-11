// Server-side pagination and sorting for Studio lists, plus display helpers. Lists are paged in the
// database (offset/limit with an exact count); the page's aggregates come from studio_metrics and never
// depend on the page shown.

export const PAGE_SIZE = 25;
const MAX_PAGE = 10_000;

/** 1-based page number from the query; anything else is page 1. */
export function parsePage(value: unknown) {
  const page = typeof value === 'string' && /^\d{1,5}$/.test(value) ? Number(value) : 1;
  return Math.min(Math.max(page, 1), MAX_PAGE);
}

export const lastPage = (total: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(total / size));
/** Inclusive row offsets for a page (PostgREST .range(from, to)). */
export const pageRows = (page: number, size = PAGE_SIZE) => ({ from: (page - 1) * size, to: page * size - 1 });

export type SortOption = { key: string; column: string; ascending: boolean; label: string };

/** Allowed sorts per list. The first entry is the default (the open queue uses oldest first). */
export const sorts = {
  orders: [
    { key: 'created_desc', column: 'created_at', ascending: false, label: '주문 시각 최신순' },
    { key: 'created_asc', column: 'created_at', ascending: true, label: '주문 시각 오래된순' },
    { key: 'amount_desc', column: 'price_krw', ascending: false, label: '금액 큰 순' },
    { key: 'amount_asc', column: 'price_krw', ascending: true, label: '금액 작은 순' },
  ],
  downloads: [
    { key: 'created_desc', column: 'created_at', ascending: false, label: '시도 시각 최신순' },
    { key: 'created_asc', column: 'created_at', ascending: true, label: '시도 시각 오래된순' },
  ],
  audit: [
    { key: 'occurred_desc', column: 'id', ascending: false, label: '최신순' },
    { key: 'occurred_asc', column: 'id', ascending: true, label: '오래된순' },
  ],
} satisfies Record<string, SortOption[]>;

export type ListName = keyof typeof sorts;

export function parseSort(list: ListName, value: unknown, fallback?: string): SortOption {
  const options: SortOption[] = sorts[list];
  return options.find((option) => option.key === value) ?? options.find((option) => option.key === fallback) ?? options[0];
}

/** "365일 일본어 바른 글씨 습관 — 12월호" → issue "12월호", series "365일 일본어 바른 글씨 습관". */
export function issueTitle(title: string) {
  const split = title.lastIndexOf(' — ');
  if (split < 0) return { issue: title, series: null as string | null };
  return { issue: title.slice(split + 3), series: title.slice(0, split) };
}

const parts = (instant: string) => {
  const kst = new Date(Date.parse(instant) + 9 * 3600_000).toISOString();
  return { year: kst.slice(0, 4), month: Number(kst.slice(5, 7)), day: Number(kst.slice(8, 10)), time: kst.slice(11, 16), seconds: kst.slice(11, 19), date: kst.slice(0, 10) };
};

/** Short KST label: "12.11 14:05" in the current Seoul year, "2025.12.11 14:05" otherwise. */
export function shortKst(instant: string, now = new Date()) {
  const p = parts(instant);
  const thisYear = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 4);
  return `${p.year === thisYear ? '' : `${p.year}.`}${p.month}.${p.day} ${p.time}`;
}

/** Exact KST time for titles and expanded details: "2026-12-11 14:05:33 KST". */
export const exactKst = (instant: string) => { const p = parts(instant); return `${p.date} ${p.seconds} KST`; };
