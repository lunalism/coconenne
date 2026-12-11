import { SiteNav } from '@/components/site-nav';
import { studioBase } from '@/lib/admin/paths';
import { hasStudioGrant } from '@/lib/auth/session';

/**
 * Server wrapper for the main navigation. The operator link (스튜디오 → /studio) is added only when the
 * server finds an active grant for the signed-in user; otherwise nothing about it is sent to the browser
 * (no prop, no path). Display only: /studio authorizes and requires MFA itself.
 */
export async function MainNav() {
  return await hasStudioGrant() ? <SiteNav operator={{ href: studioBase, label: '스튜디오' }} /> : <SiteNav />;
}
