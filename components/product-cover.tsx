/* eslint-disable @next/next/no-img-element */
import s from '@/app/site.module.css';

/**
 * Cover of a product registered in Studio (public product-covers bucket or a site asset), shown whole
 * in the A4 frame the built-in covers use. A plain <img>: these are operator uploads outside the
 * optimized local covers, and no remote image source is opened to next/image.
 */
export function ProductCover({ src, alt, eager = false, missing = '표지 준비 중' }: { src: string | null; alt: string; eager?: boolean; missing?: string }) {
  if (!src) return <div className={s.coverMissing} role="img" aria-label={alt || missing}>{missing}</div>;
  return <img className={`${s.coverImage} ${s.productCover}`} src={src} alt={alt} width={900} height={1273} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}
