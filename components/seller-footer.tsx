import { SellerFooterLines } from '@/components/seller-info';
import { sellerInfo } from '@/lib/commerce/seller-server';

/** Saved seller details in the site footer; nothing at all when they cannot be read (the footer still renders). */
export async function SellerFooter({ locale }: { locale: string }) {
  const seller = await sellerInfo();
  return seller.known ? <SellerFooterLines values={seller.values} pending={seller.pending} locale={locale} /> : null;
}
