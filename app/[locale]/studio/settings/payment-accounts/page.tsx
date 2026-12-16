import { deletePaymentAccount, movePaymentAccount, savePaymentAccount, setPaymentAccountStatus } from '@/app/[locale]/studio/actions';
import { PaymentAccountsView, type PaymentAccountRow } from '@/components/studio-accounts';
import { StudioShell } from '@/components/studio-shell';
import { studioPaymentAccountsPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 입금 계좌' };

const savedText: Record<string, string> = {
  created: '계좌를 추가했습니다. ‘사용 시작’을 눌러야 고객 주문 화면에 표시됩니다.',
  updated: '계좌 정보를 저장했습니다. 새 주문부터 적용되고, 기존 주문의 입금 안내는 그대로입니다.',
  active: '계좌 사용을 시작했습니다. 이제 새 주문에서 이 은행을 고를 수 있습니다.',
  inactive: '계좌 사용을 중지했습니다. 이미 이 계좌로 만든 주문의 입금 안내는 그대로입니다.',
  archived: '계좌를 보관했습니다. 주문 기록에는 그대로 남습니다.',
  moved: '계좌 순서를 바꿨습니다.',
  deleted: '주문에 쓰인 적 없는 계좌를 삭제했습니다.',
};

/**
 * Studio → 설정 → 입금 계좌 (DEC-052). Same gate as every studio page (grant + registered aal2 session,
 * decided in SQL); the list comes from public.studio_payment_accounts(), which re-checks it, and the
 * accounts table itself has no Data API privilege.
 */
export default async function StudioPaymentAccounts({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPaymentAccountsPath);
  const query = await searchParams;
  const { data, error } = await supabase.rpc('studio_payment_accounts');
  const result = error ? { ok: false as const, code: errorCode(error) }
    : { ok: true as const, rows: ((data ?? []) as PaymentAccountRow[]).map((row) => ({ ...row, order_count: Number(row.order_count) })) };
  return <StudioShell title="입금 계좌" path={studioPaymentAccountsPath} access={access} problem={errorMessage(query.error)}
    description="고객이 계좌이체로 주문할 때 고를 수 있는 계좌를 관리합니다.">
    <PaymentAccountsView result={result} saved={savedText[query.saved ?? '']}
      actions={{
        save: (id) => savePaymentAccount.bind(null, id),
        setStatus: (id, status) => setPaymentAccountStatus.bind(null, id, status),
        move: (id, offset) => movePaymentAccount.bind(null, id, offset),
        remove: (id) => deletePaymentAccount.bind(null, id),
      }} />
  </StudioShell>;
}
