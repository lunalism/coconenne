// Storefront font delivery (i18n Phase 1, DEC-083). Pure module: URLs are shared by the root layout and tests.
//
// - Korean and English: Pretendard 1.3.9 (SIL OFL 1.1) from its official distribution CDN (jsDelivr, the URL family
//   in the Pretendard README), pinned to v1.3.9. app/fonts.css declares the variable “dynamic subset”: 92
//   unicode-range slices, one file for all weights, so a page downloads only the slices its text uses (about 0.4 MB
//   on the homepage instead of three whole weights at 0.8 MB). The slice with Latin letters, figures and punctuation
//   is preloaded because every page needs it. The static files in assets/fonts/pretendard stay in the repository as
//   the rollback path (lib/typography.ts).
// - Japanese: Klee One (SIL OFL 1.1) from Google Fonts, weights 400 and 600. Google serves it in unicode-range
//   slices, so a page downloads only the slices it uses. Pages in other languages that show the language switcher
//   load a three-glyph subset (text=日本語, weight 400) for the 日本語 label only.
// Browsers download a face only when text needs it. font-display: swap everywhere; system fallbacks in base.css.
import type { Locale } from './config.ts';

export const pretendardVersion = '1.3.9';
export const pretendardBase = `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v${pretendardVersion}/packages/pretendard/dist/web/variable/woff2-dynamic-subset`;
export const pretendardSlices = 92;
export const pretendardSlice = (n: number) => `${pretendardBase}/PretendardVariable.subset.${n}.woff2`;
/** Latin, figures and common punctuation. */
export const pretendardPreload = pretendardSlice(91);

export const googleFontsCss = 'https://fonts.googleapis.com';
export const googleFontsFiles = 'https://fonts.gstatic.com';

/** Klee One stylesheet for a page: the full family on Japanese pages, the 日本語 label subset elsewhere, or none. */
export function kleeOneStylesheet(locale: Locale, switcher: boolean): string | null {
  if (locale === 'ja') return `${googleFontsCss}/css2?family=Klee+One:wght@400;600&display=swap`;
  if (!switcher) return null;
  return `${googleFontsCss}/css2?family=Klee+One:wght@400&text=${encodeURIComponent('日本語')}&display=swap`;
}
