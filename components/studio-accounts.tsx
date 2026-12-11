import { TextInput } from '@mantine/core';
import { PendingButton } from '@/components/pending-button';
import { Pill } from '@/components/studio-views';
import { exactKst, shortKst } from '@/lib/admin/list';
import s from '@/app/site.module.css';

export type PaymentAccountRow = {
  id: string; bank_name: string; account_number: string; account_holder: string; status: 'inactive' | 'active' | 'archived';
  sort_order: number; created_at: string; updated_at: string; archived_at: string | null; order_count: number;
};
type Action = (form: FormData) => Promise<void>;
export type AccountActions = {
  save: (id: string | null) => Action;
  setStatus: (id: string, status: 'inactive' | 'active' | 'archived') => Action;
  move: (id: string, offset: -1 | 1) => Action;
  remove: (id: string) => Action;
};

const statusName = { active: '사용 중', inactive: '사용 안 함', archived: '보관' } as const;
const statusTone = { active: 'ok', inactive: 'muted', archived: 'info' } as const;
const disabledNote = '검토용 합성 화면에서는 실행되지 않습니다.';

function Fields({ account, disabled }: { account?: PaymentAccountRow; disabled: boolean }) {
  return <div className={s.accountFields}>
    <TextInput name="bank" label="은행" required maxLength={40} defaultValue={account?.bank_name} disabled={disabled} autoComplete="off" />
    <TextInput name="number" label="계좌번호" required maxLength={40} defaultValue={account?.account_number} disabled={disabled}
      inputMode="numeric" autoComplete="off" description="숫자와 하이픈" />
    <TextInput name="holder" label="예금주" required maxLength={60} defaultValue={account?.account_holder} disabled={disabled} autoComplete="off" />
  </div>;
}

/**
 * Studio → 설정 → 입금 계좌. Renders what it is given and authorizes nothing: the /studio page passes
 * public.studio_payment_accounts() after requireAdmin(), and every action re-checks full Studio
 * authorization in SQL. The local review copy passes synthetic rows and no actions.
 */
export function PaymentAccountsView({ result, actions, saved }: {
  result: { ok: true; rows: PaymentAccountRow[] } | { ok: false; code: string }; actions?: AccountActions; saved?: string;
}) {
  if (!result.ok) return <div className={s.studioBody}><p className={s.note} role="alert">입금 계좌를 불러오지 못했습니다 ({result.code}). 새 주문 화면은 계좌 상태를 따로 확인합니다.</p></div>;
  const live = result.rows.filter((row) => row.status !== 'archived');
  const archived = result.rows.filter((row) => row.status === 'archived');
  const active = live.filter((row) => row.status === 'active').length;
  const disabled = !actions;
  return <div className={s.studioBody}>
    {saved && <p className={s.note} role="status">{saved}</p>}
    {active === 0
      ? <p className={s.note} role="alert">사용 중인 입금 계좌가 없습니다. 지금은 새 계좌이체 주문을 받을 수 없고, 교재 화면에는 ‘판매 준비 중’이 표시됩니다.</p>
      : <p className={s.meta}>사용 중 {active}개 · 고객은 주문할 때 사용 중인 계좌의 은행만 고를 수 있고, 주문 후 그 계좌의 번호와 예금주가 주문에 저장됩니다.</p>}
    <section aria-labelledby="accounts-title" className={s.studioSection}>
      <h2 id="accounts-title" className={s.sectionTitle}>계좌 <span className={s.scope}>위에서부터 고객에게 보이는 순서</span></h2>
      {live.length === 0 ? <p className={s.meta}>등록된 계좌가 없습니다.</p> : <ol className={s.accountList}>
        {live.map((account, index) => <li key={account.id} className={s.accountItem} data-status={account.status}>
          <div className={s.accountHead}>
            <strong>{account.bank_name}</strong>
            <span className={s.accountNumber}>{account.account_number}</span>
            <span>{account.account_holder}</span>
            <Pill tone={statusTone[account.status]}>{statusName[account.status]}</Pill>
            <span className={s.cellNote} title={exactKst(account.updated_at)}>주문 {account.order_count}건 · 수정 {shortKst(account.updated_at)} · ID {account.id.slice(0, 8)}…</span>
          </div>
          <div className={s.accountActions}>
            {account.status === 'inactive'
              ? <form action={actions?.setStatus(account.id, 'active')}><PendingButton size="xs" disabled={disabled}>사용 시작</PendingButton></form>
              : <form action={actions?.setStatus(account.id, 'inactive')}><PendingButton size="xs" variant="default" disabled={disabled}>사용 중지</PendingButton></form>}
            <form action={actions?.move(account.id, -1)}><PendingButton size="xs" variant="default" disabled={disabled || index === 0} aria-label={`${account.bank_name} 위로`}>위로</PendingButton></form>
            <form action={actions?.move(account.id, 1)}><PendingButton size="xs" variant="default" disabled={disabled || index === live.length - 1} aria-label={`${account.bank_name} 아래로`}>아래로</PendingButton></form>
            {account.status === 'inactive' && (account.order_count > 0
              ? <form action={actions?.setStatus(account.id, 'archived')}><PendingButton size="xs" variant="default" disabled={disabled}>보관</PendingButton></form>
              : <form action={actions?.remove(account.id)}><PendingButton size="xs" variant="default" color="red" disabled={disabled}>삭제</PendingButton></form>)}
          </div>
          <details className={s.rowAction}><summary>정보 수정</summary>
            <form action={actions?.save(account.id)} className={s.stack}>
              <Fields account={account} disabled={disabled} />
              <p className={s.meta}>이미 생성된 주문의 입금 안내는 바뀌지 않습니다. 새 주문부터 수정한 정보가 쓰입니다.</p>
              <div><PendingButton size="xs" disabled={disabled}>저장</PendingButton></div>
            </form>
          </details>
        </li>)}
      </ol>}
      {disabled && <p className={s.meta}>{disabledNote}</p>}
    </section>
    <section aria-labelledby="account-add" className={s.studioSection}>
      <h2 id="account-add" className={s.sectionTitle}>계좌 추가 <span className={s.scope}>추가한 계좌는 ‘사용 안 함’으로 시작합니다</span></h2>
      <form action={actions?.save(null)} className={s.stack}>
        <Fields disabled={disabled} />
        <div><PendingButton size="xs" disabled={disabled}>계좌 추가</PendingButton></div>
      </form>
    </section>
    {archived.length > 0 && <section aria-labelledby="accounts-archived" className={s.studioSection}>
      <h2 id="accounts-archived" className={s.sectionTitle}>보관한 계좌 <span className={s.scope}>주문 기록에 남아 있어 삭제하지 않습니다</span></h2>
      <ul className={s.accountList}>{archived.map((account) => <li key={account.id} className={s.accountItem} data-status="archived">
        <div className={s.accountHead}><strong>{account.bank_name}</strong><span className={s.accountNumber}>{account.account_number}</span>
          <span>{account.account_holder}</span><Pill tone="info">보관</Pill>
          <span className={s.cellNote}>주문 {account.order_count}건 · 보관 {account.archived_at ? shortKst(account.archived_at) : '—'}</span></div>
      </li>)}</ul>
    </section>}
    <p className={s.footnote}>계좌 변경은 감사 기록에 남지만, 감사 기록에는 계좌 ID와 바뀐 항목 이름만 저장하고 은행·계좌번호·예금주는 저장하지 않습니다.</p>
  </div>;
}
