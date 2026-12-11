import { issues } from '@/lib/catalog';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';

/**
 * Footer availability line, derived from the same sources as the pages:
 * published Supabase prices for the monthly issues and the configured
 * download location for the free workbook. Nothing is hard-coded as on sale.
 */
export async function availabilityText() {
  const sale = await saleState();
  const onSale = issues.filter((issue) => sale.prices.has(issue.slug)).length;
  const monthly = !sale.known ? '월간 교재 판매 정보 확인 중'
    : onSale === 0 ? `월간 교재 ${issues.length}권 판매 준비 중 (가격 미정)`
    : onSale === issues.length ? `월간 교재 ${issues.length}권 판매 중`
    : `월간 교재 ${onSale}권 판매 중 · ${issues.length - onSale}권 준비 중`;
  const free = freeWorkbookUrl() ? '무료 교정 워크북 배포 중' : '무료 교정 워크북 배포 준비 중';
  return `${monthly} · ${free}`;
}

export async function FooterStatus({ className }: { className?: string }) {
  return <p className={className}>{await availabilityText()}</p>;
}
