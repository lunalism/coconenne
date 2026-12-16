// The official COCONENNE brand icon, Design A (owner-approved 2026-12-16): a lowercase serif “c” followed by a
// separate green period, as in the “coconenne.” wordmark (app/site.module.css .brand: Georgia bold, #24271f, the
// period #60804c). Pure module: used by scripts/brand-assets.mjs (which writes every icon file) and by tests.
//
// Licensing: the shapes below are an original drawing (11 cubic Bézier segments and a circle) made by eye against a
// local rendering of the wordmark. No outline data was read or extracted from any font file, and no font is embedded
// in, or needed by, any generated asset. See docs/BRAND_ICONS.md.

/** Letter and period colours (the wordmark's) and the opaque ivory background (the page colour, --color-page). */
export const markColours = { letter: '#24271F', period: '#60804C', ivory: '#FAF9F5' } as const;

/**
 * Dark-scheme colours (owner-approved 2026-12-16, the Section 8 proposal): a light letter and a lighter green period,
 * used only by the adaptive icon.svg when the browser asks for a dark colour scheme. Same geometry; Design A is
 * unchanged in light mode and in every PNG and ICO file.
 */
export const markDarkColours = { letter: '#F1EFE7', period: '#86A872' } as const;

/** Design box of the drawing below (units are arbitrary; 800 × 600, y downwards). */
export const markDesignBox = { width: 800, height: 600 } as const;

/** The “c”: outer contour from the lower terminal round the left to the ball terminal, then the inner counter. */
export const letterPath =
  'M528 438C480 520 400 576 300 576C140 576 35 470 35 320C35 165 150 62 305 62C430 62 510 120 510 195C510 240 478 265 430 265'
  + 'C380 265 342 235 342 200C342 165 358 140 358 118C345 104 330 100 312 100C250 100 210 200 210 320C210 440 265 505 335 505'
  + 'C400 505 450 470 493 410Z';

/** The period: a circle sitting on the baseline, close to the lower right of the “c” (the wordmark's spacing). */
export const periodCircle = { cx: 617, cy: 478, r: 96 } as const;

/** Ink bounds of letter + period, measured by rasterizing the shapes above (design units). */
export const markInk = { left: 35, top: 62, right: 712, bottom: 575 } as const;

/**
 * Optical centre of the combined shape: 70 % of the ink-box centre and 30 % of the area centroid (315.7, 343.0).
 * Pure box centring leaves the heavy “c” looking off to the left; pure centroid centring pushes the period to the
 * edge. The blend keeps the pair visually balanced in a square.
 */
export const markOpticalCentre = { x: 356, y: 326 } as const;

export type MarkBackground = 'transparent' | 'ivory';

/**
 * Square SVG of the mark. `fill` is the share of the square's width taken by the ink (0.75–0.85 is the approved
 * range). The drawing is centred on its optical centre. No text, no font, no filters, no gradients.
 */
/**
 * `scheme`: 'light' (default) is Design A; 'dark' draws the dark-scheme colours only (review rasters, tests);
 * 'adaptive' is Design A plus a `prefers-color-scheme: dark` rule switching to the dark-scheme colours. Its
 * presentation attributes stay Design A, so a renderer without CSS shows Design A. Adaptive needs a transparent
 * background: the ivory home-screen icons are never adapted.
 */
export function markSvg(options: { size?: number; fill: number; background: MarkBackground; scheme?: 'light' | 'dark' | 'adaptive' }): string {
  const { fill, background } = options;
  const scheme = options.scheme ?? 'light';
  if (scheme === 'adaptive' && background !== 'transparent') throw new Error('only a transparent mark adapts to the colour scheme');
  if (!(fill >= 0.75 && fill <= 0.85)) throw new Error(`mark fill ${fill} is outside the approved 0.75–0.85 range`);
  const box = 1000;
  const inkWidth = markInk.right - markInk.left;
  const scale = (fill * box) / inkWidth;
  const tx = box / 2 - markOpticalCentre.x * scale;
  const ty = box / 2 - markOpticalCentre.y * scale;
  const size = options.size ? ` width="${options.size}" height="${options.size}"` : '';
  const bg = background === 'ivory' ? `<rect width="${box}" height="${box}" fill="${markColours.ivory}"/>` : '';
  const r = (n: number) => Number(n.toFixed(4));
  const colours = scheme === 'dark' ? markDarkColours : markColours;
  const style = scheme === 'adaptive'
    ? `<style>@media (prefers-color-scheme:dark){.l{fill:${markDarkColours.letter}}.p{fill:${markDarkColours.period}}}</style>`
    : '';
  const cls = (name: string) => (scheme === 'adaptive' ? ` class="${name}"` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}"${size}>${style}${bg}`
    + `<g transform="matrix(${r(scale)} 0 0 ${r(scale)} ${r(tx)} ${r(ty)})">`
    + `<path${cls('l')} fill="${colours.letter}" d="${letterPath}"/>`
    + `<circle${cls('p')} fill="${colours.period}" cx="${periodCircle.cx}" cy="${periodCircle.cy}" r="${periodCircle.r}"/>`
    + '</g></svg>';
}

/**
 * Icon files served from public/ (scripts/brand-assets.mjs writes them; tests/brand-icons.test.ts checks them).
 * Transparent files are browser favicons; opaque ivory files are for surfaces that need a solid background
 * (home screens). Corners are never rounded in the file: iOS and Android apply their own masks.
 */
export const iconFiles = [
  // The only adaptive file: browsers that use the SVG favicon switch to the dark-scheme colours on a dark theme.
  { file: 'icon.svg', size: null, background: 'transparent', fill: 0.84, type: 'image/svg+xml', scheme: 'adaptive' },
  { file: 'favicon-16.png', size: 16, background: 'transparent', fill: 0.85, type: 'image/png' },
  { file: 'favicon-32.png', size: 32, background: 'transparent', fill: 0.84, type: 'image/png' },
  { file: 'favicon-48.png', size: 48, background: 'transparent', fill: 0.84, type: 'image/png' },
  { file: 'icon-96.png', size: 96, background: 'transparent', fill: 0.84, type: 'image/png' },
  { file: 'apple-touch-icon.png', size: 180, background: 'ivory', fill: 0.76, type: 'image/png' },
  { file: 'icon-192.png', size: 192, background: 'ivory', fill: 0.76, type: 'image/png' },
  { file: 'icon-512.png', size: 512, background: 'ivory', fill: 0.76, type: 'image/png' },
] as const;

/** favicon.ico holds these PNG-encoded sizes (from the transparent favicon-*.png files). */
export const faviconIcoSizes = [16, 32, 48] as const;

/** Every public path the icons are served at (excluded from proxy.ts so they are never rewritten). */
export const iconPublicPaths = ['/favicon.ico', ...iconFiles.map((entry) => `/${entry.file}`)] as const;
