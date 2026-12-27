import { Suspense } from 'react';
import { priceLabel } from '@/components/storefront';
import { saleState } from '@/lib/commerce/sale';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import s from '@/app/site.module.css';

async function Price({ slug, locale }: { slug: string; locale: Locale }) {
  const { prices, outside: offers } = await saleState(); // React cache: one products query per request
  const outside = offers.get(slug);
  if (outside) return <>{outside.text}</>;
  return <>{priceLabel(prices.get(slug), locale)}</>;
}

/**
 * The sale price streams in behind a same-line placeholder, so the page itself renders without waiting
 * for the products query (no layout shift: the text stays on its line). Status codes are unaffected:
 * pages decide 404/redirects before any Suspense boundary.
 */
export function IssuePrice({ slug, locale = defaultLocale }: { slug: string; locale?: Locale }) {
  return <Suspense fallback={<span className={s.loadingText} data-loading="price">{catalogMessages[locale].common.priceLoading}</span>}><Price slug={slug} locale={locale} /></Suspense>;
}
