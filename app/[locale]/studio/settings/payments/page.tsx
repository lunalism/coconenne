import { saveCardProduct, saveRefundDays } from '@/app/[locale]/studio/payment-actions';
import { PaymentSettingsView } from '@/components/studio-payments';
import { StudioShell } from '@/components/studio-shell';
import { studioPaymentsSettingsPath } from '@/lib/admin/paths';
import type { CardSettings } from '@/lib/admin/payments';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { paymentSettings, paymentsOffText } from '@/lib/payments/config';
import { payments } from '@/lib/payments/provider';
import { siteOrigin } from '@/lib/supabase/config';

export const metadata = { title: '관리자 · 카드·간편결제' };

export default async function StudioPaymentSettings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPaymentsSettingsPath);
  const [{ data, error }, query] = await Promise.all([supabase.rpc('studio_card_settings'), searchParams]);
  const state = payments(), origin = siteOrigin();
  return <StudioShell title="카드·간편결제" path={studioPaymentsSettingsPath} access={access} problem={errorMessage(query.error)} description="결제사 연결 상태를 확인하고 상품 분류를 연결합니다. 계좌이체는 입금 계좌에서 따로 관리합니다.">
    <PaymentSettingsView result={error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, data: data as CardSettings }} deployment={{ on: state.on, text: state.on ? null : paymentsOffText[state.reason] }}
      settings={paymentSettings(process.env)} saved={query.saved} webhookUrl={origin ? `${origin}/api/webhooks/paddle` : null} saveProduct={(category) => saveCardProduct.bind(null, category)} saveDays={saveRefundDays} />
  </StudioShell>;
}
