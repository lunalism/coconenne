'use client';

import { Button } from '@mantine/core';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { exactKst, shortKst } from '@/lib/admin/list';
import { allOpen, controlChanges, controlLabels, controlNames, controlScope, isStopped, noticeNames, saleControlsFrom, stopped, stops, type Stop, type ControlRow, type SaleControls } from '@/lib/commerce/controls';
import { offerCopy } from '@/lib/commerce/offers';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import s from '@/app/site.module.css';

export type ControlActions = { save: (revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; restore: (id: number, revision: number, form: FormData) => Promise<void> };
const hints: Partial<Record<(typeof controlNames)[number], string>> = { all: '끄면 세 언어의 유료 구매 버튼이 모두 사라집니다. 무료 상품 연결과 무료 교재 받기는 아래 스위치를 따로 꺼야 멈춥니다. 언어별 설정은 그대로 남습니다.', free: '일본어 손글씨와 한국어 손글씨 무료 교재의 받기 버튼입니다.', outside_free: '다이어리 1월 샘플, 일본어 활용표, Studio에서 무료로 등록한 상품처럼 Gumroad에서 받는 무료 상품입니다.' };
const languages = { ko: '한국어', en: '영어', ja: '일본어' } as const;

/** Studio → 판매 링크 → 전체 판매 설정 (migration 31). Null rows: the database has no place for it yet. */
export function SaleControlsView({ rows, base, saved = false, actions }: { rows: readonly ControlRow[] | null; base: string; saved?: boolean; actions?: ControlActions }) {
  const newest = rows?.[0], now = newest ? saleControlsFrom(newest.data) : allOpen, can = rows === null ? undefined : actions;
  return <section className={s.studioSection} aria-labelledby="sale-controls" data-sale-controls={newest?.id ?? 0}>
    <h2 id="sale-controls" className={s.sectionTitle}>전체 판매 설정</h2>
    {saved && <p className={s.note} role="status">저장했습니다. 다시 배포하지 않아도 새로 여는 화면부터 바로 반영됩니다. 이미 열어 둔 화면은 방문자가 그 탭으로 돌아올 때 바뀝니다.</p>}
    {rows === null && <p className={s.note} role="status">아직 데이터베이스에 저장할 자리가 없어 보기만 할 수 있습니다 (마이그레이션 31 적용 전). 지금은 모두 켜진 상태로 동작합니다.</p>}
    {!now && <p className={s.note} role="alert">저장된 설정을 읽을 수 없어 방문자에게 구매 버튼을 숨기고 있습니다. 아래에서 다시 저장해 주세요.</p>}
    {now && <p id="sale-scope" style={{ margin: 0 }}><strong>지금 방문자에게 보이는 상태</strong></p>}
    {now && <ul className={s.plainList} style={{ listStyle: 'none', paddingLeft: 0 }} data-sale-scope aria-labelledby="sale-scope">{controlScope(now).map((one) => <li key={one.name} data-open={one.open}><span className={s.pill} data-tone={one.open ? 'ok' : 'warn'}>{one.says}</span> {one.name}</li>)}</ul>}
    <ControlsForm key={newest?.id ?? 0} now={now ?? allOpen} action={can?.save.bind(null, newest?.id ?? 0)} force={!now} />
    <ul className={s.meta}>
      <li>상품 하나만 멈추거나 끝내려면 아래 상품 페이지나 상품별 판매 링크에서 상태를 바꿉니다.</li>
      <li>점검처럼 모든 화면에 보일 안내는 <Link href={`${base}/texts`}>텍스트</Link>의 사이트 공지를 씁니다.</li>
      <li data-sale-limits>여기서 끈 것은 이 사이트의 버튼입니다. Gumroad의 판매는 계속되므로, 판매까지 멈추려면 Gumroad에서도 상품을 내려야 합니다. 이미 전달된 파일과 구매자가 다시 받을 권리, 이미 알려진 파일 주소는 그대로입니다.</li>
      <li>판매를 끝내거나 멈춘 상품은 여기서 다시 켜거나 예전 설정으로 되돌려도 판매 중이 되지 않습니다.</li>
      <li>이 설정으로는 자체 주문, 계좌이체, 카드 결제, 회원가입을 열 수 없습니다.</li>
    </ul>
    {rows && rows.length > 0 && <details className={s.notice} data-sale-history><summary>변경 기록 {rows.length}개{rows.length === 20 ? ' (최근 것만)' : ''}</summary>
      <ul className={s.plainList}>{rows.map((row, index) => { const data = saleControlsFrom(row.data), before = rows[index + 1] ? saleControlsFrom(rows[index + 1].data) : allOpen, changes = data && before && (index + 1 < rows.length || rows.length < 20) ? controlChanges(before, data) : [], back = data ? controlChanges(now ?? allOpen, data) : [];
        return <li key={row.id} data-sale-row={row.id}><strong><time dateTime={row.at} title={exactKst(row.at)}>{shortKst(row.at)}</time></strong>{index === 0 && ' · 지금 설정'}{row.restored_from !== null && ` · ${row.restored_from}번 설정으로 되돌림`}
          <br />{changes.length ? changes.join(', ') : '처음 상태와 같음'}{row.note && <span className={s.meta}> · {row.note}</span>}
          {index > 0 && data && now && !back.length && <span className={s.meta}> · 지금 설정과 같습니다</span>}
          {index > 0 && data && (back.length > 0 || !now) && <form action={can?.restore.bind(null, row.id, newest!.id)} className={s.inline}><span className={s.meta} data-sale-back>되돌리면 바뀌는 것: {back.join(', ') || '저장된 설정을 이때의 것으로 바꿉니다'}</span><label><input type="checkbox" name="confirmed" required disabled={!can} /> 이때의 설정을 다시 씁니다</label><PendingButton size="xs" variant="default" disabled={!can}>되돌리기</PendingButton></form>}</li>; })}</ul></details>}
  </section>;
}

function ControlsForm({ now, action, force }: { now: SaleControls; action?: (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; force: boolean }) {
  const [state, submit] = useActionState(action ?? (async (previous: OfferSaveState) => previous), { status: 'idle' } as OfferSaveState);
  const [next, setNext] = useState(now), changes = controlChanges(now, next), problem = state.status === 'invalid' ? state.errors.form : null;
  return <form action={submit} className={s.listingForm} data-sale-form>
    {problem && <p role="alert">{problem}</p>}
    <div role="group" aria-label="한 번에 멈추기" className={`${s.inline} ${s.saleStops}`} data-sale-stops>{(Object.keys(stops) as Stop[]).map((stop) => <Button key={stop} type="button" size="xs" variant="default" disabled={!action || isStopped(next, stop)} onClick={() => setNext((value) => stopped(value, stop))}>{stops[stop].label}</Button>)}<span className={s.meta}>누르면 아래 스위치만 바뀝니다. 바뀌는 내용을 확인하고 저장해야 적용됩니다.</span></div>
    <ul className={s.plainList} style={{ listStyle: 'none', paddingLeft: 0 }}>{controlNames.map((name) => <li key={name} data-sale-control={name}>
      <label><input type="checkbox" role="switch" name={name} checked={next[name]} disabled={!action} onChange={(event) => { const on = event.currentTarget.checked; setNext((value) => ({ ...value, [name]: on })); }} /> <strong>{controlLabels[name]}</strong></label>{' '}
      <span className={s.pill} data-tone={next[name] ? 'ok' : 'muted'}>{next[name] ? '켜짐' : '꺼짐'}</span>{hints[name] && <span className={s.meta}> {hints[name]}</span>}
      {['ko', 'en', 'ja'].includes(name) && next[name] && !next.all && <span className={s.meta}> 전체 판매가 꺼져 있어 지금은 보이지 않습니다.</span>}</li>)}</ul>
    <details><summary>판매를 멈춘 동안 보일 안내 문구</summary>
      <p className={s.meta}>비워 두면 기본 문구가 나옵니다. 200자까지 적을 수 있습니다.</p>
      {(['ko', 'en', 'ja'] as const).map((code) => <label key={code}>{languages[code]}<input className={s.input} name={noticeNames[code]} lang={code} maxLength={200} autoComplete="off" disabled={!action} placeholder={offerCopy(code).stoppedText} value={next[noticeNames[code]] ?? ''} onChange={(event) => { const text = event.currentTarget.value; setNext((value) => ({ ...value, [noticeNames[code]]: text || null })); }} /></label>)}</details>
    {(changes.length > 0 || force) && <div className={s.note} style={{ display: 'grid', gap: 12, justifyItems: 'start' }} data-sale-changes><p style={{ margin: 0 }}><strong>저장하면 바뀌는 것</strong></p><ul style={{ margin: 0 }}>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
      <label>메모 (선택) <input className={s.input} name="note" maxLength={200} autoComplete="off" /></label>
      <label><input type="checkbox" name="confirmed" required /> 바뀔 내용을 확인했습니다</label><PendingButton disabled={!action}>저장</PendingButton></div>}
  </form>;
}
