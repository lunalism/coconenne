import { hostingLabel, SellerFooterLines } from '@/components/seller-info';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { aiSupport } from '@/lib/commerce/ai-support-server';
import type { Locale } from '@/lib/i18n/config';
import { hostingProvider } from '@/lib/site/settings-server';
import s from '@/app/site.module.css';

/** Saved seller details in the site footer; nothing at all when they cannot be read (the footer still renders). */
export async function SellerFooter({ locale }: { locale: Locale }) {
  const [seller, hosting, ai] = await Promise.all([sellerInfo(), hostingProvider(), aiSupport(locale)]);
  if (!seller.known && hosting) return <p className={s.sellerFooter}>{`${hostingLabel(locale)} ${hosting}`}</p>;
  return seller.known ? <SellerFooterLines ai={ai} hosting={hosting} values={seller.values} pending={seller.pending} locale={locale} /> : null;
}
