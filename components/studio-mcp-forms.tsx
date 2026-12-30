'use client';

import { Button } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { CopyButton } from '@/components/copy-button';
import { PendingButton } from '@/components/pending-button';
import { mcpChanges, mcpFlagLabels, mcpFlags, mcpKeyDays, type McpSettings } from '@/lib/mcp/studio';
import s from '@/app/site.module.css';

export function McpSettingsForm({ now, action }: { now: McpSettings; action?: (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState> }) {
  const [state, submit] = useActionState(action ?? (async (previous: OfferSaveState) => previous), { status: 'idle' } as OfferSaveState);
  const [next, setNext] = useState(now), changes = mcpChanges(now, next);
  return <form action={submit} className={s.listingForm} data-mcp-form>
    {state.status === 'invalid' && <p role="alert">{state.errors.form}</p>}
    {mcpFlags.map((flag) => <label key={flag} style={{ display: 'grid', gap: 2 }}><span><input type="checkbox" role="switch" name={flag} checked={next[flag]} disabled={!action} onChange={(event) => { const on = event.currentTarget.checked; setNext((old) => ({ ...old, [flag]: on })); }} /> <strong>{mcpFlagLabels[flag].name}</strong>{' '}
      <span className={s.pill} data-tone={next[flag] && (flag === 'enabled' || next.enabled) ? 'ok' : 'muted'}>{!next[flag] ? '꺼짐' : flag !== 'enabled' && !next.enabled ? '전체가 꺼져 있어 멈춤' : '켜짐'}</span></span><span className={s.meta} style={{ margin: 0 }}>{mcpFlagLabels[flag].about}</span></label>)}
    {changes.length > 0 && <div className={s.note} style={{ display: 'grid', gap: 12, justifyItems: 'start' }} data-mcp-changes><p style={{ margin: 0 }}><strong>저장하면 바뀌는 것</strong></p><ul style={{ margin: 0 }}>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
      <label>메모 (선택) <input className={s.input} name="note" maxLength={200} autoComplete="off" /></label>
      <label><input type="checkbox" name="confirmed" required /> 바뀔 내용을 확인했습니다</label><PendingButton disabled={!action}>조회 설정 저장</PendingButton></div>}
  </form>;
}

const url64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
/** The key is made here and only its SHA-256 is sent. It is on the screen until the operator closes it, and nowhere else. */
export function McpKeyForm({ add, full }: { add?: (hash: string, label: string, days: number | null) => Promise<{ ok: true } | { ok: false; message: string }>; full: boolean }) {
  const [label, setLabel] = useState(''), [days, setDays] = useState(''), [key, setKey] = useState<string | null>(null), [shown, setShown] = useState(false), [problem, setProblem] = useState<string | null>(null), [busy, start] = useTransition(), router = useRouter();
  const make = () => start(async () => {
    setProblem(null);
    try {
      const made = `coco_${url64(crypto.getRandomValues(new Uint8Array(32)))}`, hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(made)));
      const done = await add!(hash, label, days === 'none' ? null : Number(days));
      if (done.ok) { setKey(made); setLabel(''); setDays(''); } else setProblem(done.message);
    } catch { setProblem('연결이 끊겨 등록되었는지 확인하지 못했습니다. 화면을 새로 고쳐 목록을 확인해 주세요.'); }
  });
  if (key) return <div className={s.note} role="status" data-mcp-new-key style={{ display: 'grid', gap: 12, justifyItems: 'start' }}><p style={{ margin: 0 }}><strong>새 키를 만들었습니다.</strong> 이 화면을 닫으면 다시 볼 수 없습니다. 한국AI통신 콘솔의 인증 정보 칸에 바로 붙여 넣고, 채팅이나 이메일로 보내지 마세요.</p>
    <code style={{ overflowWrap: 'anywhere' }} data-mcp-key={shown ? 'shown' : 'hidden'}>{shown ? key : '•'.repeat(24)}</code>
    <span className={s.inline}><Button type="button" size="xs" variant="default" onClick={() => setShown(!shown)}>{shown ? '가리기' : '보기'}</Button> <CopyButton value={key} label="연결 키" /> <Button type="button" size="xs" variant="default" onClick={() => { setKey(null); setShown(false); router.refresh(); }}>옮겨 적었습니다. 닫기</Button></span></div>;
  return <form className={s.listingForm} data-mcp-key-form onSubmit={(event) => { event.preventDefault(); make(); }}>
    {problem && <p role="alert">{problem}</p>}
    <label>키 이름<input className={s.input} value={label} onChange={(event) => setLabel(event.currentTarget.value)} maxLength={40} required autoComplete="off" placeholder="예: 한국AI통신 코코" disabled={!add || full} /></label>
    <label>쓸 수 있는 기간<select className={s.input} value={days} onChange={(event) => setDays(event.currentTarget.value)} required disabled={!add || full}><option value="">골라 주세요</option>{mcpKeyDays.map((item) => <option key={item.name} value={item.days ?? 'none'}>{item.name}</option>)}</select></label>
    <p className={s.meta}>기간이 지나면 폐기한 키처럼 바로 거절됩니다. 통화는 계속되지만 AI가 가격을 확인하지 못합니다.</p>
    <PendingButton disabled={!add || full || busy}>{busy ? '만드는 중…' : '새 연결 키 만들기'}</PendingButton>
    {full && <p className={s.meta}>지금 두 개를 쓰고 있습니다. 하나를 폐기해야 새로 만들 수 있습니다.</p>}
  </form>;
}
