import localFont from 'next/font/local';

// Interim UI typeface until FUMIUNE is ready (DEC-039). Files are the official,
// unmodified Pretendard 1.3.9 static WOFF2 subsets (SIL OFL 1.1, Reserved Font
// Name “Pretendard”; notice in assets/fonts/pretendard/LICENSE.txt). The subset
// covers Latin and 2,780 common Hangul syllables but no kana or kanji, so the
// font tokens in app/base.css fall back to a Japanese system font first.
// To switch to FUMIUNE, replace this loader and the --font-ui token only.
export const pretendard = localFont({
  src: [
    { path: '../assets/fonts/pretendard/Pretendard-Regular.subset.woff2', weight: '400', style: 'normal' },
    { path: '../assets/fonts/pretendard/Pretendard-Medium.subset.woff2', weight: '500', style: 'normal' },
    { path: '../assets/fonts/pretendard/Pretendard-SemiBold.subset.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-pretendard',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
