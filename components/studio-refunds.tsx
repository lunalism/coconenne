import Form from 'next/form';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { KeepColours } from '@/components/ko-text';
import { Stat, StatGroup } from '@/components/studio-views';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import { count, since, times, type RefundMetrics } from '@/lib/admin/metrics';
import { studioOrderPath } from '@/lib/admin/paths';
import { deadlineBasisLabel, deadlineText, deadlineTone, mustRefund, type RefundDates, type RefundDeadline, type RefundDetail, type RefundDetailRequest, type RefundList } from '@/lib/admin/refunds';
import { won } from '@/lib/catalog';
import { colourLabel } from '@/lib/commerce/diary';
import {
  kstLocalNow, OPERATOR_NOTE_MAX, refundDueStates, refundListLabel, refundReasonLabel, refundStateLabel, refundStateTone,
  REJECTION_REASON_MAX, type RefundListState,
} from '@/lib/commerce/refunds';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

// Studio → 환불 (migration 16, DEC-097). Renders data it is given and authorizes nothing: every action is a server
// action that runs requireAdmin() and a studio_refund_* function, which re-checks the grant and aal2 in SQL.
// Approval and the bank transfer are separate records: an approved refund is never shown as money sent.

type Action = (form: FormData) => Promise<void>;
type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';
const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={s.pill} data-tone={tone}>{children}</span>;
const kst = (at: string | null | undefined) => (at ? exactKst(at) : '—');
const listStates: RefundListState[] = ['open', 'requested', 'reviewing', 'approved', 'completed', 'rejected', 'all'];
const listHref = (base: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])).toString();
  return query ? `${base}?${query}` : base;
};
const titleWithColour = (title: string, colour: string | null) => <><KeepColours text={title} />
  {colour && !title.includes(colourLabel(colour)) && <> · <span className={s.keep}>{colourLabel(colour)}</span></>}</>;

const dayKo = (day: string) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
/** The legal deadline of one request: the date, what it counts from, and what is still uncertain. */
const Deadline = ({ deadline: d }: { deadline: RefundDeadline }) => <span data-deadline={d.status}>
  <Pill tone={deadlineTone(d)}>{deadlineText(d)}</Pill> <strong>{dayKo(d.due_on)}까지</strong>
  <span className={s.meta}> · {dayKo(d.starts_on)}부터 3영업일 ({deadlineBasisLabel[d.basis]})</span>
  {!d.certain && <span className={s.meta}> · 공휴일 확인 전이라 실제보다 이를 수 있습니다</span>}</span>;

/** Summary cards: what waits now (independent of the period), and refunds completed in the period. */
export function RefundStats({ base, result, now }: { base: string; result: { ok: true; metrics: RefundMetrics } | { ok: false; code: string }; now: Date }) {
  if (!result.ok) return <p className={s.meta} data-refund-metrics="unavailable">환불 집계를 불러오지 못했습니다 (오류 코드 <code>{result.code}</code>). 데이터베이스에 환불 관리(마이그레이션 16)가 적용되었는지 확인하세요.</p>;
  const m = result.metrics;
  return <section aria-labelledby="refund-stats-title" className={s.studioSection} data-refund-metrics>
    <h2 id="refund-stats-title" className={s.sectionTitle}>환불</h2>
    <StatGroup label="환불 지표">{[
      <Stat key="review" label="검토 대기" scope="현재" value={count(m.awaiting_review)}
        detail={m.awaiting_review ? <Link href={listHref(`${base}/refunds`, {})}>가장 오래된 요청 {since(m.awaiting_review_oldest, now)} 대기 →</Link> : '없음'} />,
      <Stat key="approved" label="승인 · 송금 대기" scope="현재" value={count(m.approved_waiting)}
        detail={m.approved_waiting ? <Link href={listHref(`${base}/refunds`, { state: 'approved' })}>송금 기록하기 →</Link> : '송금 전 승인 없음'} />,
      <Stat key="done" label="환불 완료" scope="선택 기간" value={count(m.completed_count)} detail="송금 시각 기준" />,
      <Stat key="amount" label="환불 완료액" scope="선택 기간" value={won(m.completed_amount_krw)} detail="입금 확인액에서 빼지 않은 별도 합계" />,
    ]}</StatGroup>
    {m.overdue !== undefined && <>
      {(m.overdue > 0 || !!m.due_today) && <p className={s.note} role="status" data-refund-urgent>{m.overdue > 0 && <><strong>송금 기한이 지난 환불 {count(m.overdue)}</strong> <Link href={listHref(`${base}/refunds`, { state: 'overdue' })}>지금 처리하기</Link> </>}
        {!!m.due_today && <><strong>오늘까지 송금할 환불 {count(m.due_today)}</strong> <Link href={listHref(`${base}/refunds`, { state: 'due_today' })}>목록 보기</Link></>}</p>}
      <StatGroup label="환불 기한">{[
        <Stat key="overdue" label="기한 초과" scope="현재" value={count(m.overdue)} detail="법정 기한 3영업일" />,
        <Stat key="today" label="오늘 마감" scope="현재" value={count(m.due_today ?? 0)} />,
        <Stat key="next" label="1영업일 남음" scope="현재" value={count(m.due_next ?? 0)} />,
        <Stat key="check" label="추가 확인 필요" scope="현재" value={count(m.needs_check ?? 0)} detail={m.needs_check ? <Link href={listHref(`${base}/refunds`, { state: 'needs_check' })}>확인할 요청 보기 →</Link> : '없음'} />,
      ]}</StatGroup>
      {m.calendar_ready === false && <p className={s.meta} role="status">다음 해 공휴일을 아직 확인하지 않았습니다. <Link href={`${base}/settings/holidays`}>영업일 설정</Link>에서 확인해 주세요. 그전까지 기한은 실제보다 이르게 계산됩니다.</p>}</>}
  </section>;
}

/** The refund request list with state tabs, request-date range and search. */
export function RefundsView({ base, result, state, search, dates, datesInvalid, page, pageSize }: {
  base: string; result: RefundList; state: RefundListState; search: string; dates: RefundDates; datesInvalid: boolean; page: number; pageSize: number;
}) {
  const path = `${base}/refunds`;
  const keep = { q: search || undefined, from: dates?.from, to: dates?.to };
  const counts = result.ok ? result.counts : null;
  const tabCount = (key: RefundListState) => !counts ? null : key === 'open' ? counts.requested + counts.reviewing + counts.approved : counts[key] ?? 0;
  const last = result.ok ? Math.max(1, Math.ceil(result.total / pageSize)) : 1;
  return <div className={s.studioBody}>
    <nav className={s.refundTabs} aria-label="환불 상태">
      {listStates.map((key) => <Link key={key} href={listHref(path, { ...keep, state: key === 'open' ? undefined : key })} aria-current={state === key ? 'true' : undefined}>
        {refundListLabel[key]}{tabCount(key) !== null && <> <span className={s.num}>{count(tabCount(key)!)}</span></>}</Link>)}
    </nav>
    {counts?.overdue !== undefined && <nav className={s.refundTabs} aria-label="환불 기한">
      {refundDueStates.map((key) => <Link key={key} href={listHref(path, { ...keep, state: key })} aria-current={state === key ? 'true' : undefined}>
        {refundListLabel[key]} <span className={s.num}>{count(counts[key] ?? 0)}</span></Link>)}</nav>}
    <Form action={path} className={s.refundFilters} role="search" aria-label="환불 요청 검색">
      {state !== 'open' && <input type="hidden" name="state" value={state} />}
      <label className={s.refundOps}><span>검색</span>
        <input type="search" name="q" defaultValue={search} maxLength={100} placeholder="주문번호, 이름, 이메일" autoComplete="off" /></label>
      <label className={s.refundOps}><span>요청일 시작</span><input type="date" name="from" defaultValue={dates?.from} /></label>
      <label className={s.refundOps}><span>요청일 끝</span><input type="date" name="to" defaultValue={dates?.to} /></label>
      <PendingButton size="sm" variant="default" pendingLabel="찾는 중…">적용</PendingButton>
      {(search || dates) && <Link href={listHref(path, { state: state === 'open' ? undefined : state })}>조건 지우기</Link>}
    </Form>
    {datesInvalid && <p className={s.meta} role="status">요청일은 시작일과 끝을 함께, 366일 이내로 입력해 주세요. 날짜 조건 없이 표시합니다.</p>}
    {!result.ok ? <p className={s.loadError} role="alert">환불 요청을 불러오지 못했습니다. 오류 코드: <code>{result.code}</code></p>
      : result.rows.length === 0 ? <p className={s.empty}>{state === 'open' && !search && !dates ? '처리할 환불 요청이 없습니다.' : '조건에 맞는 환불 요청이 없습니다.'}</p>
      : <ul className={s.refundList} data-refund-list>{result.rows.map((row) => <li key={row.id} className={s.refundRow} data-refund-row={row.state}>
        <div className={s.refundRowHead}>
          <Link href={`${studioOrderPath(row.order_id)}#refund`} className={s.mono}>{row.order_number}</Link>
          <Pill tone={refundStateTone[row.state]}>{refundStateLabel[row.state]}</Pill>
          {row.migrated && <Pill tone="muted">이전 요청</Pill>}
          {row.customer.closed && <Pill tone="muted">탈퇴한 회원</Pill>}
          {row.origin === 'closure' && <Pill tone="info">탈퇴 후 입금 확인</Pill>}
          {row.earlier_requests > 0 && <span className={s.meta}>이전 요청 {row.earlier_requests}건</span>}
        </div>
        <p className={s.refundRowTitle}>{titleWithColour(row.title, row.colour)}</p>
        <dl className={s.refundRowFacts}>
          {row.deadline && row.deadline.status !== 'none' && <div><dt>송금 기한</dt><dd><Deadline deadline={row.deadline} /></dd></div>}
          {row.hold_reason && <div><dt>지연 사유</dt><dd className={s.refundText}>{row.hold_reason}</dd></div>}
          <div><dt>고객</dt><dd>{row.customer.name ?? '이름 없음'} · <span className={s.refundEmail}>{row.customer.email ?? '이메일 없음'}</span></dd></div>
          <div><dt>금액</dt><dd>{won(row.amount_krw)}{row.paid_amount_krw !== null && row.paid_amount_krw !== row.amount_krw ? ` (확인 금액 ${won(row.paid_amount_krw)})` : ' · 결제 확인 금액'}</dd></div>
          <div><dt>사유</dt><dd>{refundReasonLabel[row.reason]}</dd></div>
          <div><dt>요청</dt><dd>{kst(row.requested_at)}</dd></div>
          <div><dt>수신 확인</dt><dd>{times(row.receipts)}{row.first_receipt_at ? ` · 첫 수신 ${kst(row.first_receipt_at)}` : ''}
            <span className={s.meta}> · 시도 {times(row.attempts)} (시도 ≠ 수신)</span></dd></div>
          {row.customer_note && <div><dt>고객 설명</dt><dd className={s.refundText}>{row.customer_note}</dd></div>}
          {row.state === 'rejected' && <div><dt>거절 사유</dt><dd className={s.refundText}>{row.rejection_reason}</dd></div>}
          {row.state === 'completed' && <div><dt>송금</dt><dd>{kst(row.completed_at)}</dd></div>}
        </dl>
      </li>)}</ul>}
    {result.ok && result.total > pageSize && <nav className={s.pager} aria-label="환불 목록 페이지">
      <span className={s.meta}>총 <span className={s.num}>{count(result.total)}</span> · {page}/{last}쪽</span>
      <span className={s.pagerLinks}>
        {page > 1 ? <Link href={listHref(path, { ...keep, state: state === 'open' ? undefined : state, page: page > 2 ? String(page - 1) : undefined })} rel="prev">이전</Link> : <span aria-disabled="true">이전</span>}
        {page < last ? <Link href={listHref(path, { ...keep, state: state === 'open' ? undefined : state, page: String(page + 1) })} rel="next">다음</Link> : <span aria-disabled="true">다음</span>}
      </span></nav>}
    <p className={s.footnote}>‘처리 중’은 접수·검토 중·승인(송금 대기) 요청을 송금 기한이 이른 순으로 보여 줍니다. 기한은 요청한 다음 날부터 3영업일이며 주말과 공휴일은 세지 않습니다. 수신 확인은 파일 크기와 SHA-256이 원본과 일치한 다운로드만 셉니다. PDF 저장 클릭이나 다운로드 시도는 수신이 아닙니다. 요청일은 한국 시간 기준입니다.</p>
  </div>;
}

export type RefundActions = {
  review?: (refund: string) => Action; approve?: (refund: string) => Action; reject?: (refund: string) => Action;
  complete?: (refund: string) => Action; card?: (refund: string) => Action; note?: (refund: string) => Action; hold?: (refund: string) => Action; open?: Action;
};
const refundSaved: Record<string, string> = {
  paid_refund_reviewing: '검토를 시작했습니다. 고객 화면에는 ‘환불 검토 중’으로 표시됩니다.',
  paid_refund_approved: '환불을 승인했습니다. 아직 송금 완료가 아닙니다. 실제로 송금한 뒤 송금 완료를 기록하세요.',
  paid_refund_rejected: '요청을 거절했습니다. 고객에게 거절 사유가 표시되고, 이 주문의 파일을 다시 받을 수 있습니다.',
  paid_refund_completed: '송금 완료를 기록했습니다. 주문은 환불 완료이며 이 주문의 파일은 더 이상 받을 수 없습니다.',
  paid_refund_already_completed: '이미 송금 완료로 기록된 환불입니다. 다시 기록하지 않았습니다.',
  paid_refund_hold: '지연 사유를 저장했습니다. 고객에게는 보이지 않으며 기한은 바뀌지 않습니다.',
  paid_refund_opened: '탈퇴한 회원의 환불 요청을 등록했습니다.',
  card_refund_sent: '환불을 결제사에 요청했습니다. 결제사가 처리하면 ‘환불 완료’로 바뀝니다. 다시 보내지 마세요.',
  paid_refund_note: '내부 메모를 남겼습니다. 고객에게는 보이지 않습니다.',
};

/** The order's refund section in Studio → 주문 상세: facts, history, consent records and the next allowed action. */
export function RefundPanel({ detail, actions, saved, card, now = new Date() }: { detail: RefundDetail | { error: string } | null; actions: RefundActions; saved?: string; now?: Date;
  /** A card order: the money goes back through the provider. `pending`: already sent and not decided yet. */
  card?: { pending: boolean } }) {
  if (!detail) return null;
  if ('error' in detail) return <section id="refund" aria-labelledby="refund-title" className={s.studioSection}>
    <h2 id="refund-title" className={s.sectionTitle}>환불</h2>
    <p className={s.meta} role="alert">환불 정보를 불러오지 못했습니다 (오류 코드 <code>{detail.error}</code>).</p></section>;
  const requests = [...detail.requests].sort((a, b) => b.requested_at.localeCompare(a.requested_at));
  const closed = detail.customer.closed && detail.order.status === 'paid' ? <ClosedRefundForm action={actions.open} received={detail.downloads.receipts > 0} /> : null;
  if (!requests.length) return closed && <section id="refund" aria-labelledby="refund-title" className={s.studioSection} data-refund-panel="closed">
    <h2 id="refund-title" className={s.sectionTitle}>환불</h2>
    <p>탈퇴한 회원의 주문입니다. {detail.customer.name ?? '이름 없음'} · <span className={s.refundEmail}>{detail.customer.email ?? '이메일 없음'}</span></p>{closed}</section>;
  const [latest, ...earlier] = requests;
  const d = detail.downloads;
  const transferOpen = !!d.active_until && Date.parse(d.active_until) > now.getTime();
  return <section id="refund" aria-labelledby="refund-title" className={s.studioSection} data-refund-panel={latest.state}>
    <h2 id="refund-title" className={s.sectionTitle}>환불</h2>
    {saved && refundSaved[saved] && <p className={s.note} role="status">{card && saved === 'paid_refund_approved' ? '환불을 승인했습니다. 아직 돈이 나가지 않았습니다. 아래에서 결제사로 환불을 보내세요.' : refundSaved[saved]}</p>}
    <dl className={s.orderFacts}>
      <div><dt>상태</dt><dd><Pill tone={refundStateTone[latest.state]}>{refundStateLabel[latest.state]}</Pill>
        <span className={s.meta}> · 주문 상태 {orderStatus[detail.order.status as keyof typeof orderStatus] ?? detail.order.status}</span></dd></div>
      <div><dt>고객</dt><dd>{detail.customer.name ?? '이름 없음'} · <span className={s.refundEmail}>{detail.customer.email ?? '이메일 없음'}</span>{detail.customer.closed && <> <Pill tone="muted">탈퇴한 회원</Pill></>}</dd></div>
      <div><dt>상품</dt><dd>{titleWithColour(detail.order.title, detail.order.colour)}</dd></div>
      {card ? null : <div><dt>결제 확인</dt><dd>{detail.payment ? `${won(detail.payment.amount_krw)} · ${kst(detail.payment.confirmed_at)}` : `기록 없음 (주문 금액 ${won(detail.order.price_krw)})`}</dd></div>}
      <div><dt>파일 수신 확인</dt><dd>{times(d.receipts)}{d.first_receipt_at ? ` · 첫 수신 ${kst(d.first_receipt_at)}` : ' · 수신 확인 없음'}{d.last_receipt_at && d.receipts > 1 ? ` · 최근 ${kst(d.last_receipt_at)}` : ''}</dd></div>
      <div><dt>다운로드 시도</dt><dd>{times(d.attempts)} <span className={s.meta}>(실패 {times(d.failed)} · 확인 불가 {times(d.ambiguous)} · 기한 만료 {times(d.expired)}) — 시도는 수신 확인이 아닙니다</span>
        {transferOpen && <><br /><strong>진행 중인 전송이 있습니다</strong> (기한 {kst(d.active_until)}). 끝나기 전에는 송금 완료를 기록할 수 없습니다.</>}</dd></div>
      <div><dt>동의 기록</dt><dd>{detail.consents.length ? <ul className={s.plainList}>{detail.consents.map((c) => <li key={`${c.kind}-${c.recorded_at}`}>
        {c.kind === 'purchase' ? '구매 안내' : '다운로드 안내'} · {c.title ?? c.document_id} · {kst(c.recorded_at)} <span className={s.meta}>({c.document_id})</span></li>)}</ul> : '없음'}</dd></div>
    </dl>
    <RefundRequestCard request={latest} actions={actions} current transferOpen={transferOpen} card={card} />
    {closed}
    {earlier.length > 0 && <details className={s.refundEarlier}><summary>이전 요청 {earlier.length}건</summary>
      {earlier.map((request) => <RefundRequestCard key={request.id} request={request} actions={actions} />)}</details>}
  </section>;
}

function RefundRequestCard({ request: r, actions, current, transferOpen, card }: { request: RefundDetailRequest; actions: RefundActions; current?: boolean; transferOpen?: boolean; card?: { pending: boolean } }) {
  const active = r.state === 'requested' || r.state === 'reviewing';
  const disabled = (action?: unknown) => !action;
  return <div className={`${s.card} ${s.refundCard}`} data-refund-request={r.state}>
    <p className={s.refundCardHead}><Pill tone={refundStateTone[r.state]}>{refundStateLabel[r.state]}</Pill>
      <span>{won(r.amount_krw)} 전액</span>{r.migrated && <span className={s.meta}>마이그레이션 이전 요청 (설명 없음)</span>}</p>
    <dl className={s.refundRowFacts}>
      {r.deadline && r.deadline.status !== 'none' && <div><dt>송금 기한</dt><dd><Deadline deadline={r.deadline} /></dd></div>}
      {r.hold_reason && <div><dt>지연 사유</dt><dd className={s.refundText}>{r.hold_reason}</dd></div>}
      <div><dt>사유</dt><dd>{refundReasonLabel[r.reason]}</dd></div>
      <div><dt>요청</dt><dd>{kst(r.requested_at)} · 요청 당시 수신 확인 {r.receipts_at_request}회</dd></div>
      <div><dt>고객 설명</dt><dd className={s.refundText}>{r.customer_note ?? '없음'}</dd></div>
      {r.review_started_at && <div><dt>검토 시작</dt><dd>{kst(r.review_started_at)}</dd></div>}
      {r.approved_at && <div><dt>승인</dt><dd>{kst(r.approved_at)} (송금과 별개)</dd></div>}
      {r.rejected_at && <div><dt>거절</dt><dd>{kst(r.rejected_at)} · <span className={s.refundText}>고객에게 보인 사유: {r.rejection_reason}</span></dd></div>}
      {r.settlement && <div><dt>송금 기록</dt><dd>{won(r.settlement.amount_krw)} · 송금 {kst(r.settlement.transferred_at)} · 참조 {r.settlement.evidence_ref}
        <span className={s.meta}> · 기록 {kst(r.settlement.recorded_at)}</span></dd></div>}
    </dl>
    {r.notes.length > 0 && <div><p className={s.meta}>내부 메모 (고객에게 보이지 않음)</p>
      <ul className={s.plainList}>{r.notes.map((n, i) => <li key={i}><span className={s.meta}>{kst(n.written_at)}</span> <span className={s.refundText}>{n.body}</span></li>)}</ul></div>}
    {current && <div className={s.refundOpsGroup}>
      {r.state === 'requested' && <form action={actions.review?.(r.id)} className={s.refundOpsForm} data-refund-op="review">
        <p className={s.meta}>검토를 시작하면 고객 화면에 ‘환불 검토 중’으로 표시됩니다 (선택 단계).</p>
        <div><PendingButton size="sm" variant="default" disabled={disabled(actions.review)} pendingLabel="바꾸는 중…">검토 시작</PendingButton></div>
      </form>}
      {active && <form action={actions.approve?.(r.id)} className={s.refundOpsForm} data-refund-op="approve">
        <h3>승인</h3>
        <p className={s.meta}>승인은 송금이 아닙니다. 고객 화면에는 ‘환불 승인 · 송금 대기’로 표시되고, 다운로드는 계속 중지됩니다. 승인한 요청은 거절할 수 없습니다.</p>
        <label className={s.refundOps}><span>내부 메모 (선택, 고객에게 보이지 않음)</span>
          <textarea name="note" rows={2} maxLength={OPERATOR_NOTE_MAX} /></label>
        <label className={s.agree}><input type="checkbox" name="checked" required disabled={disabled(actions.approve)} /> 주문·수신 기록과 사유를 확인했고 {won(r.amount_krw)} 전액 환불을 승인합니다</label>
        <div><PendingButton size="sm" disabled={disabled(actions.approve)} pendingLabel="승인하는 중…">환불 승인</PendingButton></div>
      </form>}
      {active && mustRefund(r) && <p className={s.note} data-refund-must>파일 수신이 확인되기 전에 접수한 단순 변심 환불입니다. 법에 따라 환불해야 하므로 거절할 수 없습니다.</p>}
      {active && !mustRefund(r) && <form action={actions.reject?.(r.id)} className={s.refundOpsForm} data-refund-op="reject">
        <h3>거절</h3>
        <label className={s.refundOps}><span>고객에게 보여 줄 거절 사유 (필수, {REJECTION_REASON_MAX}자 이내)</span>
          <textarea name="reason" rows={3} required maxLength={REJECTION_REASON_MAX} placeholder="예: 전체 파일 수신이 확인되었고 파일에서 문제를 찾지 못했습니다. 다른 문제가 있다면 다시 요청해 주세요." /></label>
        <label className={s.refundOps}><span>내부 메모 (선택, 고객에게 보이지 않음)</span>
          <textarea name="note" rows={2} maxLength={OPERATOR_NOTE_MAX} /></label>
        <label className={s.agree}><input type="checkbox" name="checked" required disabled={disabled(actions.reject)} /> 거절하면 고객이 이 주문의 파일을 다시 받을 수 있음을 확인했습니다</label>
        <div><PendingButton size="sm" variant="default" color="red" disabled={disabled(actions.reject)} pendingLabel="거절하는 중…">요청 거절</PendingButton></div>
      </form>}
      {r.state === 'approved' && card && (card.pending ? <p className={s.note} role="status" data-refund-op="card-pending">결제사에서 환불을 처리하고 있습니다. 끝나면 저절로 ‘환불 완료’로 바뀝니다.</p>
        : <form action={actions.card?.(r.id)} className={s.refundOpsForm} data-refund-op="card">
          <h3>결제사로 환불 보내기</h3>
          <p className={s.meta}>고객이 결제한 수단으로 전액을 돌려보냅니다. 은행에서 따로 송금하지 마세요. 결제사가 처리를 마치면 저절로 ‘환불 완료’가 되고, 파일을 더 받을 수 없습니다.</p>
          <label className={s.agree}><input type="checkbox" name="confirmed" required disabled={disabled(actions.card)} /> {won(r.amount_krw)} 전액을 결제 수단으로 돌려보냅니다. 보낸 뒤에는 취소할 수 없습니다</label>
          <div><PendingButton size="sm" disabled={disabled(actions.card) || transferOpen} pendingLabel="보내는 중…">환불 보내기</PendingButton></div></form>)}
      {r.state === 'approved' && !card && <form action={actions.complete?.(r.id)} className={s.refundOpsForm} data-refund-op="complete">
        <h3>송금 완료 기록</h3>
        <p className={s.meta}>환불 계좌는 주문한 이메일로 직접 확인하고, 이 화면이나 메모에 계좌번호를 적지 마세요. 은행 앱에서 실제로 송금한 뒤에만 기록하세요. 이 화면은 돈을 보내지 않습니다. 기록하면 주문이 환불 완료가 되고 되돌릴 수 없습니다.</p>
        {transferOpen && <p className={s.note} role="status">요청 전에 시작된 전송이 아직 진행 중이라 지금은 기록할 수 없습니다.</p>}
        <label className={s.refundOps}><span>송금액 (원) — 정확히 {won(r.amount_krw)}</span>
          <input name="amount" required inputMode="numeric" autoComplete="off" placeholder={String(r.amount_krw)} /></label>
        <label className={s.refundOps}><span>송금 시각 (한국 시간)</span>
          <input type="datetime-local" name="transferred_at" required max={kstLocalNow()} /></label>
        <label className={s.refundOps}><span>송금 참조 (은행 거래 번호 등, 200자 이내 — 계좌번호·실명은 적지 마세요)</span>
          <input name="evidence" required maxLength={200} autoComplete="off" /></label>
        <label className={s.refundOps}><span>내부 메모 (선택)</span>
          <textarea name="note" rows={2} maxLength={OPERATOR_NOTE_MAX} /></label>
        <label className={s.agree}><input type="checkbox" name="confirmed" required disabled={disabled(actions.complete)} /> {won(r.amount_krw)}을 고객에게 실제로 송금했습니다</label>
        <div><PendingButton size="sm" disabled={disabled(actions.complete) || transferOpen} pendingLabel="기록하는 중…">송금 완료 기록</PendingButton></div>
      </form>}
      {(active || r.state === 'approved') && r.deadline && <form action={actions.hold?.(r.id)} className={s.refundOpsForm} data-refund-op="hold">
        <label className={s.refundOps}><span>아직 처리하지 못한 사유 (고객에게 보이지 않음, 비우면 지움)</span>
          <textarea name="hold" rows={2} maxLength={500} defaultValue={r.hold_reason ?? ''} /></label>
        <div><PendingButton size="sm" variant="default" disabled={disabled(actions.hold)} pendingLabel="저장 중…">사유 저장</PendingButton></div>
      </form>}
      {<form action={actions.note?.(r.id)} className={s.refundOpsForm} data-refund-op="note">
        <label className={s.refundOps}><span>내부 메모 추가 (고객에게 보이지 않음, {OPERATOR_NOTE_MAX}자 이내)</span>
          <textarea name="note" rows={2} required maxLength={OPERATOR_NOTE_MAX} /></label>
        <div><PendingButton size="sm" variant="default" disabled={disabled(actions.note)} pendingLabel="남기는 중…">메모 남기기</PendingButton></div>
      </form>}
      {!actions.approve && <p className={s.meta}>검토용 합성 화면에서는 실행되지 않습니다.</p>}
    </div>}
  </div>;
}

/** A former customer cannot sign in to ask for a refund. Their message is recorded here with the time it arrived. */
function ClosedRefundForm({ action, received }: { action?: Action; received: boolean }) {
  return <form action={action} className={`${s.card} ${s.refundOpsForm}`} data-refund-op="open-closed">
    <h3>탈퇴한 회원의 환불 요청 등록</h3>
    <p className={s.meta}>이메일로 받은 요청만 등록하세요. 주문번호와 입금자 이름이 기록과 같은지, 탈퇴할 때의 이메일에서 보냈는지 먼저 확인해 주세요.</p>
    <label className={s.refundOps}><span>사유</span><select name="reason" defaultValue={received ? 'remedy' : 'change'}>
      {!received && <option value="change">{refundReasonLabel.change}</option>}<option value="remedy">{refundReasonLabel.remedy}</option></select></label>
    <label className={s.refundOps}><span>요청을 받은 시각 (한국 시간)</span><input type="datetime-local" name="received_at" required max={kstLocalNow()} /></label>
    <label className={s.refundOps}><span>요청 내용과 구매자를 확인한 방법 (고객에게 보이지 않음, 500자 이내)</span><textarea name="note" rows={2} maxLength={500} required /></label>
    <label className={s.agree}><input type="checkbox" name="checked" required disabled={!action} /> 요청한 사람이 이 주문의 구매자임을 확인했습니다</label>
    <div><PendingButton size="sm" disabled={!action} pendingLabel="등록 중…">환불 요청 등록</PendingButton></div>
  </form>;
}
