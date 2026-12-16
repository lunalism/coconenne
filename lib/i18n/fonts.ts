// Storefront font delivery (i18n Phase 1, DEC-083). Pure module: URLs are shared by the root layout and tests.
//
// - Korean and English: Pretendard 1.3.9 (SIL OFL 1.1) from its official distribution CDN (jsDelivr, the URL family
//   in the Pretendard README), pinned to v1.3.9. app/fonts.css declares only weights 400/500/600/700 from the
//   "woff2-subset" build (Latin + 2,780 common Hangul syllables); the 400/500/600 files are byte-identical to the
//   local copies in assets/fonts/pretendard (SHA-256 recorded in docs/VALIDATION.md), which stay in the repository
//   as the rollback path (lib/typography.ts).
// - Japanese: Klee One (SIL OFL 1.1) from Google Fonts, weights 400 and 600. Google serves it in unicode-range
//   slices, so a page downloads only the slices it uses. Pages in other languages that show the language switcher
//   load a three-glyph subset (text=日本語, weight 400) for the 日本語 label only.
// Browsers download a face only when text needs it. font-display: swap everywhere; system fallbacks in base.css.
import type { Locale } from './config.ts';

export const pretendardVersion = '1.3.9';
export const pretendardBase = `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v${pretendardVersion}/packages/pretendard/dist/web/static/woff2-subset`;
export const pretendardFiles = {
  400: `${pretendardBase}/Pretendard-Regular.subset.woff2`,
  500: `${pretendardBase}/Pretendard-Medium.subset.woff2`,
  600: `${pretendardBase}/Pretendard-SemiBold.subset.woff2`,
  700: `${pretendardBase}/Pretendard-Bold.subset.woff2`,
} as const;

export const googleFontsCss = 'https://fonts.googleapis.com';
export const googleFontsFiles = 'https://fonts.gstatic.com';

/** Klee One stylesheet for a page: the full family on Japanese pages, the 日本語 label subset elsewhere, or none. */
export function kleeOneStylesheet(locale: Locale, switcher: boolean): string | null {
  if (locale === 'ja') return `${googleFontsCss}/css2?family=Klee+One:wght@400;600&display=swap`;
  if (!switcher) return null;
  return `${googleFontsCss}/css2?family=Klee+One:wght@400&text=${encodeURIComponent('日本語')}&display=swap`;
}
