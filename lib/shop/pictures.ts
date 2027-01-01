// Where a product page's pictures come from (docs/IMAGES.md). Every picture exists in the sizes it is shown in, under a name made from its
// content (scripts/shop-pictures.mjs), in a public storage bucket: a browser may keep it for a year, no server works on it when it is
// asked for, and no build ever downloads one (DEC-174).
//
//   storage  straight from the bucket
//   host     without a database, or by COCONENNE_PICTURES=host: the originals in this repository, made smaller by the web host
//
// A picture the storage does not send is asked for once more, then its original on this site stands in (components/picture-guard.tsx).
import { approvedFor, onSite, placeOf, type Place } from './approved.ts';
import list from './pictures.json' with { type: 'json' };
import { pictureBucket } from './picture-twin.ts';
import type { Shot } from './shots.ts';

export type PictureMode = 'host' | 'storage';
type Env = Record<string, string | undefined>;
type Entry = { id: string; w: number; h: number; avif: number[]; webp: number[] };
const entries = list as Record<string, Entry>;

export const pictureMode = (env: Env = process.env): PictureMode => (env.COCONENNE_PICTURES?.trim() === 'host' || !storageBase(env) ? 'host' : 'storage');
/** Public address of the bucket, or null without a database. COCONENNE_PICTURES_URL: another address that serves the same files (measurements). */
export function storageBase(env: Env = process.env): string | null {
  const url = (env.COCONENNE_PICTURES_URL || env.SUPABASE_URL)?.trim().replace(/\/+$/, '');
  return url && /^https?:\/\/[^/]+$/.test(url) ? `${url}/storage/v1/object/public/${pictureBucket}` : null;
}
/** Whether pages may use the pictures of a folder: approved for this place, and there is somewhere to get them from. */
export const pagesShown = (folder: string, env: Env = process.env) => approvedFor(`/previews/${folder}/`, placeOf(env)) && (onSite(`/previews/${folder}/`) || pictureMode(env) === 'storage');

export type Sources = { src: string; srcSet: string; avif: string };
const nameOf = (key: string) => /\/product-covers\/(products\/.+)$/.exec(key)?.[1] ?? key;
/** Null: this picture has no made sizes, is not approved here, or comes from the web host. */
export function sourcesOf(key: string, mode = pictureMode(), base = storageBase(), place: Place = placeOf()): Sources | null {
  const name = nameOf(key);
  if (mode === 'host' || !base || !Object.hasOwn(entries, name) || !approvedFor(name, place)) return null;
  const entry = entries[name], set = (type: 'avif' | 'webp') => entry[type].map((w) => `${base}/p/${entry.id}-${w}.${type} ${w}w`).join(', ');
  return { src: `${base}/p/${entry.id}-${entry.webp.at(-1)}.webp`, srcSet: set('webp'), avif: set('avif') };
}
type Plain = { src: string; width: number; height: number; srcSet?: string; avif?: string; unoptimized?: boolean; original?: string };
/** A picture with its sizes and what may stand in for it, or as it was. One from Studio has its sizes already. */
export function withSources<P extends Plain>(picture: P): P {
  if (picture.srcSet !== undefined) return picture;
  const original = picture.original ?? (onSite(picture.src) ? picture.src : undefined), found = sourcesOf(picture.src);
  return found ? { ...picture, ...found, original, unoptimized: undefined } : original ? { ...picture, original } : picture;
}
/** The same cover in this repository, for one kept in the bucket of product covers: only for the ones the list knows, not for a cover changed later. */
export function siteCover(src: string, slug: string): string | undefined {
  const name = nameOf(src), own = `/covers/${slug}.jpg`;
  return name.startsWith('products/') && Object.hasOwn(entries, name) && Object.hasOwn(entries, own) ? own : undefined;
}
export const galleryShots = (shots: readonly Shot[]): Shot[] => shots.map((shot) => withSources(shot));
