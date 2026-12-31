/* eslint-disable @next/next/no-img-element */
import { preconnect } from 'react-dom';
import s from '@/app/site.module.css';

/**
 * Cover of a product registered in Studio (public product-covers bucket or a site asset), shown whole
 * in the A4 frame the built-in covers use. A plain <img>: these are operator uploads outside the
 * optimized local covers, and no remote image source is opened to next/image.
 */
export function ProductCover({ src, alt, eager = false, missing = '표지 준비 중' }: { src: string | null; alt: string; eager?: boolean; missing?: string }) {
  if (!src) return <div className={s.coverMissing} role="img" aria-label={alt || missing}>{missing}</div>;
  // The page's main picture: asked for first, from a server the browser has not spoken to yet.
  if (eager && src.startsWith('https://')) preconnect(new URL(src).origin);
  return <img className={`${s.coverImage} ${s.productCover}`} src={src} alt={alt} width={900} height={1273} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" />;
}
