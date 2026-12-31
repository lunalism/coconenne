/**
 * Real COCONENNE catalog (DEC-037). Facts below come from the owner's final
 * re-audited PDFs (SHA-256 verified against Bimoji_Manifest.json on
 * 2026-12-11): PDF page counts, the issue's own page-2 study guide (theme,
 * days, practice pages, daily structure) and the re-audit report (per-month
 * word/expression/sentence counts; “오늘의 문법” in the February–December
 * issues). Covers in public/covers are page 1 of each PDF, rendered uncropped.
 *
 * Prices are deliberately absent: they are not decided, and the only source of
 * a sale price is a published Supabase products row (lib/commerce/sale.ts).
 * Paid PDFs never enter Git or public assets.
 */

/** Korean display title used across the storefront, metadata and product rows. */
export const seriesTitle = '365일 일본어 바른 글씨 습관';
/** Title printed on the original covers and pages (unchanged; covers are not redesigned). */
export const printedSeriesTitle = '365日の美文字習慣';

type IssueSource = {
  month: number;
  theme: string;
  themeLang: 'ko' | 'ja';
  pages: number;
  days: number;
};

/** Theme as printed on page 2 of each issue. 8–12월호 print it in Japanese; the owner chose their Korean words (DEC-156, 2026-12-31). */
const sources: readonly IssueSource[] = [
  { month: 1, theme: '새해와 일상 인사', themeLang: 'ko', pages: 95, days: 31 },
  { month: 2, theme: '늦겨울과 따뜻한 마음', themeLang: 'ko', pages: 86, days: 28 },
  { month: 3, theme: '봄의 시작과 따뜻한 마음', themeLang: 'ko', pages: 95, days: 31 },
  { month: 4, theme: '벚꽃과 새로운 일상, 함께하는 마음', themeLang: 'ko', pages: 92, days: 30 },
  { month: 5, theme: '신록과 여행, 함께하는 휴일', themeLang: 'ko', pages: 95, days: 31 },
  { month: 6, theme: '장마와 수국, 건강과 함께하는 일상', themeLang: 'ko', pages: 92, days: 30 },
  { month: 7, theme: '여름 하늘과 다나바타', themeLang: 'ko', pages: 95, days: 31 },
  { month: 8, theme: '여름 축제와 불꽃놀이', themeLang: 'ko', pages: 95, days: 31 },
  { month: 9, theme: '가을의 시작', themeLang: 'ko', pages: 92, days: 30 },
  { month: 10, theme: '단풍의 계절', themeLang: 'ko', pages: 95, days: 31 },
  { month: 11, theme: '깊어 가는 가을', themeLang: 'ko', pages: 92, days: 30 },
  { month: 12, theme: '겨울 불빛과 크리스마스', themeLang: 'ko', pages: 95, days: 31 },
];

const pad = (month: number) => String(month).padStart(2, '0');

export const issues = sources.map((source) => ({
  ...source,
  slug: `bimoji-monthly-${pad(source.month)}`,
  title: `${seriesTitle} — ${source.month}월호`,
  shortTitle: `${source.month}월호`,
  cover: `/covers/bimoji-monthly-${pad(source.month)}.jpg`,
  coverAlt: `${seriesTitle} ${source.month}월호 표지 (표지 제목 ${printedSeriesTitle} ${source.month}月号)`,
  /** Three study pages per day: words, everyday expressions, applied sentence. */
  practicePages: source.days * 3,
  words: source.days * 5,
  expressions: source.days * 3,
  sentences: source.days,
  grammar: source.month >= 2,
}));

export type Issue = (typeof issues)[number];

export const issueSummary = '하루 3쪽씩 단어 5개, 일상 표현 3개, 응용 문장 1개를 회색 견본을 따라 쓴 뒤 직접 써 보는 월간 일본어 손글씨 교재입니다. 한자 위 후리가나와 로마자, 한국어 뜻을 함께 싣습니다.';

export const findIssue = (slug: string) => issues.find((issue) => issue.slug === slug);
export const isIssueSlug = (slug: string) => issues.some((issue) => issue.slug === slug);

/** Issues starting with the current month in Asia/Seoul. */
export function issuesFromThisMonth(now = new Date(), count = 3) {
  const month = Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'Asia/Seoul' }).format(now));
  return Array.from({ length: count }, (_, offset) => issues[(month - 1 + offset) % issues.length]);
}

/**
 * Free handwriting-correction workbook (not a paid product). The distribution
 * copy is a lossless optimization of Bimoji_Vol01_83p_Full_Reaudit.pdf (object
 * streams, recompressed Flate, two full CJK fonts subset to the glyphs drawn);
 * all 83 pages rendered pixel-identical in MuPDF and CoreGraphics (HANDOFF).
 */
export const freeWorkbook = {
  title: '하루 한 장, 일본어 손글씨 교정',
  /** Title printed on the original cover (unchanged). */
  printedTitle: '大人の美文字練習帳',
  label: '무료 손글씨 교정 워크북',
  cover: '/covers/bimoji-free-workbook.jpg',
  coverAlt: '하루 한 장, 일본어 손글씨 교정 표지 (표지 제목 大人の美文字練習帳)',
  pages: 83,
  plan: '30일 과정 · 하루 2~3쪽',
  topics: ['교정 전 기록', '기본 획', 'ひらがな·カタカナ 기본 46자', '탁음·반탁음·요음', '비슷한 글자 집중 교정', '일상 단어', '자주 사용하는 한자', '한자와 가나의 균형', '일상 회화 문장', '감성 문장 필사', '가로쓰기와 세로쓰기', '손편지와 메시지 카드', '교정 후 비교'],
  file: { name: 'Bimoji_Vol01_83p_Free_Optimized.pdf', bytes: 20_082_209, sha256: '418e2caf7a9a786eb887dd3dd80633072ada214f1ad46a5937d62a7af6103e3e' },
  source: { name: 'Bimoji_Vol01_83p_Full_Reaudit.pdf', bytes: 57_033_615, sha256: '0a199f616567a0f1876e7e79df2d9e317c6c5f49f9e871643819a7fe6b2107f4' },
} as const;

export const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

export const won = (amount: number) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(amount);
export const seoul = (date: string) => new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
}).format(new Date(date));

export const refundCopy = '첫 수신 확인 전에는 취소·환불을 요청할 수 있습니다. 전체 파일 수신 확인 후에는 단순 변심에 따른 환불이 제한됩니다. 안내와 다르거나 정상 제공되지 않은 상품에 대한 구제 요청은 계속 접수합니다.';
