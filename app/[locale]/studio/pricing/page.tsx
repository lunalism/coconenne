import { Calculator } from '@/components/studio-pricing';
import { StudioShell } from '@/components/studio-shell';
import { studioPricingPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';

export const metadata = { title: '관리자 · 수익 계산기' };

export default async function StudioPricing() {
  const { access } = await requireAdmin(studioPricingPath);
  return <StudioShell title="수익 계산기" path={studioPricingPath} access={access} bare><Calculator /></StudioShell>;
}
