import { files } from './assets.ts';

// The finished film of “Made with Mellow”. Without one, every place that would show it is absent or shows the app's own
// screens: no empty player, no request. Pure module.
//
// To publish a new film: confirm the rights to everything it shows (docs/DECISIONS.md, DEC-093), add its silent,
// metadata-free file and poster to public/portfolio, name them in lib/portfolio/assets.ts and set `completedFilm`.
// Its copy (`film` in lib/portfolio/mellow-copy.ts) must state that film's real length, clip count and places.
// It must be a genuine export from the app: the section says so.
export type Film = { poster: string; width: number; height: number; video: Record<string, string> };

// The owner's 20 second export with number plates covered, silent, approved for the site (DEC-096). One file for the
// homepage's last tab, Made with Mellow and About.
export const completedFilm = { poster: files['film-poster'], width: 540, height: 960, video: { 540: files.film } } as Film | null;
