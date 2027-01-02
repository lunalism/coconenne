'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { PendingButton } from '@/components/pending-button';
import { AiFooterLines } from '@/components/seller-info';
import { exactKst, shortKst } from '@/lib/admin/list';
import { aiChanges, aiContact, aiLabel, aiLanguage, aiLimits, aiMissing, aiStart, aiSupportFrom, type AiRow, type AiSupport } from '@/lib/commerce/ai-support';
import s from '@/app/site.module.css';

export type AiActions = { save: (revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; restore: (id: number, revision: number, form: FormData) => Promise<void> };
const codes = ['ko', 'en', 'ja'] as const;
/** A name above its field, as wide as the form, like the fields above on this page. */
const field = { display: 'grid', gap: 4 } as const, wide = { width: '100%' } as const;

/** Studio → 설정 → 판매자·고객지원 → AI 전화상담 (migration 32). Null rows: the database has no place for it yet. */
export function AiSupportView({ rows, saved = false, actions, lookup }: { rows: readonly AiRow[] | null; saved?: boolean; actions?: AiActions;
  /** Whether the assistant may look things up on this site: another switch, in another place. `on` null: it could not be read. */ lookup?: { on: boolean | null; href: string } }) {
  const newest = rows?.[0], now = newest ? aiSupportFrom(newest.data) : aiStart, can = rows === null ? undefined : actions;
  return <section className={s.studioSection} aria-labelledby="ai-support" data-ai-support={now?.visible ? 'on' : 'off'}>
    <h2 id="ai-support" className={s.sectionTitle}>AI 전화상담</h2>
    <p className={s.meta}>대표전화와 따로 관리합니다. 공개를 끄면 번호와 안내 문구가 방문자 화면의 소스에도 남지 않습니다.</p>
    {lookup && <p data-ai-lookup={lookup.on === null ? 'unread' : lookup.on ? 'on' : 'off'}>번호 공개: <strong>{now?.visible ? '켜짐' : '꺼짐'}</strong> · 통화 중 상품 정보 조회: <strong>{lookup.on === null ? '확인하지 못함' : lookup.on ? '켜짐' : '꺼짐'}</strong> <Link href={lookup.href}>AI 고객상담에서 관리</Link><br /><span className={s.meta}>두 설정은 서로 바꾸지 않습니다.</span></p>}
    {saved && <p className={s.note} role="status">저장했습니다. 다시 배포하지 않아도 방문자 화면에 바로 반영됩니다.</p>}
    {rows === null && <p className={s.note} role="status">아직 데이터베이스에 저장할 자리가 없어 보기만 할 수 있습니다 (마이그레이션 32 적용 전).</p>}
    {!now && <p className={s.note} role="alert">저장된 내용을 읽을 수 없어 방문자에게 AI 상담을 숨기고 있습니다. 아래에서 다시 저장해 주세요.</p>}
    <AiForm key={newest?.id ?? 0} now={now ?? aiStart} action={can?.save.bind(null, newest?.id ?? 0)} />
    {rows && rows.length > 0 && <details className={s.notice} data-ai-history><summary>변경 기록 {rows.length}개{rows.length === 20 ? ' (최근 것만)' : ''}</summary>
      <ul className={s.plainList}>{rows.map((row, index) => { const data = aiSupportFrom(row.data), before = rows[index + 1] ? aiSupportFrom(rows[index + 1].data) : aiStart, changes = data && before && (index + 1 < rows.length || rows.length < 20) ? aiChanges(before, data) : [];
        return <li key={row.id} data-ai-row={row.id}><strong><time dateTime={row.at} title={exactKst(row.at)}>{shortKst(row.at)}</time></strong>{index === 0 && ' · 지금 설정'}{row.restored_from !== null && ` · ${row.restored_from}번 설정으로 되돌림`}
          <br />{changes.length ? changes.join(', ') : '처음 상태와 같음'}{row.note && <span className={s.meta}> · {row.note}</span>}
          {index > 0 && data && <form action={can?.restore.bind(null, row.id, newest!.id)} className={s.inline}><label><input type="checkbox" name="confirmed" required disabled={!can} /> 이때의 설정을 다시 씁니다 ({data.visible ? '공개' : '비공개'})</label><PendingButton size="xs" variant="default" disabled={!can}>되돌리기</PendingButton></form>}</li>; })}</ul></details>}
  </section>;
}

function AiForm({ now, action }: { now: AiSupport; action?: (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState> }) {
  const [state, submit] = useActionState(action ?? (async (previous: OfferSaveState) => previous), { status: 'idle' } as OfferSaveState);
  const [next, setNext] = useState(now), changes = aiChanges(now, next), missing = aiMissing(next), problem = state.status === 'invalid' ? state.errors.form : null;
  const set = (key: keyof AiSupport, value: string | boolean) => setNext((old) => ({ ...old, [key]: value === '' ? null : value }));
  return <form action={submit} className={s.listingForm} data-ai-form>
    {problem && <p role="alert">{problem}</p>}
    <label><input type="checkbox" role="switch" name="visible" checked={next.visible} disabled={!action} onChange={(event) => set('visible', event.currentTarget.checked)} /> <strong>{aiLabel('visible')}</strong>{' '}
      <span className={s.pill} data-tone={next.visible ? 'ok' : 'muted'}>{next.visible ? '켜짐' : '꺼짐'}</span></label>
    <label>{aiLabel('phone')}<input className={s.input} name="phone" inputMode="tel" maxLength={30} autoComplete="off" disabled={!action} value={next.phone ?? ''} onChange={(event) => set('phone', event.currentTarget.value)} /></label>
    {codes.map((code) => <fieldset key={code} className={s.sellerGroup} style={{ display: 'grid', gap: 12 }} disabled={!action}><legend>{aiLanguage[code]}</legend>
      <label style={field}>상담원 이름<input className={s.input} style={wide} name={`name_${code}`} lang={code} maxLength={aiLimits.name} autoComplete="off" value={next[`name_${code}`] ?? ''} onChange={(event) => set(`name_${code}`, event.currentTarget.value)} /></label>
      <label style={field}>상담 가능 시간 (선택)<input className={s.input} style={wide} name={`hours_${code}`} lang={code} maxLength={aiLimits.hours} autoComplete="off" placeholder="확인한 시간만 적습니다. 비우면 나오지 않습니다" value={next[`hours_${code}`] ?? ''} onChange={(event) => set(`hours_${code}`, event.currentTarget.value)} /></label>
      <label style={field}>안내 문구<textarea className={s.input} style={wide} name={`notice_${code}`} lang={code} rows={4} maxLength={aiLimits.notice} value={next[`notice_${code}`] ?? ''} onChange={(event) => set(`notice_${code}`, event.currentTarget.value)} /></label></fieldset>)}
    <div className={s.previewFrame} data-ai-preview><h3 className={s.drawerSub}>공개했을 때의 모습</h3>
      {missing.length ? <p className={s.meta}>아직 비어 있음: {missing.join(', ')}</p> : codes.map((code) => <div key={code} lang={code} className={s.sellerFooter}><AiFooterLines contact={aiContact({ ...next, visible: true }, code)} /></div>)}</div>
    {changes.length > 0 && <div className={s.note} style={{ display: 'grid', gap: 12, justifyItems: 'start' }} data-ai-changes><p style={{ margin: 0 }}><strong>저장하면 바뀌는 것</strong></p><ul style={{ margin: 0 }}>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
      {next.visible && <label><input type="checkbox" name="ready" required /> 직접 전화해 AI 응대와 녹음 안내를 확인했고, 개인정보 처리방침에 AI 상담 내용이 공개되어 있습니다 (비공개 시험 사이트에서는 표시 확인용)</label>}
      <label>메모 (선택) <input className={s.input} name="note" maxLength={200} autoComplete="off" /></label>
      <label><input type="checkbox" name="confirmed" required /> 바뀔 내용을 확인했습니다</label><PendingButton disabled={!action}>AI 상담 저장</PendingButton></div>}
  </form>;
}
