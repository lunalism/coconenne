// The finished film of “Made with Mellow”. Without one, every place that would show it is absent or shows the app's own
// screens: no empty player, no request. Pure module.
//
// To publish a new film: confirm the rights to everything it shows (docs/DECISIONS.md, DEC-093), add its silent,
// metadata-free file and poster to public/portfolio, name them in lib/portfolio/assets.ts and set `completedFilm`.
// Its copy (`film` in lib/portfolio/mellow-copy.ts) must state that film's real length, clip count and places.
// It must be a genuine export from the app: the section says so.
export type Film = { poster: string; width: number; height: number; video: Record<string, string> };

export const completedFilm = null as Film | null;
