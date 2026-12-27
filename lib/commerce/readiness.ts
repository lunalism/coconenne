// One sale-readiness vocabulary for the storefront, footer and Studio. The rule itself lives in SQL
// (private.product_blockers + an active payment account, exposed as public.catalog_sale and enforced
// again by public.place_order); this module only turns its answers into display state and copy.
// A price alone never makes a product orderable.
// Relative .ts import so node --test can load this module.
import { isIssueSlug } from '../catalog.ts';
import { colourLabel } from './diary.ts';
import type { OfferView } from './offers.ts';

export { isIssueSlug };

export type SaleRow = {
  slug: string; title?: string; description?: string | null; cover_path?: string | null; sort_order?: number;
  price_krw: number | null; orderable: boolean; reason: string | null;
  category?: string | null; category_name?: string | null;
  duration_months?: number | null; dated?: boolean | null; year_from?: number | null; month_from?: number | null; year_to?: number | null;
  month_to?: number | null; colour?: string | null; issue_year?: number | null; issue_month?: number | null;
  /** Series an operator assigned (DEC-069), e.g. 'coconenne-diary'; null for a standalone product. */
  series?: string | null;
};
/** Optional diary details (never part of the URL). Months are set only when both ends are known. */
export type DiaryDetails = { durationMonths: number | null; dated: boolean | null; yearFrom: number | null; monthFrom?: number | null;
  yearTo: number | null; monthTo?: number | null; colour: string | null };
/** Optional workbook issue: its month, and a year only when the content states one. */
export type IssueDetails = { year: number | null; month: number | null };
export type SaleItem = {
  slug: string; title: string; description: string | null; coverPath: string | null; sortOrder: number;
  price: number | null; orderable: boolean; reason: string | null;
  /** Category code (handwriting, diary, font, …) and its display name. */
  category: string; categoryName: string; diary: DiaryDetails; issue: IssueDetails;
  /** Explicit series membership (DEC-069); never inferred from category, duration or title. */
  series: string | null;
  /** Selling on outside platforms: what this page's language offers, and its line on a card. Absent when the site sells by itself. */
  outside?: { view: OfferView; text: string };
};

/** Customer-facing reason a published product cannot be ordered yet. No deadlines or promises. */
export const saleReasons: Record<string, string> = {
  not_published: '아직 판매를 시작하지 않은 교재입니다.',
  no_price: '가격이 정해지지 않아 아직 주문을 받지 않습니다.',
  no_description: '교재 소개가 준비되지 않아 아직 주문을 받지 않습니다.',
  no_cover: '교재 표지가 준비되지 않아 아직 주문을 받지 않습니다.',
  no_file: '교재 파일이 준비되지 않아 아직 주문을 받지 않습니다.',
  file_unverified: '교재 파일 확인이 끝나지 않아 아직 주문을 받지 않습니다.',
  no_purchase_notice: '구매 안내가 확정되지 않아 아직 주문을 받지 않습니다.',
  no_download_notice: '다운로드 안내가 확정되지 않아 아직 주문을 받지 않습니다.',
  no_payment_account: '입금 계좌가 준비되지 않아 지금은 계좌이체 주문을 받지 않습니다.',
  not_sellable: '이 상품은 아직 판매하지 않습니다.',
};

/** Studio wording for the same blockers (operator checklist). */
export const blockerLabels: Record<string, string> = {
  not_published: '공개 상태 아님',
  no_price: '가격 없음',
  no_description: '소개 없음',
  no_cover: '표지 없음',
  no_file: '파일 버전 없음',
  file_unverified: '파일 검증 미통과',
  no_purchase_notice: '구매 안내 없음',
  no_download_notice: '다운로드 안내 없음',
  no_payment_account: '사용 중인 입금 계좌 없음',
  not_sellable: '판매할 수 없는 분류 (폰트 판매 미지원)',
};

export function saleItems(rows: readonly SaleRow[]): Map<string, SaleItem> {
  return new Map(rows.map((row) => [row.slug, {
    slug: row.slug, title: row.title ?? row.slug, description: row.description ?? null, coverPath: row.cover_path ?? null,
    sortOrder: Number.isInteger(row.sort_order) ? row.sort_order as number : 1000,
    price: Number.isInteger(row.price_krw) && (row.price_krw as number) > 0 ? row.price_krw : null,
    orderable: row.orderable === true && Number.isInteger(row.price_krw) && (row.price_krw as number) > 0,
    reason: row.orderable === true ? null : row.reason ?? 'not_published',
    category: row.category ?? 'handwriting', categoryName: row.category_name ?? '손글씨 교재',
    diary: { durationMonths: row.duration_months ?? null, dated: row.dated ?? null, yearFrom: row.year_from ?? null, monthFrom: row.month_from ?? null,
      yearTo: row.year_to ?? null, monthTo: row.month_to ?? null, colour: row.colour ?? null },
    issue: { year: row.issue_year ?? null, month: row.issue_month ?? null },
    series: typeof row.series === 'string' && /^[a-z][a-z0-9-]{1,39}$/.test(row.series) ? row.series : null,
  }]));
}

/** Why a product is not orderable, for the issue page. Unknown state never offers ordering. */
export function saleReasonText(item: SaleItem | undefined, known: boolean) {
  if (!known) return '지금은 판매 정보를 확인할 수 없어 주문을 받지 않습니다.';
  if (!item) return saleReasons.no_price; // not published (drafts are invisible), e.g. price undecided
  return saleReasons[item.reason ?? ''] ?? saleReasons.not_published;
}

/** Footer line: counts only products that are orderable right now. */
export function availabilityLine(slugs: readonly string[], items: ReadonlyMap<string, Pick<SaleItem, 'slug' | 'orderable'>>, known: boolean, freeReady: boolean, how = ' · 계좌이체') {
  const onSale = slugs.filter((slug) => items.get(slug)?.orderable).length;
  const monthly = !known ? '월간 교재 판매 정보 확인 중'
    : onSale === 0 ? `월간 교재 ${slugs.length}권 판매 준비 중`
    : onSale === slugs.length ? `월간 교재 ${slugs.length}권 판매 중${how}`
    : `월간 교재 ${onSale}권 판매 중 · ${slugs.length - onSale}권 준비 중`;
  // Products registered in Studio (other categories, or workbooks beyond the issues) count only when orderable.
  const others = known ? [...items.values()].filter((item) => !slugs.includes(item.slug) && item.orderable).length : 0;
  return `${monthly}${others ? ` · 다른 상품 ${others}개 판매 중` : ''} · ${freeReady ? '무료 교정 워크북 배포 중' : '무료 교정 워크북 배포 준비 중'}`;
}

/** Depositor name as the bank shows it: 1–40 characters after trimming. */
export function depositorName(value: unknown) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  return text.length >= 1 && text.length <= 40 ? text : null;
}

/** Whole-won price from a form field; null if not a positive integer within bounds. */
export function wonAmount(value: unknown) {
  const text = typeof value === 'string' ? value.replace(/[,\s원₩]/g, '') : '';
  if (!/^\d{1,8}$/.test(text)) return null;
  const amount = Number(text);
  return amount >= 1 && amount <= 10_000_000 ? amount : null;
}

/**
 * Public URL of a product cover: site assets (/covers/…) as they are, uploaded covers from the public
 * product-covers bucket. Anything else is refused (no arbitrary remote images).
 */
export function coverUrl(path: string | null, supabaseUrl: string | undefined) {
  if (!path) return null;
  if (/^\/covers\/[A-Za-z0-9._-]{1,100}$/.test(path)) return path;
  if (/^products\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,100}$/.test(path) && supabaseUrl && /^https?:\/\//.test(supabaseUrl)) {
    return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/product-covers/${path}`;
  }
  return null;
}

/**
 * Canonical page of a product: the 12 monthly issues keep /books/<slug> (built-in pages with previews);
 * every other product is rendered from its database row at /products/<slug>. Slugs never change.
 */
export const productPath = (slug: string) => (isIssueSlug(slug) ? `/books/${slug}` : `/products/${slug}`);
/** Separate checkout page of a diary SKU (DEC-075). Workbooks keep their inline order form. */
export const checkoutPath = (slug: string) => `/checkout/${slug}`;

/** Published products of one category without a built-in page, in display order (catalog lists). */
export function extraProducts(items: ReadonlyMap<string, SaleItem>, category: string) {
  return [...items.values()].filter((item) => item.category === category && !isIssueSlug(item.slug))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug));
}

/** Public catalog of a category, if it has one (fonts have the FUMIUNE brand page, not a product list). */
export const catalogPathFor = (category: string) => (category === 'handwriting' ? '/books' : category === 'diary' ? '/diaries' : null);

/** Format of the URL a new product will get, shown before saving (nothing is reserved). */
export const urlExample = (category: string) => `/products/${category}-000001`;
/** New-product slug shape: category code, hyphen, at least six digits. */
export const generatedSlug = /^[a-z][a-z0-9]{1,19}-\d{6,}$/;

/** Diary facts for the product page, only those that are set. */
export function diaryFacts(diary: DiaryDetails): string[] {
  const facts: string[] = [];
  if (diary.dated === true) {
    const range = diary.yearFrom === null ? ''
      : diary.monthFrom && diary.monthTo && diary.yearTo ? ` · ${diary.yearFrom}년 ${diary.monthFrom}월–${diary.yearTo === diary.yearFrom ? '' : `${diary.yearTo}년 `}${diary.monthTo}월`
      : ` · ${diary.yearFrom}${diary.yearTo && diary.yearTo !== diary.yearFrom ? `–${diary.yearTo}` : ''}년`;
    facts.push(`날짜형${range}`);
  }
  if (diary.dated === false) facts.push('만년형 (날짜를 직접 적어 언제든 시작)');
  if (diary.durationMonths) facts.push(diary.durationMonths % 12 === 0 && diary.durationMonths >= 12 ? `${diary.durationMonths / 12}년(${diary.durationMonths}개월) 분량` : `${diary.durationMonths}개월 분량`);
  if (diary.colour) facts.push(`색상 ${colourLabel(diary.colour)}`);
  return facts;
}

/** Years a dated diary covers (by year; month boundaries do not matter for a year filter). */
export const diaryYears = (diary: DiaryDetails) => {
  if (diary.dated !== true || diary.yearFrom === null) return [];
  const to = diary.yearTo ?? diary.yearFrom;
  return Array.from({ length: to - diary.yearFrom + 1 }, (_, index) => diary.yearFrom! + index);
};

/** Customer diary filters (/diaries?duration=&format=&year=&colour=). Unknown values are ignored, never errors. */
export type DiaryFilter = { duration: number | null; format: 'dated' | 'undated' | ''; year: number | null; colour: string };
export function parseDiaryFilter(query: Record<string, string | string[] | undefined>): DiaryFilter {
  const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');
  const format = one(query.format) === 'dated' || one(query.format) === 'undated' ? one(query.format) as 'dated' | 'undated' : '';
  const year = /^\d{4}$/.test(one(query.year)) ? Number(one(query.year)) : null;
  const duration = /^\d{1,2}$/.test(one(query.duration)) ? Number(one(query.duration)) : null;
  return { duration: duration && duration >= 1 && duration <= 60 ? duration : null, format,
    year: year && year >= 2000 && year <= 2100 ? year : null, colour: one(query.colour).trim().slice(0, 40) };
}
export function matchesDiary(item: SaleItem, filter: DiaryFilter) {
  if (filter.duration !== null && item.diary.durationMonths !== filter.duration) return false;
  if (filter.format === 'dated' && item.diary.dated !== true) return false;
  if (filter.format === 'undated' && item.diary.dated !== false) return false;
  if (filter.year !== null && !diaryYears(item.diary).includes(filter.year)) return false;
  if (filter.colour && (item.diary.colour ?? '').toLowerCase() !== filter.colour.toLowerCase()) return false;
  return true;
}
/** Filter choices that actually exist among the listed diaries (no empty choices). */
export function diaryFilterOptions(items: readonly SaleItem[]) {
  return {
    durations: [...new Set(items.map((item) => item.diary.durationMonths).filter((months): months is number => months !== null))].sort((a, b) => a - b),
    formats: (['dated', 'undated'] as const).filter((format) => items.some((item) => item.diary.dated === (format === 'dated'))),
    years: [...new Set(items.flatMap((item) => diaryYears(item.diary)))].sort((a, b) => a - b),
    colours: [...new Set(items.map((item) => item.diary.colour).filter((colour): colour is string => !!colour))].sort((a, b) => a.localeCompare(b)),
  };
}

/** Product slug rule shared by Studio forms and SQL (studio_create_product). */
export const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const validSlug = (value: string) => value.length >= 3 && value.length <= 63 && slugPattern.test(value);
