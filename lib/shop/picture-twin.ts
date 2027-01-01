// What may stand in for a product picture that did not come. Apart from lib/shop/pictures.ts, whose list of all pictures has no place in the browser.
export const pictureBucket = 'shop-pictures';
/** Asks this site for the original, which it gives only while the product is public (app/api/shop-picture). */
export const originalPath = '/api/shop-picture';
/** Another address of the same picture on this site: that of a file from Studio (app/api/media decides), or the built-in original. Null: there is none. */
export function standIn(address: string, original?: string): string | null {
  const studio = new RegExp(`/storage/v1/object/public/${pictureBucket}/media/([0-9a-f-]{36})/(original|\\d+)\\.\\w+(?:\\?|$)`).exec(address);
  if (studio) return `/api/media/${studio[1]}/${studio[2]}`;
  return original?.startsWith('/') ? `${originalPath}${original}` : null;
}
