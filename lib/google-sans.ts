import localFont from 'next/font/local';

/**
 * Google Sans Medium for the Sign in with Google button only (Google's branding
 * guidelines specify Google Sans Medium 14/20). Self-hosted, unmodified Latin
 * subset from Google Fonts (SIL OFL 1.1; notice and checksum in
 * assets/fonts/google-sans/). next/font/local computes the Arial fallback's
 * metric overrides from the file itself, so the label does not shift when the
 * font arrives; next/font/google had no stored metrics for this family. No
 * request to Google at build or run time. It has no Hangul, so the Korean part
 * of the label falls back to the site font.
 */
export const googleSans = localFont({
  src: [{ path: '../assets/fonts/google-sans/GoogleSans-Medium.latin.woff2', weight: '500', style: 'normal' }],
  variable: '--font-google-sans',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
