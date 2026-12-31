// The two addresses of one product picture. Apart from lib/shop/pictures.ts, whose list of all pictures has no place in the browser.
export const pictureBucket = 'shop-pictures', localFolder = '/shop-pictures';
/** What the same file is called on this site, for a picture the storage did not send. */
export function localTwin(address: string): string | null {
  const own = new RegExp(`/storage/v1/object/public/${pictureBucket}/(?:p/([0-9a-f]{16}-\\d+\\.(?:avif|webp))|media/([0-9a-f-]{36})/(original|\\d+)\\.\\w+)$`).exec(address);
  return own ? (own[1] ? `${localFolder}/${own[1]}` : `/api/media/${own[2]}/${own[3]}`) : null;
}
export const localSet = (set: string) => set.split(', ').map((part) => { const [address, size] = part.split(' '), twin = localTwin(address); return twin ? [twin, size].filter(Boolean).join(' ') : part; }).join(', ');
