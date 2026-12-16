# Brand icon “c.” (Design A) and social cards

Owner-approved 2026-12-16 (DEC-087). Designs B and C were rejected.

## The mark
- A lowercase serif **c** followed by a separate green **period**: the “c.” of the `coconenne.` wordmark (`.brand` in `app/site.module.css`, Georgia Bold, letter-spacing −0.078 em, period in `#60804c`).
- Colours: letter `#24271F`, period `#60804C`; where an opaque background is required, ivory `#FAF9F5`. Nothing else: no green background, gradient, shadow, border, decoration or second typeface.
- Source of truth: `lib/brand/mark.ts`. It holds the geometry, colours, fill rule and file list. Every icon file is generated from it.

### How it was drawn
- `letterPath` is an original cubic-Bézier drawing in an 800 × 600 design box, made by hand to match the visual appearance of Georgia Bold “c” at the wordmark's metrics. The period is a circle (`periodCircle`) placed after the letter with the wordmark's letter-spacing.
- No outline was extracted from a font file. No font file is read, embedded, subset or shipped: `icon.svg` contains one `<path>`, one `<circle>` and the dark-theme colour rule, with no `<text>`, `@font-face` or `font-family`. Unit test SEO-13 enforces this.
- Licensing:
  - The delivered files contain no Georgia data, so nothing of the font is redistributed.
  - The letter shape follows Georgia's design closely on purpose, because the owner asked for the wordmark's identity.
  - Typeface designs can be protected separately from font software in some jurisdictions; in Korea they can be under the Design Protection Act once registered. That status has not been checked.
  - If the owner wants certainty before registering the mark as a trademark, a specialist should review it.
- Optical centring: the drawing is placed on the 1000 × 1000 canvas by its optical centre. That point mixes 70% of the ink-box centre with 30% of the area centroid, which moves the mark slightly left and down from pure box centring. `markOpticalCentre` holds the point.
- Fill: the mark spans 84% of the canvas width in transparent files, and 85% in the 16 px file (one percent more, so the period keeps at least two clearly green pixels). Ivory home-screen files use 76%, leaving room for the rounded masks of iOS, iPadOS and Android. The same drawing is used at every size; there is no separate small-size variant.

## Files (all generated; do not edit by hand)

| File | Size | Background | Linked | Use |
|---|---|---|---|---|
| `public/favicon.ico` | 16, 32, 48 (PNG-encoded) | transparent | yes | Every browser and tool; also fetched without any link |
| `public/icon.svg` | vector | transparent | yes | Modern browser tabs; adapts to dark themes (below) |
| `public/favicon-16.png`, `-32`, `-48` | 16, 32, 48 | transparent | no | Sources of the ICO |
| `public/icon-96.png` | 96 | transparent | yes | Google Search result favicon (multiple of 48 px) |
| `public/apple-touch-icon.png` | 180 | ivory | yes | iPhone and iPad home screen; square corners, the system rounds them |
| `public/icon-192.png` | 192 | ivory | yes | Android and Chrome |
| `public/icon-512.png` | 512 | ivory | no | High resolution; future Organization logo |
| `assets/brand/icon/coconenne-c.svg` | vector | transparent | — | Master |
| `assets/brand/icon/coconenne-c-1024.png` | 1024 | transparent | — | Master, raster |
| `assets/brand/icon/coconenne-c-ivory-1024.png` | 1024 | ivory | — | Master, raster on ivory |
| `assets/brand/icon/coconenne-c-dark.svg`, `coconenne-c-dark-1024.png` | vector, 1024 | transparent | — | Dark-theme colours, reference only |
| `assets/brand/icon/manifest.json` | — | — | — | Size, bytes and SHA-256 of every file above |

- **Declarations:** made once, in `lib/brand/icons.ts`, through the root layout's `metadata.icons`.
- **Not included:** no web manifest, PWA, service worker or install prompt.
- **Caching:** `next.config.ts` sends `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` for the icon files and `/og/*`.
- **Proxy:** `proxy.ts` leaves these exact file names alone.
- **The old `/favicon.ico` bug:** before this change, `/favicon.ico` returned the home page as HTML. No file existed, so the path matched the `[locale]` segment.

## Dark browser themes (owner-approved 2026-12-16)
- **What changes:** only `public/icon.svg`. On a dark browser theme it switches to a light letter `#F1EFE7` and a lighter green period `#86A872` (`markDarkColours`), with the same drawing, size and position.
- **How:** one rule inside the SVG, `@media (prefers-color-scheme:dark)`, recolours the two shapes. Their `fill` attributes stay Design A, so a renderer that ignores CSS shows Design A.
- **Unchanged:** Design A in light mode; every PNG and the ICO (byte-identical to before); the ivory home-screen icons (180, 192, 512); the storefront, which has no dark mode.
- **Fallback:** a browser that does not use the SVG favicon takes `favicon.ico` or a PNG, which show Design A on any theme.
- **Measured (SEO-B7):**
  - Chromium: Design A on a light theme, the light variant on a dark theme. At 16 and 32 px on a `#35363a` tab, contrast is above 7:1 and the green period keeps at least two pixels.
  - WebKit: an SVG drawn as an image does not receive the page's colour scheme, so it keeps Design A. The test asserts that, so a change in WebKit is noticed.
  - Not measured: the tab icons of real Chrome, Edge, Firefox and Safari, whose browser chrome automation cannot capture.
- **Reference files:** `assets/brand/icon/coconenne-c-dark.svg` and `coconenne-c-dark-1024.png` show the dark colours alone. They are not linked from the site.

## Social sharing cards
- **Content:** 37 JPEGs at 1200 × 630 in `public/og/`. `lib/seo/cards.ts` lists them, and `public/og/manifest.json` records their bytes and SHA-256.
  - Home pages in ko, en and ja.
  - Both free workbooks.
  - Both monthly series.
  - Each of the 24 monthly issues.
  - Diaries in ko, en and ja.
  - FUMIUNE in ko, en and ja.
- **Look:**
  - Ivory page, the `coconenne.` wordmark (Georgia, as on the site) and dark Pretendard text (Klee One for Japanese).
  - A neutral panel with published covers from `public/covers`; the FUMIUNE cards show the “c.” mark instead.
- **Text:** only copy the storefront already shows. Unit test SEO-15 rejects prices, ratings, reviews, sales claims and order or customer details.
- **Not used:** the Japanese cards are unused until the Japanese storefront is public.

## Regenerating
```
node scripts/brand-assets.mjs icons   # after changing lib/brand/mark.ts
node scripts/brand-assets.mjs cards   # after changing lib/seo/cards.ts, a cover, or scripts/card-template.mjs
```
- **Tools:** both use the Playwright Chromium already installed for the browser tests. No new dependency is needed.
- **Fonts for the cards:**
  - Pretendard (OFL) from `assets/fonts/pretendard`.
  - Klee One from Google Fonts (network needed).
  - Georgia from the operating system (macOS and Windows include it).
- **Determinism:** the same inputs and the same Chromium build produce the same files. The manifests show any difference.
- **After regenerating:** run `pnpm test` (SEO-13 to SEO-15 check sizes, transparency, the 16 px period, the ICO contents, hashes and card text).
