import { Suspense } from 'react';
import { priceLabel } from '@/components/storefront';
import { saleState } from '@/lib/commerce/sale';
import s from '@/app/site.module.css';

async function Price({ slug }: { slug: string }) {
  const { prices } = await saleState(); // React cache: one products query per request
  return <>{priceLabel(prices.get(slug))}</>;
}

/**
 * The sale price streams in behind a same-line placeholder, so the page itself renders without waiting
 * for the products query (no layout shift: the text stays on its line). Status codes are unaffected:
 * pages decide 404/redirects before any Suspense boundary.
 */
export function IssuePrice({ slug }: { slug: string }) {
  return <Suspense fallback={<span className={s.loadingText} data-loading="price">가격 확인 중</span>}><Price slug={slug} /></Suspense>;
}
