import type { Picture } from '@/lib/portfolio/assets';

const set = (files: Record<string, string>) => Object.entries(files).map(([width, url]) => `${url} ${width}w`).join(', ');
export const largest = (picture: Picture) => Object.values(picture.webp).at(-1)!;

/**
 * A portfolio picture (public/portfolio): AVIF with WebP fallback, content-hashed files made ahead of time, so nothing is
 * optimized per request. Takes the manifest entry, not its name, so client components never bundle the whole manifest.
 */
export function Img({ picture, alt = '', sizes, className, eager = false, priority = false }: {
  picture: Picture; alt?: string; sizes: string; className?: string; eager?: boolean; priority?: boolean;
}) {
  return <picture>
    <source type="image/avif" srcSet={set(picture.avif)} sizes={sizes} />
    <img src={largest(picture)} srcSet={set(picture.webp)} sizes={sizes} width={picture.width} height={picture.height} alt={alt} className={className}
      loading={eager ? undefined : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : undefined} />
  </picture>;
}

/** The same picture as a DOM element, for the scripted parts (preloading, the Mellow demonstration). Never lazy. */
export function pictureElement(picture: Picture, { alt = '', sizes }: { alt?: string; sizes: string }): HTMLPictureElement {
  const element = document.createElement('picture'), source = document.createElement('source'), img = document.createElement('img');
  source.type = 'image/avif'; source.sizes = sizes; source.srcset = set(picture.avif);
  img.alt = alt; img.width = picture.width; img.height = picture.height; img.decoding = 'async'; img.draggable = false;
  element.append(source, img);
  img.sizes = sizes; img.srcset = set(picture.webp); img.src = largest(picture);
  return element;
}

/** Resolves when the browser has the file it would show here; a failure never blocks the change that waits for it. */
export const preload = (picture: Picture, sizes: string) => pictureElement(picture, { sizes }).querySelector('img')!.decode().catch(() => {});
