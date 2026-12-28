import { hostingLabel, SellerFooterLines } from '@/components/seller-info';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { hostingProvider } from '@/lib/site/settings-server';
import s from '@/app/site.module.css';

/** Saved seller details in the site footer; nothing at all when they cannot be read (the footer still renders). */
export async function SellerFooter({ locale }: { locale: string }) {
  const [seller, hosting] = await Promise.all([sellerInfo(), hostingProvider()]);
  if (!seller.known && hosting) return <p className={s.sellerFooter}>{`${hostingLabel(locale)} ${hosting}`}</p>;
  return seller.known ? <SellerFooterLines hosting={hosting} values={seller.values} pending={seller.pending} locale={locale} /> : null;
}
