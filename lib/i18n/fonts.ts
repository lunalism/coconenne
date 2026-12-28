// Storefront font delivery (i18n Phase 1, DEC-083; from this site itself since DEC-134). Pure module: shared by the root layout and tests.
//
// Until P4.10-A.2 the same files came from jsDelivr and Google Fonts, which put every visitor's IP address in front of two more
// companies. The files here are byte for byte what those two served, with the same character ranges, so nothing looks different.
// - Korean and English: Pretendard 1.3.9 (SIL OFL 1.1), the variable “dynamic subset”: 92 unicode-range slices, one file for all
//   weights (app/fonts.css). A page downloads only the slices its text uses. The slice with Latin letters, figures and
//   punctuation is preloaded because every page needs it.
// - Japanese: Klee One v14 (SIL OFL 1.1), weights 400 and 600, in the slices Google serves. Pages in other languages that show the
//   language switcher load a three-glyph file (weight 400) for the 日本語 label only.
// public/webfonts is outside the language routing (proxy.ts) and cached for a year; a new font version gets a new folder.
// Browsers download a face only when text needs it. font-display: swap everywhere; system fallbacks in base.css.
import type { Locale } from './config.ts';

export const pretendardVersion = '1.3.9';
export const pretendardBase = `/webfonts/pretendard-${pretendardVersion}`;
export const pretendardSlices = 92;
export const pretendardSlice = (n: number) => `${pretendardBase}/PretendardVariable.subset.${n}.woff2`;
/** Latin, figures and common punctuation. */
export const pretendardPreload = pretendardSlice(91);

export const kleeOneBase = '/webfonts/klee-one-v14';
/** Klee One stylesheet for a page: the full family on Japanese pages, the 日本語 label subset elsewhere, or none. */
export function kleeOneStylesheet(locale: Locale, switcher: boolean): string | null {
  if (locale === 'ja') return `${kleeOneBase}/klee-one.css`;
  return switcher ? `${kleeOneBase}/label.css` : null;
}
