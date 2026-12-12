// Customer wording for diaries (DEC-067). Pure and deterministic; relative imports so node --test can load it.
// Only what the registered product details state is shown: no dates, sizes or colours are inferred.
import type { DiaryDetails } from './readiness.ts';

/** Colour codes of the verified coconenne diary files and their Korean names. Unknown codes are shown as stored. */
export const diaryColours: Record<string, string> = {
  sage: '세이지', oatmeal: '오트밀', dusty_blue: '더스티 블루', rose_beige: '로즈 베이지', aqua_2027: '아쿠아 2027',
};
/** Swatch colours sampled from each colour's cover background (decorative only; the name is always written). */
export const diarySwatches: Record<string, string> = {
  sage: '#8e9b8a', oatmeal: '#ebe4d7', dusty_blue: '#7a8ea2', rose_beige: '#d0aba3', aqua_2027: '#b8dfd9',
};
export const colourLabel = (colour: string) => diaryColours[colour.trim().toLowerCase()] ?? colour;

/** 6 → “6개월”, 12 → “1년”, 30 → “30개월”. */
export const durationLabel = (months: number) => (months >= 12 && months % 12 === 0 ? `${months / 12}년` : `${months}개월`);

/**
 * Format line for every diary product. Product pages never state page dimensions: the registered details are
 * editable and do not prove which file was uploaded, and the public catalog exposes no file data (DEC-067).
 */
export const diaryFormat = '디지털 다이어리 · PDF';

/**
 * The inspected local series (session 38, docs/VALIDATION.md “Diary PDFs”): 55 files, every page 600×800 pt,
 * internal links and bookmarks. Used only in the static introductions, which describe that series by name.
 */
export const seriesNote = '준비 중인 coconenne 다이어리 시리즈(6개월~5년, 55종)는 600×800pt 페이지의 PDF이며, PDF 안의 링크와 책갈피로 페이지 사이를 오갈 수 있습니다. 링크가 열리는 방식은 PDF를 여는 앱에 따라 다를 수 있습니다.';

/** Short line for a catalog card, e.g. “1년 · 2027 날짜형 · 세이지”; only details that are set. */
export function diarySummary(diary: DiaryDetails) {
  const parts: string[] = [];
  if (diary.durationMonths) parts.push(durationLabel(diary.durationMonths));
  if (diary.dated === true) {
    const years = diary.yearFrom === null ? '' : ` ${diary.yearFrom}${diary.yearTo && diary.yearTo !== diary.yearFrom ? `–${diary.yearTo}` : ''}`;
    parts.push(years ? `${years.trim()} 날짜형` : '날짜형');
  } else if (diary.dated === false) parts.push('만년형');
  if (diary.colour) parts.push(colourLabel(diary.colour));
  return parts.join(' · ');
}

/** Representative covers (page 1 of local files, docs/VALIDATION.md has the source mapping). */
export const diaryCovers = [
  { src: '/covers/diary-6month-undated-oatmeal.jpg', alt: '6개월 날짜 없는 다이어리, 오트밀 표지' },
  { src: '/covers/diary-1year-dated-2027-sage.jpg', alt: '2027년 1년 날짜 있는 다이어리, 세이지 표지' },
  { src: '/covers/diary-2year-undated-dusty-blue.jpg', alt: '2년 날짜 없는 다이어리, 더스티 블루 표지' },
  { src: '/covers/diary-3year-dated-2027-2029-rose-beige.jpg', alt: '2027–2029년 3년 날짜 있는 다이어리, 로즈 베이지 표지' },
  { src: '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg', alt: '2027–2031년 5년 날짜 있는 다이어리, 아쿠아 2027 표지' },
] as const;

/** Duration choices of the verified editions and which date formats exist for each (6 months: undated only). */
export const diaryLineup = [
  { months: 6, dated: false, undated: true },
  ...[12, 24, 36, 48, 60].map((months) => ({ months, dated: true, undated: true })),
] as const;
