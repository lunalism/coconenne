import { issues } from '@/lib/catalog';
import { availabilityLine } from '@/lib/commerce/readiness';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';
import { findKoreanIssue } from '@/lib/i18n/catalog/korean-series';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';
import { salesMode } from '@/lib/site/switches';

/**
 * Footer availability line, derived from the same sources as the pages: sale readiness from Supabase
 * (public.catalog_sale) for the monthly issues and the configured download location for the free
 * workbook. Nothing is hard-coded as on sale; a price alone does not count.
 */
export async function availabilityText() {
  const [sale, { served }] = await Promise.all([saleState(), currentAvailability()]);
  // One diary in five colours is one purchase, and a workbook counts only where its pages are open.
  const bought = new Set<string>(), own = new Set(issues.map((issue) => issue.slug));
  const counted = [...sale.outside].filter(([slug, { view }]) => {
    const korean = findKoreanIssue(slug), url = view.state === 'on_sale' ? view.offers[0].url : null;
    if (own.has(slug) || !url) return true;
    if ((korean && !editionServed(korean.edition, served)) || bought.has(url)) return false;
    bought.add(url);
    return true;
  });
  const others = new Set(counted.map(([slug]) => slug)), items = [...sale.items].filter(([slug]) => !sale.outside.has(slug) || others.has(slug));
  return availabilityLine(issues.map((issue) => issue.slug), new Map([...items, ...counted.map(([slug, { view }]) => [slug, { ...sale.items.get(slug), slug, orderable: view.state === 'on_sale' }] as const)]), sale.known, !!(await freeWorkbookUrl()), salesMode() === 'external' ? '' : undefined);
}

export async function FooterStatus({ className }: { className?: string }) {
  return <p className={className}>{await availabilityText()}</p>;
}
