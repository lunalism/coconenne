import type { Preview } from '../../previews.ts';
import { fill } from '../fill.ts';
import type { CatalogMessages } from '../messages/catalog.ts';

/**
 * The 20 bookmarks of COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf (read with PDFKit, 2026-12-16): the page each
 * section starts on and its label, exactly as in the PDF. Page 1 (the cover) has no bookmark. The PDF has no text
 * layer, so these labels are the only titles taken from the file itself.
 */
export const koreanFreeBookmarks: readonly (readonly [page: number, label: string])[] = [
  [2, 'How to use this workbook'], [3, 'Before you begin'], [5, 'Understanding Hangul'], [7, 'Basic consonants'],
  [14, 'Basic vowels'], [19, 'Double consonants'], [22, 'Compound vowels'], [28, 'Building syllables'], [34, 'Batchim'],
  [40, 'Pronunciation'], [44, 'Essential Korean'], [48, 'K-pop and fandom'], [54, 'K-drama and romance'],
  [60, 'Food and cafe'], [64, 'Beauty and shopping'], [68, 'Travel in Korea'], [72, 'Introducing yourself'],
  [75, 'Fan letters'], [78, 'My Korean diary'], [81, 'Progress'],
];

export const koreanFreeTotal = 83;
/** The gated download route (app/api/free-workbook/korean-handwriting): 404 whenever the workbook is not available. */
export const koreanFreeDownloadUrl = '/api/free-workbook/korean-handwriting';
const base = '/api/free-workbook/korean-handwriting/pages';
const pad = (page: number) => String(page).padStart(2, '0');

/** The bookmarked section a page belongs to, or null for the cover. */
export function koreanFreeSection(page: number): string | null {
  let label: string | null = null;
  for (const [start, name] of koreanFreeBookmarks) if (page >= start) label = name;
  return label;
}

/** Every page of the workbook for the viewer, served by the gated route (never a public file). */
export function koreanFreePages(labels: CatalogMessages['koreanSeries'], title: string): Preview[] {
  return Array.from({ length: koreanFreeTotal }, (_, index) => {
    const page = index + 1;
    const section = koreanFreeSection(page) ?? labels.coverPage;
    return {
      src: `${base}/p${pad(page)}.jpg`, thumb: `${base}/t${pad(page)}.jpg`, unoptimized: true,
      page, total: koreanFreeTotal, width: 1241, height: 1755,
      title: section,
      caption: fill(labels.pageCaption, { section }),
      alt: fill(labels.pageAlt, { page, total: koreanFreeTotal, title, section }),
    };
  });
}

/** Pages shown in place before the viewer: the guide, a letter page, syllables, a theme page, the last page. */
export const koreanFreeInline = [2, 7, 28, 48, 83].map((page) => page - 1);
