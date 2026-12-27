import type { ReactNode } from 'react';
import { SiteNav } from '@/components/site-nav';
import { studioBase } from '@/lib/admin/paths';
import { hasStudioGrant } from '@/lib/auth/session';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { journalVisible } from '@/lib/journal';
import { switchedOn } from '@/lib/site/switches';

/**
 * Server wrapper for the main navigation. The operator link (스튜디오 → /studio) is added only when the
 * server finds an active grant for the signed-in user; otherwise nothing about it is sent to the browser
 * (no prop, no path). Display only: /studio authorizes and requires MFA itself.
 */
export async function MainNav({ locale = defaultLocale, children }: { locale?: Locale; children?: ReactNode }) {
  // Without a login menu for visitors neither the library nor Studio is in the menu; see HeaderAuth.
  if (!switchedOn('visitor_login')) return <SiteNav locale={locale} journal={journalVisible()} library={false}>{children}</SiteNav>;
  // Studio stays Korean-only: its link always opens the Korean console (/studio), in every storefront language.
  const operator = await hasStudioGrant() ? { href: studioBase, label: '스튜디오' } : undefined;
  return <SiteNav locale={locale} journal={journalVisible()} operator={operator}>{children}</SiteNav>;
}
