// Where a product page's pictures come from (P4.12, docs/IMAGES.md). Every picture exists in the sizes it is shown in, under a name made
// from its content (scripts/shop-pictures.mjs), so a browser may keep it for a year, and no server works on it when it is asked for.
//
//   host     next/image as before P4.12-FINAL: made smaller by the web host at request time
//   static   the made sizes, from this site's own address
//   hybrid   what the first screen shows from this site, inside pages and enlarged ones from the storage
//   storage  all of them straight from the public storage bucket
//
// The same files are in this site's own build as well: a picture the storage does not send is asked for here (components/picture-guard.tsx).
import list from './pictures.json' with { type: 'json' };
import { localFolder, pictureBucket } from './picture-twin.ts';
import type { Shot } from './shots.ts';

export type PictureMode = 'host' | 'static' | 'hybrid' | 'storage';
export const pictureModes: readonly PictureMode[] = ['host', 'static', 'hybrid', 'storage'];
/** Chosen by measurement (docs/IMAGES.md). COCONENNE_PICTURES changes it without a line of code. */
export const defaultMode: PictureMode = 'storage';
type Entry = { id: string; w: number; h: number; avif: number[]; webp: number[] };
const entries = list as Record<string, Entry>;

/** Without the made files in this build (a copy from the repository alone) everything stays as it was. */
export function pictureMode(env: Record<string, string | undefined> = process.env, made = process.env.SHOP_PICTURES === '1'): PictureMode {
  if (!made) return 'host';
  const wanted = env.COCONENNE_PICTURES?.trim() as PictureMode, mode = pictureModes.includes(wanted) ? wanted : defaultMode;
  return (mode === 'storage' || mode === 'hybrid') && !storageBase(env) ? 'static' : mode;
}
/** Public address of the bucket, or null without a database. COCONENNE_PICTURES_URL: another address that serves the same files (measurements). */
export function storageBase(env: Record<string, string | undefined> = process.env): string | null {
  const url = (env.COCONENNE_PICTURES_URL || env.SUPABASE_URL)?.trim().replace(/\/+$/, '');
  return url && /^https?:\/\/[^/]+$/.test(url) ? `${url}/storage/v1/object/public/${pictureBucket}` : null;
}
export type Sources = { src: string; srcSet: string; avif: string };
/** `first`: on the first screen of a page. Null: this picture has no made sizes, or they are switched off. */
export function sourcesOf(key: string, first = false, mode = pictureMode(), base = storageBase()): Sources | null {
  const name = /\/product-covers\/(products\/.+)$/.exec(key)?.[1] ?? key;
  if (mode === 'host' || !Object.hasOwn(entries, name)) return null;
  const entry = entries[name], from = mode === 'static' || (mode === 'hybrid' && first) || !base ? localFolder : `${base}/p`;
  const set = (type: 'avif' | 'webp') => entry[type].map((w) => `${from}/${entry.id}-${w}.${type} ${w}w`).join(', ');
  return { src: `${from}/${entry.id}-${entry.webp.at(-1)}.webp`, srcSet: set('webp'), avif: set('avif') };
}
type Plain = { src: string; width: number; height: number; srcSet?: string; avif?: string; unoptimized?: boolean };
/** A picture with its sizes, or as it was. One from Studio has them already. */
export function withSources<P extends Plain>(picture: P, first = false): P {
  const found = picture.srcSet === undefined ? sourcesOf(picture.src, first) : null;
  return found ? { ...picture, ...found, unoptimized: undefined } : picture;
}
/** The cover opens the page; everything after it is an inside page. */
export const galleryShots = (shots: readonly Shot[]): Shot[] => shots.map((shot, at) => withSources(shot, at === 0));
