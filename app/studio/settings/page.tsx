import { redirect } from 'next/navigation';
import { studioSecurityPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';

/** /studio/settings has one page so far. Authorize first, so the redirect reveals nothing to others. */
export default async function StudioSettings() {
  await requireAdmin(studioSecurityPath);
  redirect(studioSecurityPath);
}
