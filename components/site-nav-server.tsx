import { SiteNav } from '@/components/site-nav';
import { studioBase } from '@/lib/admin/paths';
import { hasStudioGrant } from '@/lib/auth/session';
import { koreanFreePath } from '@/lib/i18n/catalog/korean-series';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';

/**
 * Server wrapper for the main navigation. The operator link (스튜디오 → /studio) is added only when the
 * server finds an active grant for the signed-in user; otherwise nothing about it is sent to the browser
 * (no prop, no path). Display only: /studio authorizes and requires MFA itself.
 */
export async function MainNav({ locale = defaultLocale }: { locale?: Locale }) {
  // Studio stays Korean-only: its link always opens the Korean console (/studio), in every storefront language.
  // English and Japanese feature the English-explained Korean Handwriting free workbook where that edition is served.
  const freeHref = locale !== defaultLocale && editionServed('korean-handwriting-en', (await currentAvailability()).served) ? koreanFreePath : '/free-workbook';
  return await hasStudioGrant() ? <SiteNav locale={locale} freeHref={freeHref} operator={{ href: studioBase, label: '스튜디오' }} /> : <SiteNav locale={locale} freeHref={freeHref} />;
}
