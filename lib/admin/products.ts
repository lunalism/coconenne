// Validation for Studio product registration (single and bulk). Pure: the same rules run in the browser
// for the review table, in the server action, and (authoritatively) in public.studio_create_product.

/** A category as Studio lists it (public.studio_categories). */
export type CategoryKind = 'workbook' | 'diary' | 'font';
export type CategoryRow = { id: string; code: string; name: string; kind: CategoryKind; status: 'active' | 'archived';
  sort_order: number; next_number: number; product_count: number; created_at: string; archived_at: string | null };

/**
 * One product to create. `request` is generated once per row in the browser and sent with every attempt:
 * the database returns the product it already created for that request, so retries never allocate a
 * second URL. There is no slug field: the URL is allocated by the database ({category}-{sequence}).
 */
export type ProductDraft = {
  request: string; category: string; title: string; description: string; price: string; order: string;
  /** Diary only: months, 'dated' | 'undated' | '', a year or year-month range, colour. */
  duration: string; dated: string; yearFrom: string; monthFrom: string; yearTo: string; monthTo: string; colour: string;
  /** Workbook only: issue month and (only if the content states one) year. */
  issueYear: string; issueMonth: string;
};
export type DetailField = 'duration' | 'dated' | 'yearFrom' | 'monthFrom' | 'yearTo' | 'monthTo' | 'colour' | 'issueYear' | 'issueMonth';
export const diaryFields = ['duration', 'dated', 'yearFrom', 'monthFrom', 'yearTo', 'monthTo', 'colour'] as const satisfies readonly DetailField[];
export const issueFields = ['issueYear', 'issueMonth'] as const satisfies readonly DetailField[];
export const detailFields = [...diaryFields, ...issueFields] as const;
export type DraftIssue = { field: keyof ProductDraft | 'cover' | 'pdf'; message: string };
/** The jsonb object sent as p_details (snake case, as stored). */
export type ProductDetails = {
  duration_months: number | null; dated: boolean | null; year_from: number | null; month_from: number | null; year_to: number | null;
  month_to: number | null; colour: string | null; issue_year: number | null; issue_month: number | null;
};

export const emptyDetails: Record<DetailField, string> = { duration: '', dated: '', yearFrom: '', monthFrom: '', yearTo: '', monthTo: '', colour: '', issueYear: '', issueMonth: '' };

const whole = (value: string, min: number, max: number): number | null | 'invalid' => {
  const text = value.trim();
  if (text === '') return null;
  if (!/^\d{1,6}$/.test(text)) return 'invalid';
  const n = Number(text);
  return n >= min && n <= max ? n : 'invalid';
};
const num = (value: number | null | 'invalid') => (typeof value === 'number' ? value : null);

/** Months a diary covers when both month ends are known (inclusive). */
export const monthSpan = (yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) => (yearTo - yearFrom) * 12 + (monthTo - monthFrom) + 1;
/** Possible months for a year range without month boundaries: 2027–2031 is 38 (Dec 2027 to Jan 2031) to 60 months. */
export const yearSpanMonths = (yearFrom: number, yearTo: number | null) => {
  const years = (yearTo ?? yearFrom) - yearFrom + 1;
  return { min: Math.max(1, (years - 2) * 12 + 2), max: years * 12 };
};

/**
 * Product details from form text with the rules of private.product_details (the database is the
 * authority): diary fields only for diaries, issue fields only for workbooks; a date range needs a dated
 * diary; month ends come in pairs; duration agrees with the range (exactly with months, within bounds
 * with years only). `kind` undefined: no category yet, so only formats are checked.
 */
export function productDetails(draft: Pick<ProductDraft, DetailField>, kind: CategoryKind | undefined): { values: ProductDetails; issues: DraftIssue[] } {
  const issues: DraftIssue[] = [];
  const add = (field: DetailField, message: string) => issues.push({ field, message });
  const duration = whole(draft.duration, 1, 60);
  if (duration === 'invalid') add('duration', '기간은 1~60개월');
  const dated = draft.dated === 'dated' ? true : draft.dated === 'undated' ? false : null;
  const yearFrom = whole(draft.yearFrom, 2000, 2100);
  const yearTo = whole(draft.yearTo, 2000, 2100);
  const monthFrom = whole(draft.monthFrom, 1, 12);
  const monthTo = whole(draft.monthTo, 1, 12);
  if (yearFrom === 'invalid' || yearTo === 'invalid') add('yearFrom', '연도는 2000~2100');
  if (monthFrom === 'invalid' || monthTo === 'invalid') add('monthFrom', '월은 1~12');
  const yf = num(yearFrom), yt = num(yearTo), mf = num(monthFrom), mt = num(monthTo), d = num(duration);
  const formatOk = ![yearFrom, yearTo, monthFrom, monthTo].includes('invalid');
  if (!formatOk) { /* reported above; relations are checked once the values can be read */ }
  else if (yf === null && (yt !== null || mf !== null || mt !== null)) add('yearFrom', '시작 연도 없이 끝 연도나 월을 적을 수 없음');
  else if (yf !== null && dated !== true) add('dated', '날짜 범위는 날짜 있는 다이어리에만');
  else if (yf !== null && yt !== null && (yt < yf || yt > yf + 10)) add('yearTo', '끝 연도는 시작 연도부터 10년 이내');
  else if ((mf === null) !== (mt === null)) add(mf === null ? 'monthFrom' : 'monthTo', '시작 월과 끝 월은 함께 적기');
  else if (yf !== null && mf !== null && mt !== null && yt === null) add('yearTo', '월 범위에는 끝 연도가 필요');
  else if (yf !== null && mf !== null && mt !== null && yt !== null && (yt * 12 + mt) < (yf * 12 + mf)) add('monthTo', '끝이 시작보다 앞섬');
  else if (d !== null && yf !== null && issues.length === 0) {
    if (mf !== null && mt !== null && yt !== null) {
      const span = monthSpan(yf, mf, yt, mt);
      if (d !== span) add('duration', `기간 ${d}개월이 날짜 범위(${span}개월)와 다름`);
    } else {
      const { min, max } = yearSpanMonths(yf, yt);
      if (d < min || d > max) add('duration', `기간 ${d}개월이 연도 범위(${min}~${max}개월)와 맞지 않음`);
    }
  }
  const colour = draft.colour.trim().replace(/\s+/g, ' ');
  if (colour.length > 40) add('colour', '색상 40자 초과');
  const issueYear = whole(draft.issueYear, 2000, 2100);
  const issueMonth = whole(draft.issueMonth, 1, 12);
  if (issueMonth === 'invalid') add('issueMonth', '월호는 1~12');
  if (issueYear === 'invalid') add('issueYear', '연도는 2000~2100');
  else if (issueYear !== null && issueMonth === null) add('issueMonth', '연도만 적을 수 없음 (월호 필요)');
  const hasDiary = diaryFields.some((field) => draft[field].trim() !== '');
  const hasIssue = issueFields.some((field) => draft[field].trim() !== '');
  if (kind && kind !== 'diary' && hasDiary) add('duration', '다이어리 정보는 다이어리 분류에만');
  if (kind && kind !== 'workbook' && hasIssue) add('issueMonth', '월호 정보는 교재 분류에만');
  return {
    values: { duration_months: num(duration), dated, year_from: yf, month_from: mf, year_to: yt, month_to: mt, colour: colour || null,
      issue_year: num(issueYear), issue_month: num(issueMonth) },
    issues,
  };
}

/** The p_details object for the database: only the keys this kind may carry, nulls dropped. */
export function detailsPayload(values: ProductDetails, kind: CategoryKind): Partial<ProductDetails> {
  const keys: (keyof ProductDetails)[] = kind === 'diary' ? ['duration_months', 'dated', 'year_from', 'month_from', 'year_to', 'month_to', 'colour']
    : kind === 'workbook' ? ['issue_year', 'issue_month'] : [];
  return Object.fromEntries(keys.filter((key) => values[key] !== null).map((key) => [key, values[key]]));
}

export const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const COVER_MAX_BYTES = 2 * 1024 * 1024;
/** Supabase's per-file limit depends on the plan (Free: 50 MB); the bucket and plan settings decide. */
export const PDF_MAX_BYTES = 5 * 1024 * 1024 * 1024;

export function parsePrice(value: string): number | null | 'invalid' {
  const text = value.replace(/[,\s원₩]/g, '');
  if (text === '') return null;
  if (!/^\d{1,8}$/.test(text)) return 'invalid';
  const n = Number(text);
  return n >= 1 && n <= 10_000_000 ? n : 'invalid';
}

export function parseOrder(value: string): number | 'invalid' {
  const text = value.trim();
  if (text === '') return 1000;
  if (!/^\d{1,6}$/.test(text)) return 'invalid';
  const n = Number(text);
  return n <= 100_000 ? n : 'invalid';
}

/**
 * Field problems of one draft row (no database lookups). Price may be empty: it can be set later.
 * `kind` is the chosen category's kind (undefined: no or unknown category). Diary fields apply to
 * diaries only and issue fields to workbooks only; none is required.
 * Font products may be saved as drafts; they cannot be published or sold in this release (database rule).
 */
export function draftIssues(draft: ProductDraft, kind: CategoryKind | undefined, archived = false): DraftIssue[] {
  const issues: DraftIssue[] = [];
  if (!draft.category) issues.push({ field: 'category', message: '분류 없음' });
  else if (!kind) issues.push({ field: 'category', message: '없는 분류' });
  else if (archived) issues.push({ field: 'category', message: '보관한 분류에는 새 상품을 만들 수 없음' });
  const title = draft.title.trim();
  if (!title) issues.push({ field: 'title', message: '제목 없음' });
  else if (title.length > 200) issues.push({ field: 'title', message: '제목 200자 초과' });
  if (draft.description.trim().length > 2000) issues.push({ field: 'description', message: '소개 2000자 초과' });
  if (parsePrice(draft.price) === 'invalid') issues.push({ field: 'price', message: '가격은 1원~1,000만 원 정수' });
  if (parseOrder(draft.order) === 'invalid') issues.push({ field: 'order', message: '표시 순서는 0~100000' });
  issues.push(...productDetails(draft, kind).issues);
  return issues;
}

export function coverIssue(file: { type: string; size: number } | null): string | null {
  if (!file) return null;
  if (!COVER_TYPES.includes(file.type)) return '표지는 JPEG·PNG·WebP';
  if (file.size > COVER_MAX_BYTES) return '표지 2MB 초과';
  return null;
}

export function pdfIssue(file: { type: string; size: number; name: string } | null): string | null {
  if (!file) return null;
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return 'PDF 파일이 아님';
  if (file.size < 1 || file.size > PDF_MAX_BYTES) return 'PDF 크기 확인 필요';
  return null;
}

/** A file can be mapped to at most one product: the same file chosen twice is a conflict, never a guess. */
export function doubleMapped(choices: readonly (string | null)[]) {
  const counts = new Map<string, number>();
  for (const choice of choices) if (choice) counts.set(choice, (counts.get(choice) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n > 1).map(([key]) => key));
}
