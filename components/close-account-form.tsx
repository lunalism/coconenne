'use client';

import { Button } from '@mantine/core';
import { useActionState, useEffect, useRef, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { closureAcks, type ClosureState } from '@/lib/account/closure';
import { errorMessage } from '@/lib/commerce/errors';
import s from '@/app/site.module.css';

/** Three confirmations, then one last question. The database checks every one of them again. */
export function CloseAccountForm({ action, fingerprint }: { action: (state: ClosureState, form: FormData) => Promise<ClosureState>; fingerprint: string }) {
  const [state, submit, pending] = useActionState<ClosureState, FormData>(action, { status: 'idle' });
  const [agreed, setAgreed] = useState<Record<string, boolean>>({});
  const [asking, setAsking] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);
  const all = closureAcks.every(({ key }) => agreed[key]);
  // A box ticked before this script ran is ticked on the page but unknown here: the button would stay locked.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { const early = [...form.current!.querySelectorAll<HTMLInputElement>('input[type=checkbox]:checked')].map((box) => [box.name, true]); if (early.length) setAgreed((now) => ({ ...now, ...Object.fromEntries(early) })); }, []);
  useEffect(() => { if (asking) question.current?.focus(); }, [asking]);
  useEffect(() => { if (state.status === 'error') setAsking(false); }, [state]);
  return <form ref={form} action={submit} className={`${s.card} ${s.stack}`} aria-labelledby="confirm-close" data-close-form>
    <h2 id="confirm-close">확인</h2>
    {state.status === 'error' && <p className={s.note} role="alert">{errorMessage(state.code) ?? errorMessage('CN_UNKNOWN')}
      {(state.code === 'CN_CLOSURE_CHANGED' || state.code === 'CN_REAUTH_REQUIRED') && <> <a href="/account/close">화면 새로 고침</a></>}</p>}
    <input type="hidden" name="fingerprint" value={fingerprint} />
    {closureAcks.map(({ key, label }) => <label key={key} className={s.agree}>
      <input type="checkbox" name={key} required checked={!!agreed[key]} onChange={(event) => { const on = event.currentTarget.checked; setAgreed((now) => ({ ...now, [key]: on })); if (!on) setAsking(false); }} /> {label}</label>)}
    {!asking ? <div><Button type="button" variant="default" disabled={!all} onClick={() => setAsking(true)}>탈퇴 계속하기</Button></div>
      : <div className={s.stack} data-close-final><h3 ref={question} tabIndex={-1}>정말 탈퇴할까요?</h3>
        <p>누르면 바로 처리되며 되돌릴 수 없습니다.</p>
        <div className={s.inline}><PendingButton color="red" pendingLabel="탈퇴 처리 중…">탈퇴하기</PendingButton>
          <Button type="button" variant="default" disabled={pending} onClick={() => setAsking(false)}>취소</Button></div></div>}
  </form>;
}
