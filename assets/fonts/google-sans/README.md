# Google Sans (Sign in with Google button only)

- `GoogleSans-Medium.latin.woff2`: Google Sans, weight 500, the Latin subset exactly as served by Google Fonts
  (`fonts.googleapis.com/css2?family=Google+Sans:wght@500`, file version v77, 23,236 bytes,
  SHA-256 `aa67606be3dafd79607ee181ff8bd43c1ee6de2f07d436e3859cca104028b0d7`). Unmodified. Byte-identical to the
  file `next/font/google` downloaded at build time before 2026-12-12.
- `OFL.txt`: the SIL Open Font License 1.1 from `google/fonts` `ofl/googlesans/OFL.txt`
  (“Copyright 2025 The Google Sans Project Authors”). Keep it with the font.

Loaded by `lib/google-sans.ts` through `next/font/local`, which derives the fallback font's size-adjust and
ascent/descent overrides from this file (`next/font/google` has no stored metrics for Google Sans and warned
“Failed to find font override values”). Used only by `components/google-sign-in-button.tsx` (Google's branding:
Google Sans Medium 14/20). It has no Hangul: the Korean part of the label uses the site font.
