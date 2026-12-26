// The finished film of “Made with Mellow”. A film is published only when its footage and sound may be public; until then
// the whole section is absent from the page (no placeholder that looks like a broken player). Pure module.
//
// To publish one: add its silent, metadata-free files and poster to public/portfolio and lib/portfolio/assets.ts, then
// set `published`. Any film works, as long as it is a genuine export from the app: the section says so.
export type Film = { poster: string; width: number; height: number; video: Record<string, string> };

const published: Film | null = null;

/**
 * The film to show, or null. Local review only: COCONENNE_FILM_REVIEW names the owner's derivatives on this computer
 * (http on a loopback host, e.g. http://127.0.0.1:8392/_review/mellow-film-01). Refused on every Vercel deployment.
 */
export function completedFilm(env: Record<string, string | undefined>): Film | null {
  if (published) return published;
  const base = env.COCONENNE_FILM_REVIEW?.trim();
  if (!base || env.VERCEL !== undefined || env.VERCEL_ENV !== undefined || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[\w./-]+$/.test(base)) return null;
  return { poster: `${base}-poster-0-540.webp`, width: 540, height: 960, video: { 540: `${base}-540.mp4`, 720: `${base}-720.mp4`, 1080: `${base}-1080.mp4` } };
}
