import Link from 'next/link';
import type { ReactNode } from 'react';
import { openCount, openKinds, type OpenKind, type OpenRow } from '@/lib/admin/open-status';
import { PendingButton } from '@/components/pending-button';
import { Stat, StatGroup } from '@/components/studio-views';
import { exactKst } from '@/lib/admin/list';
import { count } from '@/lib/admin/metrics';
import { readinessStates, settled, type FeatureRow, type ReadinessGroup, type ReadinessRow, type ReadinessState } from '@/lib/admin/readiness';
import { basisLabel, holidayKind, type Closures, type HolidayYear, type Retention } from '@/lib/admin/retention';
import s from '@/app/site.module.css';

// Studio → 설정 → 영업일, 개인정보·탈퇴, 판매 준비 (migrations 19–21). Renders what it is given and authorizes nothing: the
// actions run requireAdmin() and a studio_* function that checks again. Without actions (the review copy) all is disabled.

type Action = (form: FormData) => Promise<void>;
type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';
type Result<T> = { ok: true; data: T } | { ok: false; code: string };
const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={s.pill} data-tone={tone}>{children}</span>;
const Unavailable = ({ what, code }: { what: string; code: string }) => <p className={s.loadError} role="alert">{what}을 불러오지 못했습니다 (오류 코드 <code>{code}</code>). 데이터베이스 마이그레이션이 적용되었는지 확인해 주세요.</p>;
const Saved = ({ text }: { text?: string }) => (text ? <p className={s.note} role="status">{text}</p> : null);

const holidaySaved: Record<string, string> = { added: '공휴일을 추가했습니다. 처리 중인 환불의 기한에 바로 반영됩니다.', removed: '공휴일을 지웠습니다.', confirmed: '이 해의 공휴일을 확인 완료로 표시했습니다.' };
export function HolidaysView({ result, saved, actions }: { result: Result<HolidayYear[]>; saved?: string;
  actions?: { add: Action; remove: (day: string) => Action; confirm: (year: number) => Action } }) {
  if (!result.ok) return <div className={s.studioBody}><Unavailable what="공휴일" code={result.code} /></div>;
  const off = !actions;
  return <div className={s.studioBody} data-holidays>
    <Saved text={saved && holidaySaved[saved]} />
    <p className={s.meta}>환불은 요청한 다음 날부터 3영업일 안에 송금해야 합니다. 토요일, 일요일과 아래 공휴일은 영업일로 세지 않습니다. 확인하지 않은 해는 공휴일을 빼지 않고 계산하므로 기한이 실제보다 이를 수는 있어도 늦지는 않습니다.</p>
    <form action={actions?.add} className={`${s.card} ${s.refundFilters}`} aria-label="공휴일 추가">
      <label className={s.refundOps}><span>날짜</span><input type="date" name="day" required min="2026-01-01" /></label>
      <label className={s.refundOps}><span>이름</span><input name="name" required maxLength={60} autoComplete="off" /></label>
      <label className={s.refundOps}><span>종류</span><select name="kind" defaultValue="temporary">{Object.entries(holidayKind).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <PendingButton size="sm" disabled={off} pendingLabel="추가 중…">공휴일 추가</PendingButton>
    </form>
    {result.data.map((year) => <section key={year.year} className={s.studioSection} aria-labelledby={`year-${year.year}`} data-holiday-year={year.year}>
      <h2 id={`year-${year.year}`} className={s.sectionTitle}>{year.year}년 <Pill tone={year.status === 'official' ? 'ok' : 'warn'}>{year.status === 'official' ? '확인 완료' : '확인 필요'}</Pill></h2>
      <p className={s.meta}>{year.source} · {year.checked_on} 확인</p>
      <details open={year.status !== 'official'}><summary>공휴일 {year.days.length}일</summary><ul className={s.plainList}>{year.days.map((day) => <li key={day.day}><span className={s.num}>{day.day}</span> {day.name} <span className={s.meta}>{holidayKind[day.kind]}</span>
        {(day.kind === 'temporary' || year.status !== 'official') && <form action={actions?.remove(day.day)} style={{ display: 'inline' }}> <PendingButton size="compact-xs" variant="default" disabled={off} pendingLabel="지우는 중…">{`${day.name} 지우기`}</PendingButton></form>}</li>)}</ul></details>
      {year.status !== 'official' && <form action={actions?.confirm(year.year)} className={s.refundOpsForm}>
        <label className={s.refundOps}><span>확인한 자료 (예: {year.year}년 월력요항)</span><input name="source" required minLength={5} maxLength={200} autoComplete="off" /></label>
        <label className={s.agree}><input type="checkbox" name="checked" required disabled={off} /> 정부가 발표한 월력요항과 위 목록을 대조했습니다</label>
        <div><PendingButton size="sm" disabled={off} pendingLabel="저장 중…">{`${year.year}년 확인 완료`}</PendingButton></div></form>}
    </section>)}
    <p className={s.footnote}>해마다 6월쯤 다음 해 월력요항이 발표됩니다. 임시공휴일은 정해지는 대로 추가해 주세요.</p>
  </div>;
}

const privacySaved: Record<string, string> = { checked: '보존기간을 점검했습니다. 지운 자료는 없습니다.', held: '보존을 보류했습니다.', released: '보류를 해제했습니다.', finished: '로그인 정보를 지워 탈퇴 처리를 마쳤습니다.' };
export function PrivacyView({ retention, closures, saved, actions }: { retention: Result<Retention>; closures: Result<Closures>; saved?: string;
  actions?: { check: Action; hold: Action; release: (id: string) => Action; finish: (id: string) => Action } }) {
  const off = !actions;
  const r = retention.ok ? retention.data : null;
  const sum = (key: 'upcoming' | 'expired' | 'held') => (r?.policies ?? []).reduce((total, policy) => total + policy[key], 0);
  return <div className={s.studioBody} data-privacy>
    <Saved text={saved && privacySaved[saved]} />
    {!closures.ok ? <Unavailable what="탈퇴 기록" code={closures.code} /> : <section className={s.studioSection} aria-labelledby="closures">
      <h2 id="closures" className={s.sectionTitle}>회원 탈퇴 <Pill tone={closures.data.enabled ? 'ok' : 'muted'}>{closures.data.enabled ? '기능 켜짐' : '기능 꺼짐'}</Pill></h2>
      <p>{closures.data.total === 0 ? '탈퇴한 계정이 없습니다.' : `지금까지 ${count(closures.data.total)}, 마무리하지 못한 탈퇴 ${count(closures.data.unfinished)}입니다.`}</p>
      {closures.data.rows.length > 0 && <div className={s.scroll}><table className={s.table}>
        <thead><tr><th scope="col">탈퇴 시각</th><th scope="col">상태</th><th scope="col">남은 일</th><th scope="col">처리</th></tr></thead>
        <tbody>{closures.data.rows.map((row) => <tr key={row.id} data-closure={row.state}><td>{exactKst(row.requested_at)}</td>
          <td>{row.state === 'completed' ? <><Pill tone="ok">완료</Pill>{row.last_error === 'audit_log_kept' && <span className={s.meta}> 인증 서버 로그에 이메일이 남아 있을 수 있음</span>}</> : <><Pill tone="danger">로그인 정보 삭제 필요</Pill> <span className={s.meta}>시도 {row.attempts}회{row.last_error ? ` · ${row.last_error}` : ''}</span></>}</td>
          <td>{[row.awaiting ? `입금 확인 ${row.awaiting}건` : '', row.refunds ? `환불 ${row.refunds}건` : ''].filter(Boolean).join(' · ') || '없음'}</td>
          <td>{row.state === 'completed' ? '—' : <form action={actions?.finish(row.id)}><PendingButton size="compact-sm" disabled={off} pendingLabel="처리 중…">이어서 처리</PendingButton></form>}</td></tr>)}</tbody></table></div>}
      <p className={s.meta}>탈퇴하면 이용은 바로 끝나고, 이어서 로그인 정보를 지웁니다. 두 번째 단계가 실패하면 여기에서 이어서 처리할 수 있습니다.</p>
    </section>}
    {!r ? <Unavailable what="보존기간" code={retention.ok ? 'unknown' : retention.code} /> : <>
      <section className={s.studioSection} aria-labelledby="retention" data-retention={r.destruction_enabled ? 'on' : 'off'}>
        <h2 id="retention" className={s.sectionTitle}>보존기간 점검 <Pill tone={r.destruction_enabled ? 'danger' : 'muted'}>{r.destruction_enabled ? '파기 기능 켜짐' : '파기 기능 꺼짐'}</Pill></h2>
        <p>점검은 기한이 지난 자료를 세기만 합니다. 이 화면에는 자료를 지우는 기능이 없습니다.</p>
        <StatGroup label="보존기간 지표">{[
          <Stat key="expired" label="기한 지남" scope="현재" value={count(sum('expired'))} detail="파기 대상" />,
          <Stat key="upcoming" label="90일 안에 끝남" scope="현재" value={count(sum('upcoming'))} />,
          <Stat key="held" label="보존 보류" scope="현재" value={count(sum('held'))} detail="분쟁·법적 사유" />,
          <Stat key="separate" label="분리 보관" scope="현재" value={count(r.separate)} detail="탈퇴한 구매자 연락처" />,
        ]}</StatGroup>
        <p>{r.last ? `마지막 점검 ${exactKst(r.last.ran_at)} · 대상 ${count(r.last.due)} · 삭제 ${count(r.last.destroyed)} · 실패 ${count(r.last.failed)}` : '아직 점검하지 않았습니다.'}
          {r.next_check_at && ` · 다음 점검 권장 ${exactKst(r.next_check_at)}`} <span className={s.meta}>{r.scheduled ? '자동 점검 중' : '자동 점검은 등록하지 않았습니다'}</span></p>
        <form action={actions?.check}><PendingButton disabled={off} pendingLabel="점검 중…">지금 점검하기 (삭제 없음)</PendingButton></form>
      </section>
      <section className={s.studioSection} aria-labelledby="holds"><h2 id="holds" className={s.sectionTitle}>보존 보류</h2>
        <p className={s.meta}>분쟁이나 수사 요청이 있는 주문은 보류하면 기한이 지나도 파기 대상에서 빠집니다.</p>
        {r.holds.length > 0 && <ul className={s.plainList}>{r.holds.map((hold) => <li key={hold.id}><span className={s.mono}>{hold.order_number}</span> {hold.reason} <span className={s.meta}>{exactKst(hold.created_at)}</span>
          <form action={actions?.release(hold.id)} style={{ display: 'inline' }}> <PendingButton size="compact-xs" variant="default" disabled={off} pendingLabel="해제 중…">보류 해제</PendingButton></form></li>)}</ul>}
        <form action={actions?.hold} className={s.holdForm} aria-label="보존 보류 추가">
          <label className={s.refundOps}><span>주문번호</span><input name="order" required maxLength={40} autoComplete="off" /></label>
          <label className={s.refundOps}><span>사유 (이름·연락처는 적지 마세요)</span><input name="reason" required maxLength={300} autoComplete="off" /></label>
          <PendingButton size="sm" variant="default" disabled={off} pendingLabel="저장 중…">보류하기</PendingButton></form></section>
      <section className={s.studioSection} aria-labelledby="policies"><h2 id="policies" className={s.sectionTitle}>항목별 보존기간</h2>
        <div className={s.stack}>{r.policies.map((policy) => <details key={policy.code} className={s.card} data-retention-policy={policy.code}>
          <summary><strong>{policy.title}</strong> · {policy.period} <Pill tone={policy.basis_kind === 'statutory' ? 'ok' : 'warn'}>{basisLabel[policy.basis_kind]}</Pill>
            {policy.automatic && <span className={s.meta}> 기한 지남 {policy.expired} · 90일 안 {policy.upcoming} · 보류 {policy.held}</span>}</summary>
          <dl className={s.orderFacts}>{([['보관 항목', policy.items], ['목적', policy.purpose], ['근거', policy.basis], ['저장 위치', policy.location], ['시작', policy.starts], ['파기 조건', policy.destroy_when],
            ['분리 보관', policy.separate], ['처리업체', policy.processor], ['볼 수 있는 사람', policy.access], ['점검 방법', policy.automatic ? '이 화면에서 점검' : '직접 확인']] as const).map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>)}</div></section></>}
  </div>;
}

const tone: Record<ReadinessState, Tone> = { done: 'ok', todo: 'danger', check: 'warn', review: 'info', preparing: 'info', setup: 'danger', off: 'muted', running: 'ok' };
const openTones: Record<OpenKind, Tone> = { block: 'danger', before: 'warn', later: 'info', done: 'ok', none: 'muted', unknown: 'warn' };
function OpenSummary({ rows }: { rows: readonly OpenRow[] }) {
  const count = openCount(rows);
  return <section className={s.studioSection} aria-labelledby="open-title" data-open-summary><h2 id="open-title" className={s.sectionTitle}>지금 판매 상태</h2>
    <p data-open-count><strong>{count.block ? `지금 판매를 막고 있는 항목이 ${count.block}개 있습니다.` : count.unknown > (rows[0]?.kind === 'unknown' ? 1 : 0) ? '확인된 항목 가운데 판매를 막고 있는 것은 없습니다. 읽지 못한 항목이 있습니다.' : '판매를 막고 있는 항목은 없습니다.'}</strong>{` 오픈 전 확인 ${count.before}개 · 오픈 뒤 개선 ${count.later}개 · 확인 불가 ${count.unknown}개`}</p>
    <ul className={`${s.plainList} ${s.readinessList}`}>{rows.map((row) => <li key={row.key} data-open-row={row.key} data-kind={row.kind}><div className={s.readinessHead}><Pill tone={openTones[row.kind]}>{openKinds[row.kind]}</Pill> <strong>{row.label}</strong>{row.href && <Link href={row.href} aria-label={`${row.label} 화면 열기`}>열기</Link>}</div><p className={s.meta}>{row.detail}</p></li>)}</ul></section>;
}
export function ReadinessView({ result, saved, action, features = [], open = [] }: { /** What is on sale now; empty while the site sells through its own shop. */ open?: readonly OpenRow[]; features?: FeatureRow[]; result: Result<ReadinessGroup[]>; saved?: string; action?: (key: string) => Action }) {
  if (!result.ok) return <div className={s.studioBody}><Unavailable what="판매 준비 상태" code={result.code} /></div>;
  const rows = result.data.flatMap((group) => group.rows);
  const left = rows.filter((row) => !settled(row.state)).length;
  return <div className={s.studioBody} data-readiness={left === 0 ? 'done' : 'open'}>
    <Saved text={saved === 'updated' ? '상태를 저장했습니다.' : undefined} />
    {open.length > 0 && <OpenSummary rows={open} />}
    <p><strong>{left === 0 ? '모든 항목이 완료되었습니다.' : `준비 항목 ${rows.length}개 가운데 ${left}개가 남았습니다.`}</strong>{open.length > 0 && left > 0 && ' 남은 항목이 있다고 판매가 멈추는 것은 아닙니다. 판매를 막는 것은 위에 ‘판매 차단’으로 표시합니다.'}</p>
    <p className={s.meta}>‘자동 확인’은 이 사이트가 직접 확인한 상태이고, ‘직접 기록’은 운영자가 적어 둔 상태입니다. 모두 완료여도 법적 요건을 충족했다는 보증은 아닙니다.</p>
    {features.length > 0 && <section className={s.studioSection} aria-labelledby="features-title" data-features><h2 id="features-title" className={s.sectionTitle}>기능별 상태</h2>
      <p className={s.meta}>한 기능에 빠진 항목이 있어도 다른 기능은 그대로 쓸 수 있습니다.</p>
      <div className={s.scroll}><table className={s.table}><thead><tr><th scope="col">기능</th><th scope="col">상태</th><th scope="col">남은 것</th></tr></thead><tbody>{features.map((row) => <tr key={row.name} data-feature={row.name} data-state={row.state}>
        <th scope="row">{row.name}</th><td><Pill tone={row.state === 'unknown' ? 'warn' : tone[row.state]}>{row.label ?? (row.state === 'unknown' ? '확인 불가' : readinessStates[row.state])}</Pill></td><td>{row.blockers.join(', ') || '없음'}</td></tr>)}</tbody></table></div></section>}
    {result.data.map((group) => <section key={group.title} className={s.studioSection} aria-label={group.title}><h2 className={s.sectionTitle}>{group.title}</h2>
      <ul className={`${s.plainList} ${s.readinessList}`}>{group.rows.map((row) => <Row key={row.key ?? row.label} row={row} action={action} />)}</ul></section>)}
  </div>;
}
function Row({ row, action }: { row: ReadinessRow; action?: (key: string) => Action }) {
  return <li data-readiness-row={row.key ?? row.label} data-state={row.state}>
    <div className={s.readinessHead}><Pill tone={tone[row.state]}>{readinessStates[row.state]}</Pill> <strong>{row.label}</strong>
      <span className={s.meta}>{row.source === 'checked' ? '자동 확인' : row.updated_at ? `직접 기록 · ${exactKst(row.updated_at)}` : '직접 기록 · 아직 없음'}</span>
      {row.href && !settled(row.state) && <Link href={row.href}>{`${row.label} 확인`}</Link>}</div>
    {(row.detail || row.note) && <p className={s.meta}>{row.detail ?? row.note}</p>}
    {row.source === 'recorded' && row.key && <details><summary>상태 바꾸기</summary><form action={action?.(row.key)} className={s.refundFilters} aria-label={`${row.label} 상태`}>
      <label className={s.refundOps}><span>상태</span><select name="state" defaultValue={row.state}>{Object.entries(readinessStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className={s.refundOps}><span>메모 (300자 이내)</span><input name="note" maxLength={300} defaultValue={row.note ?? ''} autoComplete="off" /></label>
      <PendingButton size="sm" variant="default" disabled={!action} pendingLabel="저장 중…">저장</PendingButton></form></details>}
  </li>;
}
