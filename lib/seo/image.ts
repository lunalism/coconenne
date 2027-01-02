// The address of a picture as search engines and shared links are told it. Pure module.
import { standIn } from '../shop/picture-twin.ts';
import { storageBase } from '../shop/pictures.ts';
import { absoluteUrl, canonicalOrigin } from './policy.ts';

/**
 * Absolute address of a picture, or null for one that is not ours: nothing is said of it then. A path of this site gets the site
 * in front. A whole address is taken only from this site or from the public folders of its own storage. Pictures from Studio are
 * named by their address on this site, because the storage answers with “X-Robots-Tag: none”, and a picture in structured data
 * has to be one that may be indexed.
 */
export function publicImage(src: string | null | undefined, env: Record<string, string | undefined> = process.env): string | null {
  if (!src || /[\s\\<>"]/.test(src)) return null;
  if (src.startsWith('/')) return src.startsWith('//') ? null : absoluteUrl(src);
  let url: URL; try { url = new URL(src); } catch { return null; }
  if (url.username || url.password || url.hash) return null;
  if (url.origin === canonicalOrigin) return url.href;
  const shop = storageBase(env), covers = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (url.search) return null;
  if (shop && url.href.startsWith(`${shop}/`)) { const own = standIn(url.href); return own ? absoluteUrl(own) : url.href; }
  return covers && url.href.startsWith(`${covers}/storage/v1/object/public/product-covers/`) ? url.href : null;
}
