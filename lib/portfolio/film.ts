import { files } from './assets.ts';

export type Film = { poster: string; width: number; height: number; video: Record<string, string> };

// Only the silent, redacted web export is available to either player.
export const completedFilm: Film = {
  poster: files.poster, width: 540, height: 960, video: { 540: files.film },
};
