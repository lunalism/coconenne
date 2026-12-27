import { issues } from '@/lib/catalog';
import { availabilityLine } from '@/lib/commerce/readiness';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';
import { salesMode } from '@/lib/site/switches';

/**
 * Footer availability line, derived from the same sources as the pages: sale readiness from Supabase
 * (public.catalog_sale) for the monthly issues and the configured download location for the free
 * workbook. Nothing is hard-coded as on sale; a price alone does not count.
 */
export async function availabilityText() {
  const sale = await saleState();
  return availabilityLine(issues.map((issue) => issue.slug), new Map([...sale.items, ...[...sale.outside].map(([slug, { view }]) => [slug, { ...sale.items.get(slug), slug, orderable: view.state === 'on_sale' }] as const)]), sale.known, !!freeWorkbookUrl(), salesMode() === 'external' ? '' : undefined);
}

export async function FooterStatus({ className }: { className?: string }) {
  return <p className={className}>{await availabilityText()}</p>;
}
