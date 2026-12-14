// Studio metric groups (DEC-084): how many columns a group may use, decided by the group's own width (CSS container
// queries in app/site.module.css), not the viewport, because the Studio sidebar takes 212 px from 901 px up.
// The server estimates the one-line width each figure needs from its text, conservatively (measured with Pretendard
// in Chromium and WebKit, 2026-12-14: ₩374,700 = 159 px and ₩123,456,789 = 228 px at 32 px; ₩12,480,000 = 182 px and
// 1,248건 = 103 px at 28 px; this estimate gives 179, 238, 195 and 115). Figures never wrap, shrink or clip: when they
// would not fit, the group uses fewer columns.
//   4 columns (every figure in one row): group width ≥ max(800 px, sum of figure needs), in 40 px steps; none above 1080.
//   2 columns: group width ≥ max(440 px, widest pair), in 40 px steps up to 640.
//   1 column otherwise, and always on phones (viewport ≤ 480 px, the layout approved in session 52).
export const STAT_STEP = 40;
export const FOUR_MIN = 800;
export const FOUR_MAX = 1080;
export const TWO_MIN = 440;
export const TWO_MAX = 640;
const CARD_EXTRA = 33; // 16 px padding on each side + 1 px divider
const LABEL_MIN = 90; // the label's longest word with its help button

/** Width of a figure in em: Hangul 1, ₩ 0.8, digits, separators and Latin 0.62 (tabular figures measure 0.59–0.6). */
export function figureEm(text: string) {
  return [...text].reduce((sum, ch) => sum + (/[ᄀ-ᇿ㄰-㆏가-힣]/.test(ch) ? 1 : ch === '₩' ? 0.8 : 0.62), 0);
}

/** Pixels one stat card needs to keep its figure on one line (32 px primary figure, 28 px otherwise). */
export function statNeed(value: string, primary = false) {
  return Math.max(LABEL_MIN, Math.ceil(figureEm(value) * (primary ? 32 : 28))) + CARD_EXTRA;
}

const step = (px: number, floor: number, cap: number) => {
  const width = Math.max(floor, Math.ceil(px / STAT_STEP) * STAT_STEP);
  return width > cap ? 'none' : String(width);
};

/** data-c4 / data-c2 for a group: the smallest group width (px) at which 4 (all in one row) or 2 columns fit, or 'none'. */
export function statFit(stats: { value: string; primary?: boolean }[]) {
  const needs = stats.map((stat) => statNeed(stat.value, stat.primary));
  const all = needs.reduce((sum, need) => sum + need, 0);
  const pairs = needs.length <= 2 ? all : Math.max(...Array.from({ length: Math.ceil(needs.length / 2) }, (_, i) => needs[2 * i] + (needs[2 * i + 1] ?? 0)));
  return { c4: step(all, FOUR_MIN, FOUR_MAX), c2: step(pairs, TWO_MIN, TWO_MAX) };
}
