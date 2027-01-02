import { NativeSelect, Textarea, TextInput } from '@mantine/core';
import Form from 'next/form';
import Link from 'next/link';
import { CopyButton } from '@/components/copy-button';
import { PendingButton } from '@/components/pending-button';
import { DrawerPending, DrawerSubmit, EditDrawer } from '@/components/studio-drawer';
import { ProductDetailsForm } from '@/components/studio-product-form';
import { ProductFileUpload } from '@/components/studio-upload';
import { isValidElement, type ReactNode } from 'react';
import { statFit } from '@/lib/admin/stat-fit';
import { DayColumns, DownloadColumns, RankBars } from '@/components/studio-charts';
import { auditBundles, auditGroup, auditGroups, auditLabel, auditLines, auditResult, auditResults, auditTarget, auditWho, kindsOf, notRecorded, type AuditGroup, type AuditNames, type AuditResult } from '@/lib/admin/audit';
import { LABEL_MAX } from '@/lib/admin/labels';
import { exactKst, issueTitle, lastPage, PAGE_SIZE, shortKst, sorts, type ListName } from '@/lib/admin/list';
import {
  count, duration, percent, readiness, since, unverifiedOutcomes, unverifiedTotal,
  type OrderStatus, type ProductMetrics, type StudioMetrics,
} from '@/lib/admin/metrics';
import { rangeLabel, rangeQuery, type StudioRange } from '@/lib/admin/range';
import { activityKinds, downloadFilterQuery, downloadResults, identityText, kstStamp, scopeText, type Activity, type ActivityRow, type CustomerTotals, type DownloadCustomer, type DownloadFilter } from '@/lib/admin/downloads';
import { attemptStateLabel } from '@/lib/commerce/labels';
import { seoul, won } from '@/lib/catalog';
import { orderStatus, orderStatusOf } from '@/lib/labels';
import type { CategoryRow } from '@/lib/admin/products';
import { catalogPathFor, coverUrl, productPath } from '@/lib/commerce/readiness';
import { studioBase, studioRegisterPath, type ProductDrawerTab } from '@/lib/admin/paths';
import { salesMode } from '@/lib/site/switches';
import {
  activeKeys, canonicalQuery, emptyFilter, filterKeys, keyKind, listUrl, matches, productStatuses, selectionScope,
  type FilterDetail, type FilterKey, type ProductFilter,
} from '@/lib/admin/product-filters';
import { colourLabel, durationLabel } from '@/lib/commerce/diary';
import { ProductBulk, SelectCell, SelectPageHeader, type BulkItem } from '@/components/studio-product-bulk';
import { ProductFilters, type FilterChip, type FilterOption } from '@/components/studio-product-filters';
import { noticeView, type NoticeRow } from '@/lib/admin/notifications';
import { cancelReasonLabel, deadlineKst, paymentPhase, timeLeft, type CancelReason } from '@/lib/commerce/deadline';
import { ro } from '@/lib/korean';
import s from '@/app/site.module.css';

// Page bodies for the Studio dashboard. They render data they are given and authorize nothing:
// the /studio pages pass database results after requireAdmin(); the local review copy under
// /demo/studio passes synthetic fixtures and no actions (its buttons are disabled).

export type Metrics = { ok: true; metrics: StudioMetrics } | { ok: false; code: string };
/** One page of a server-paged list; total is the exact count for the filters, independent of the page. */
export type List<T> = { ok: true; rows: T[]; total: number; page: number } | { ok: false; code: string };
type Action = (form: FormData) => Promise<void>;
type Tone = 'ok' | 'warn' | 'danger' | 'muted' | 'info';

export type OrderListRow = {
  id: string; order_number: string; title_snapshot: string; status: OrderStatus; price_krw: number;
  created_at: string; paid_at: string | null; refund_requested_at: string | null; refund_reason: string | null; purchase_notice: string | null;
  /** Bank-transfer snapshot (null for orders placed before migration 7) and the customer's “입금했습니다” notice. */
  payment?: { bank_name: string; depositor_name: string } | null; transfer_reported_at?: string | null;
  /** The operator's Telegram notification for the customer's notice (migration 8), if one was queued. */
  notice?: Pick<NoticeRow, 'state'> | null;
  /** Migration 11: payment deadline (UTC) and how the order was cancelled. */
  payment_due_at?: string | null; cancelled_at?: string | null; cancel_reason?: CancelReason | null;
  /** Migration 16: when the refund transfer was made (status 'refunded'). */
  refunded_at?: string | null;
  /** Migration 23; absent before it (a bank transfer). */
  payment_method?: 'bank_transfer' | 'card';
};
/** Operator payment decisions other than a confirmation (public.payment_reviews, migration 11). */
export type PaymentReviewRow = { kind: 'no_deposit' | 'late_deposit_reinstated' | 'late_deposit_refund_due' | 'late_deposit_refunded';
  amount_krw: number | null; evidence_ref: string; recorded_at: string };
/** public.studio_order_expiry_status(): whether the scheduled cancellation runs, and what waits for the operator. */
export type ExpiryStatus = { ok: true; last_run_at: string | null; overdue: number; held: number;
  /** Deposits for cancelled orders recorded as owed back and not yet marked refunded. */
  refunds: { order_id: string; order_number: string; amount_krw: number }[] } | { ok: false; code: string };
export type AttemptListRow = { id: string; order_number: string; title: string; outcome: string; tone: Tone; created_at: string; received_at: string | null;
  /** The order's customer (DEC-082); null before migration 15, when identities cannot be read. */
  customer: DownloadCustomer | null };
export type AuditListRow = { id: number; occurred_at: string; kind: string; actor: string | null; order: string | null; detail: Record<string, unknown> };

const productStatus = { draft: '준비 중', published: '공개', archived: '보관' } as const;
const productTone: Record<keyof typeof productStatus, Tone> = { draft: 'muted', published: 'ok', archived: 'info' };
const orderTone: Record<OrderStatus, Tone> = { awaiting_payment: 'warn', paid: 'ok', cancelled: 'muted', refund_requested: 'danger', refunded: 'muted' };
const disabledNote = '검토용 합성 화면에서는 실행되지 않습니다.';
/** studio_metrics (migration 5) has no `refunded` count: every created order is in exactly one status, so it is the rest. */
const orderCount = (orders: StudioMetrics['orders'], key: OrderStatus) => key !== 'refunded' ? orders[key]
  : orders.refunded ?? Math.max(0, orders.created - orders.awaiting_payment - orders.paid - orders.cancelled - orders.refund_requested);
const short = (id: unknown) => (typeof id === 'string' && id.length >= 8 ? `${id.slice(0, 8)}…` : '—');
export const href = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])).toString();
  return query ? `${path}?${query}` : path;
};

// ---------------------------------------------------------------------------------------------
// Small pieces

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={s.pill} data-tone={tone}>{children}</span>;
}

/** Short KST time; the exact KST time is in the title and the datetime attribute. */
function Time({ at }: { at: string | null }) {
  if (!at) return <span className={s.meta}>—</span>;
  return <time dateTime={at} title={exactKst(at)} className={s.num}>{shortKst(at)}</time>;
}

/** Issue first ("12월호"), the full product title as secondary detail. */
function Issue({ title }: { title: string }) {
  const { issue, series } = issueTitle(title);
  return <span className={s.issue}><strong>{issue}</strong>{series && <span className={s.issueSeries}>{series}</span>}</span>;
}

/** Contextual help: a short definition behind a "?" button, without leaving the page. */
/** A disclosure is block content: put it in a div, never inside a <p>. Browsers end the paragraph there and hydration fails (React #418). */
export function Help({ label, children }: { label: string; children: ReactNode }) {
  return <details className={s.help}>
    <summary aria-label={`${label} 정의`} title={`${label} 정의`}>?</summary>
    <div className={s.helpBody} role="note">{children}</div>
  </details>;
}

export function Stat({ label, value, detail, help, primary, scope }: { label: string; value: string; detail?: ReactNode; help?: ReactNode; primary?: boolean; scope?: string }) {
  return <div className={s.stat} data-primary={primary ? 'true' : undefined}>
    <div className={s.statLabel}>{label}{scope && <span className={s.scope}>{scope}</span>}{help && <Help label={label}>{help}</Help>}</div>
    <p className={s.statValue}>{value}</p>
    {detail && <p className={s.statDetail}>{detail}</p>}
  </div>;
}

/**
 * A row of statistics that share one scope. Columns follow the group's own width (lib/admin/stat-fit.ts): all in one
 * row when every figure fits on one line, else two, else one (always one on phones). Figures are never broken.
 */
export function StatGroup({ label, children }: { label: string; children: ReactNode[] }) {
  const stats = children.map((child) => (isValidElement<{ value?: unknown; primary?: boolean }>(child) && typeof child.props.value === 'string'
    ? { value: child.props.value, primary: !!child.props.primary } : { value: '' }));
  const fit = statFit(stats);
  return <div className={s.statWrap}>
    <div className={s.statGroup} role="group" aria-label={label} data-c4={fit.c4} data-c2={fit.c2} style={{ ['--stat-count' as string]: children.length }}>{children}</div>
  </div>;
}

/** The data could not be loaded: say so, with the code only (never raw error text). */
export function LoadError({ what, code, hint }: { what: string; code: string; hint?: string }) {
  return <div className={s.loadError} role="alert">
    <strong>불러오지 못했습니다: {what}</strong>
    <p>{hint ?? '잠시 후 새로 고쳐 주세요. 계속되면 운영 문서의 대시보드 집계 적용 절차를 확인하세요.'} 오류 코드: <code>{code}</code></p>
  </div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={s.empty}>{children}</p>;
}

/**
 * Page toolbar: 7 days / 30 days / custom (date inputs appear only for a custom range), then the
 * page's own filters. Changing anything starts again at page 1.
 */
export function Toolbar({ path, range, keep = {}, filters }: {
  path: string; range: StudioRange; keep?: Record<string, string | undefined>; filters?: ReactNode;
}) {
  const hidden = (values: Record<string, string | undefined>) => Object.entries(values).filter(([, value]) => value)
    .map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
  return <div className={s.toolbar}>
    <div className={s.segmented} role="group" aria-label="기간">
      {(['7d', '30d'] as const).map((key) => <Link key={key} href={href(path, { ...keep, range: key })}
        aria-current={range.key === key ? 'true' : undefined}>{key === '7d' ? '7일' : '30일'}</Link>)}
      <details className={s.customRange} open={range.key === 'custom' || undefined}>
        <summary aria-current={range.key === 'custom' ? 'true' : undefined}>직접 선택</summary>
        <Form action={path} className={s.customForm}>
          {hidden(keep)}
          <label>시작일 <input type="date" name="from" defaultValue={range.from} required /></label>
          <label>종료일 <input type="date" name="to" defaultValue={range.to} required /></label>
          <PendingButton size="compact-sm" pendingLabel="적용 중…">적용</PendingButton>
        </Form>
      </details>
    </div>
    {filters && <Form action={path} className={s.toolbarFilters}>
      {hidden(rangeQuery(range))}
      {filters}
      <PendingButton size="compact-sm" variant="default" pendingLabel="적용 중…">필터 적용</PendingButton>
    </Form>}
    <p className={s.rangeNote}>{rangeLabel(range)}{range.invalid && <span role="status"> · 입력한 기간을 읽을 수 없어 최근 30일을 표시합니다 (최대 367일, 시작일 ≤ 종료일).</span>}</p>
  </div>;
}

function Select({ label, name, value, options, all = '전체' }: { label: string; name: string; value: string; options: [string, string][]; all?: string }) {
  return <label className={s.toolbarSelect}><span>{label}</span><select name={name} defaultValue={value}>
    <option value="">{all}</option>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></label>;
}
const productOptions = (products: { slug: string; title: string }[]) =>
  products.map((product): [string, string] => [product.slug, issueTitle(product.title).issue]);

/** Column header that sorts on the server; aria-sort tells the current order. */
function SortHeader({ label, list, asc, desc, current, path, params, numeric }: {
  label: string; list: ListName; asc: string; desc: string; current: string; path: string; params: Record<string, string | undefined>; numeric?: boolean;
}) {
  const state = current === asc ? 'ascending' : current === desc ? 'descending' : undefined;
  const next = current === desc ? asc : desc;
  const nextLabel = (sorts[list] as { key: string; label: string }[]).find((option) => option.key === next)?.label;
  return <th scope="col" aria-sort={state ?? 'none'} className={numeric ? s.num : undefined}>
    <Link href={href(path, { ...params, sort: next })} className={s.sortLink} title={`${nextLabel}으로 정렬`}>
      {label}<span aria-hidden="true">{state === 'ascending' ? ' ↑' : state === 'descending' ? ' ↓' : ' ↕'}</span>
      <span className={s.srOnly}>, {nextLabel}으로 정렬</span>
    </Link>
  </th>;
}

/** Server-side pages: previous/next and a short window of page numbers. */
function Pager({ path, params, page, total, param = 'page', label = '목록 페이지' }: { path: string; params: Record<string, string | undefined>; page: number; total: number; param?: string; label?: string }) {
  const last = lastPage(total);
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(total, page * PAGE_SIZE);
  const numbers = Array.from(new Set([1, page - 1, page, page + 1, last])).filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const link = (n: number) => href(path, { ...params, [param]: n > 1 ? String(n) : undefined });
  return <nav className={s.pager} aria-label={label}>
    <span className={s.meta}><span className={s.num}>{first.toLocaleString('ko-KR')}–{end.toLocaleString('ko-KR')}</span> / 총 <span className={s.num}>{count(total)}</span></span>
    {last > 1 && <span className={s.pagerLinks}>
      {page > 1 ? <Link href={link(page - 1)} rel="prev">이전</Link> : <span aria-disabled="true">이전</span>}
      {numbers.map((n, index) => <span key={n}>{index > 0 && n - numbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
        <Link href={link(n)} aria-current={n === page ? 'page' : undefined} aria-label={`${n}쪽`}>{n}</Link></span>)}
      {page < last ? <Link href={link(page + 1)} rel="next">다음</Link> : <span aria-disabled="true">다음</span>}
    </span>}
  </nav>;
}

const help = {
  payments: '운영자가 은행 내역과 대조해 기록한 입금 금액의 합계입니다. 입금 확인 시각 기준. 나중에 환불된 주문도 그대로 포함하며(환불 완료액은 아래 ‘환불’에 따로 표시), 매출·순매출이 아닙니다.',
  paymentCount: '이 기간에 입금 확인한 주문 수입니다(주문당 한 번). 현재 환불 검토 중인 주문도 포함하고 따로 표시합니다.',
  newOrders: '이 기간에 생성된 주문 수입니다. 입금 확인 비율 = 이 중 지금까지 입금 확인된 주문 / 이 기간에 생성된 주문. 분모가 0이면 “해당 없음”.',
  received: '유료 교재 다운로드 시도 중, 받은 파일의 크기와 SHA-256이 원본과 일치한 시도입니다. 시도 생성 시각 기준. 버튼 클릭이나 시도 발급만으로는 세지 않습니다.',
  wait: '이 기간에 입금 확인된 주문의 주문 생성부터 입금 확인까지 걸린 시간입니다.',
  rate: '수신 확인 / (전체 시도 − 아직 기한 안의 확인 대기). 분모가 0이면 “해당 없음”.',
  unresolved: '지금 기준입니다. 입금 확인된 주문 중 다운로드 시도가 모두 수신 확인 없이 끝났고(실패·확인 불가·만료) 진행 중인 시도도 없는 주문 수입니다.',
};
const days = '모든 날짜는 한국 시간(Asia/Seoul) 자정 기준이며, 기간은 시작일 00:00부터 종료일 다음 날 00:00 전까지입니다.';

// ---------------------------------------------------------------------------------------------
// 요약

/** Open work now: unaffected by the date range. */
function QueueStrip({ base, queue, now }: { base: string; queue: StudioMetrics['queue']; now: Date }) {
  const items = [
    { key: 'awaiting', label: '입금 대기', value: queue.awaiting_payment, oldest: queue.awaiting_oldest, wait: '가장 오래된 주문',
      link: href(`${base}/orders`, { status: 'awaiting_payment', open: '1' }), action: '확인하기' },
    { key: 'refund', label: '환불 처리', value: queue.refund_requested, oldest: queue.refund_oldest, wait: '가장 오래된 요청',
      link: `${base}/refunds`, action: '환불 보기', help: '환불을 요청했고 아직 거절되거나 송금 완료되지 않은 주문입니다 (접수·검토 중·승인 후 송금 대기).' },
    { key: 'download', label: '다운로드 미해결', value: queue.download_unresolved, oldest: queue.download_oldest, wait: '가장 오래된 마지막 시도',
      link: `${base}/downloads`, action: '시도 보기', help: help.unresolved },
  ];
  return <section className={s.queue} aria-labelledby="queue-title">
    <h2 id="queue-title" className={s.queueTitle}>지금 처리할 일 <span className={s.scope}>현재 기준 · 기간과 무관</span></h2>
    <ul className={s.queueList}>{items.map((item) => <li key={item.key} data-empty={item.value === 0 ? 'true' : undefined}>
      <span className={s.queueLabel}>{item.label}{item.help && <Help label={item.label}>{item.help}</Help>}</span>
      <span className={s.queueValue}>{count(item.value)}</span>
      <span className={s.queueDetail}>{item.value ? `${item.wait} ${since(item.oldest, now)} 대기` : '없음'}</span>
      {item.value > 0 && <Link href={item.link} className={s.queueAction}>{item.action} <span aria-hidden="true">→</span></Link>}
    </li>)}</ul>
  </section>;
}

export function SummaryView({ base, range, result, visitors, refunds, now = new Date() }: { base: string; range: StudioRange; result: Metrics; visitors?: ReactNode; refunds?: ReactNode; now?: Date }) {
  const keep = rangeQuery(range);
  if (!result.ok) return <div className={s.studioBody}><Toolbar path={base} range={range} /><LoadError what="대시보드 집계" code={result.code} />{visitors}</div>;
  const m = result.metrics;
  const top = m.products.filter((product) => product.confirmed_count > 0)
    .sort((a, b) => b.confirmed_krw - a.confirmed_krw || a.slug.localeCompare(b.slug)).slice(0, 5);
  return <div className={s.studioBody}>
    <QueueStrip base={base} queue={m.queue} now={now} />
    <Toolbar path={base} range={range} />
    <section aria-labelledby="period-title" className={s.studioSection}>
      <h2 id="period-title" className={s.srOnly}>선택 기간 지표</h2>
      <StatGroup label="선택 기간 지표">{[
        <Stat key="pay" primary label="입금 확인액" value={won(m.payments.amount_krw)} help={help.payments} detail="환불 미차감 · 매출 아님" />,
        <Stat key="count" label="입금 확인" value={count(m.payments.count)} help={help.paymentCount}
          detail={m.payments.now_refund_requested ? `이 중 현재 환불 검토 ${count(m.payments.now_refund_requested)}` : '확인 시각 기준'} />,
        <Stat key="orders" label="새 주문" value={count(m.orders.created)} help={help.newOrders} detail={`입금 확인 비율 ${percent(m.orders.paid_rate)}`} />,
        <Stat key="dl" label="파일 수신 확인" value={count(m.downloads.verified)} help={help.received}
          detail={`다운로드 시도 ${count(m.downloads.total)} 중`} />,
      ]}</StatGroup>
    </section>
    {refunds}
    <div className={s.chartGrid}>
      <DayColumns id="chart-payments" title="일별 입금 확인액" unit="입금 확인 시각 기준" format={won}
        points={m.payments.daily.map((day) => ({ day: day.day, value: day.amount_krw }))} empty="선택 기간에 입금 확인 기록이 없습니다." />
      <RankBars id="chart-top" title="교재별 입금 확인액" note="상위 5개" format={won} empty="선택 기간에 입금 확인된 교재가 없습니다."
        rows={top.map((product) => ({ name: product.title, value: product.confirmed_krw, extra: count(product.confirmed_count) }))} />
    </div>
    <section aria-labelledby="recent-title" className={s.studioSection}>
      <div className={s.chartHead}><h2 id="recent-title">최근 주문</h2><Link href={href(`${base}/orders`, keep)}>주문 전체 보기</Link></div>
      {m.recent_orders.length ? <div className={s.scroll}><table className={s.table}>
        <thead><tr><th scope="col">주문</th><th scope="col">교재</th><th scope="col">상태</th><th scope="col" className={s.num}>금액</th><th scope="col">주문 시각</th></tr></thead>
        <tbody>{m.recent_orders.map((order) => <tr key={order.id}>
          <th scope="row" className={s.mono}>{order.order_number}</th><td><Issue title={order.title} /></td>
          <td><Pill tone={orderTone[order.status]}>{orderStatusOf(order)}</Pill></td>
          <td className={s.num}>{won(order.price_krw)}</td><td><Time at={order.created_at} /></td>
        </tr>)}</tbody>
      </table></div> : <Empty>아직 주문이 없습니다. 교재 가격이 정해지고 공개되면 주문이 여기에 표시됩니다.</Empty>}
    </section>
    {visitors}
    <p className={s.footnote}>{days} 위의 주문·입금·다운로드는 데이터베이스 기록이고, 방문 국가는 Umami 추정치입니다.</p>
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 주문·입금
function waiting(order: OrderListRow, now: Date) {
  const phase = paymentPhase(order, now);
  if (phase?.kind === 'open') return `입금 대기 ${since(order.created_at, now)} · 기한까지 ${timeLeft(phase.due, now)}`;
  if (phase) return `입금 대기 ${since(order.created_at, now)} · 기한 지남`;
  if (order.status === 'awaiting_payment') return `입금 대기 ${since(order.created_at, now)}`;
  if (order.status === 'refund_requested') return `검토 대기 ${since(order.refund_requested_at, now)}`;
  if (order.paid_at) return `확인까지 ${duration((Date.parse(order.paid_at) - Date.parse(order.created_at)) / 1000)}`;
  return '—';
}

// The list reads only the outbox state (a column since migration 1), so it keeps working before migration 8.
const listNotice: Partial<Record<NoticeRow['state'], string>> = { queued: '텔레그램 미전송', attempted: '텔레그램 결과 확인 필요', failed: '텔레그램 알림 실패' };

/**
 * Payment confirmation for one order, against the real bank transaction. The same form in the order list
 * and in the exact-order view; `back` 'order' returns to the latter. Without an action (local review copy)
 * every control is disabled.
 */
/** One line about the payment deadline or the cancellation, for the list and the exact-order view. */
function DeadlineNote({ order, now }: { order: OrderListRow; now: Date }) {
  const phase = paymentPhase(order, now);
  if (order.status === 'cancelled' && order.cancel_reason) return <span className={s.cellNote} data-cancel-reason={order.cancel_reason}>{cancelReasonLabel[order.cancel_reason]}</span>;
  if (!phase) return null;
  if (phase.kind === 'open') return <span className={s.cellNote} title={exactKst(phase.due.toISOString())} data-deadline="open">입금 기한 {shortKst(phase.due.toISOString())}</span>;
  if (phase.kind !== 'reported') return <span className={s.cellNote} data-tone="danger" data-deadline="expiring">기한 지남 · 자동 취소 대기</span>;
  return <span className={s.cellNote} data-tone={phase.overdue ? 'danger' : undefined} data-deadline={phase.overdue ? 'held' : 'reported'}>
    {phase.overdue ? '기한 지남 · 입금 알림 있음 → 통장 확인 필요' : `입금 기한 ${shortKst(phase.due.toISOString())} · 알림 있음`}</span>;
}

/** Whether the scheduled cancellation runs (last run within 5 minutes) and what it leaves for the operator. */
export function ExpiryStatusPanel({ status, path, orderHref, now = new Date() }: { status: ExpiryStatus; path: string; orderHref?: (id: string) => string; now?: Date }) {
  if (!status.ok) return <p className={s.note} role="status" data-expiry-status="error">자동 취소 상태를 읽지 못했습니다 ({status.code}). 마이그레이션 11 적용 여부를 확인해 주세요.</p>;
  const last = status.last_run_at ? new Date(status.last_run_at) : null;
  const running = !!last && now.getTime() - last.getTime() < 5 * 60_000;
  return <section aria-labelledby="expiry-status" className={s.studioSection} data-expiry-status={running ? 'running' : 'stopped'}>
    <h2 id="expiry-status" className={s.sectionTitle}>입금 기한 · 자동 취소 <span className={s.scope}>주문 후 24시간, 입금 알림 없는 주문만</span></h2>
    <p className={running ? s.meta : s.note}>{running
      ? `자동 취소가 동작 중입니다 · 마지막 실행 ${exactKst(last!.toISOString())}`
      : last ? `자동 취소가 ${exactKst(last.toISOString())} 이후 실행되지 않았습니다. 데이터베이스 예약 작업(pg_cron)을 확인해 주세요. 기한은 주문을 처리할 때도 적용됩니다.`
        : '자동 취소가 아직 한 번도 실행되지 않았습니다. 데이터베이스 예약 작업(pg_cron)을 설정해 주세요. 기한은 주문을 처리할 때도 적용됩니다.'}</p>
    <ul className={s.plainList}>
      {status.overdue > 0 && <li data-tone="danger">기한이 지났는데 아직 취소되지 않은 주문 {count(status.overdue)}</li>}
      <li><Link href={href(path, { status: 'awaiting_payment', open: '1' })}>기한이 지난 입금 알림 주문 {count(status.held)}</Link> · 자동 취소되지 않습니다. 통장을 확인해 입금 확인 또는 ‘입금 없음’ 처리를 해 주세요.</li>
      <li data-refunds-due={status.refunds.length}>돌려드릴 취소 후 입금 {count(status.refunds.length)}{status.refunds.map((refund) => <span key={refund.order_id}>
        {' · '}{orderHref ? <Link href={orderHref(refund.order_id)} className={s.mono}>{refund.order_number}</Link> : <span className={s.mono}>{refund.order_number}</span>} {won(refund.amount_krw)}</span>)}</li>
    </ul>
  </section>;
}

export function ConfirmPaymentForm({ order, action, back }: { order: OrderListRow; action?: Action; back?: 'order' }) {
  return <form action={action} className={s.stack}>
    {back && <input type="hidden" name="return" value={back} />}
    <p className={s.meta}>주문 {exactKst(order.created_at)} · 구매 안내 동의 버전: {order.purchase_notice ?? '기록 없음'}</p>
    <TextInput name="evidence" required maxLength={200} label="입금 확인 참조" disabled={!action}
      description="은행 거래 참조 번호 등 내부 메모. 계좌번호나 입금자 실명을 적지 마세요." autoComplete="off" />
    <TextInput name="amount" required inputMode="numeric" label="통장에 실제로 들어온 금액(원)" disabled={!action} autoComplete="off"
      description={`주문 금액 ${won(order.price_krw)}과 같아야 확인됩니다.`} />
    <label><input type="checkbox" name="matched" required disabled={!action} /> 통장 입금 내역에서{order.payment ? ` ${order.payment.bank_name} 계좌, 입금자명 ${order.payment.depositor_name},` : ''} 금액을 직접 확인했습니다</label>
    <div><PendingButton size="xs" disabled={!action}>입금 확인</PendingButton></div>
    {!action && <p className={s.meta}>{disabledNote}</p>}
  </form>;
}

export function OrdersView({ base, range, result, products, product, status, open, sort, list, confirm, orderHref, expiry, now = new Date() }: {
  base: string; range: StudioRange; result: Metrics; products: { slug: string; title: string }[]; expiry?: ExpiryStatus;
  product: string; status: string; open: boolean; sort: string; list: List<OrderListRow>; confirm?: (id: string) => Action;
  /** Exact-order view link (real Studio only; the local review copy has no such page). */
  orderHref?: (id: string) => string; now?: Date;
}) {
  const path = `${base}/orders`;
  const filters = { ...(open ? {} : rangeQuery(range)), product, status, open: open ? '1' : undefined };
  const listParams = { ...filters, sort };
  return <div className={s.studioBody}>
    <Toolbar path={path} range={range} keep={{ product, status }} filters={<>
      <Select label="교재" name="product" value={product} options={productOptions(products)} />
      <Select label="상태" name="status" value={status} options={Object.entries(orderStatus)} />
    </>} />
    {expiry && <ExpiryStatusPanel status={expiry} path={path} orderHref={orderHref} now={now} />}
    {!result.ok ? <LoadError what="주문 집계" code={result.code} /> : <section aria-labelledby="order-counts" className={s.studioSection}>
      <h2 id="order-counts" className={s.sectionTitle}>상태별 주문 <span className={s.scope}>이 기간에 생성된 주문의 현재 상태</span></h2>
      <nav className={s.statusChips} aria-label="상태로 거르기">
        <Link href={href(path, { ...rangeQuery(range), product })} aria-current={!status && !open ? 'true' : undefined}>
          전체 <span className={s.num}>{count(result.metrics.orders.created)}</span></Link>
        {(Object.keys(orderStatus) as OrderStatus[]).map((key) => <Link key={key} href={href(path, { ...rangeQuery(range), product, status: key })}
          aria-current={status === key && !open ? 'true' : undefined} data-tone={orderTone[key]}>
          {orderStatus[key]} <span className={s.num}>{count(orderCount(result.metrics.orders, key))}</span></Link>)}
      </nav>
      <StatGroup label="입금 처리 지표">{[
        <Stat key="rate" label="입금 확인 비율" value={percent(result.metrics.orders.paid_rate)} help={help.newOrders} detail={`새 주문 ${count(result.metrics.orders.created)} 기준`} />,
        <Stat key="median" label="입금 확인까지 (중앙값)" value={duration(result.metrics.payments.wait_median_seconds)} help={help.wait}
          detail={`최장 ${duration(result.metrics.payments.wait_max_seconds)} · 확인 ${count(result.metrics.payments.count)}`} />,
        <Stat key="queue" label="지금 입금 대기" value={count(result.metrics.queue.awaiting_payment)}
          detail={<Link href={href(path, { status: 'awaiting_payment', open: '1', product })}>기간과 무관하게 전체 보기</Link>} />,
      ]}</StatGroup>
    </section>}
    <section aria-labelledby="order-list" className={s.studioSection}>
      <div className={s.chartHead}>
        <h2 id="order-list">{open ? `지금 ${orderStatus[status as OrderStatus] ?? ''} 주문` : '주문 목록'}</h2>
        <span className={s.scope}>{open ? '현재 기준 · 기간과 무관' : '주문 생성 시각 기준'}</span>
      </div>
      {open && <p className={s.meta}><Link href={href(path, { ...rangeQuery(range), status, product })}>선택 기간 목록으로 돌아가기</Link></p>}
      {!list.ok ? <LoadError what="주문 목록" code={list.code} /> : list.total === 0
        ? <Empty>{status || product ? '조건에 맞는 주문이 없습니다.' : '선택 기간에 생성된 주문이 없습니다.'}</Empty>
        : <>
          <div className={s.scroll}><table className={s.table}>
            <thead><tr><th scope="col">주문</th><th scope="col">교재</th><th scope="col">상태</th>
              <SortHeader label="금액" list="orders" asc="amount_asc" desc="amount_desc" current={sort} path={path} params={filters} numeric />
              <SortHeader label="주문 시각" list="orders" asc="created_asc" desc="created_desc" current={sort} path={path} params={filters} />
              <th scope="col">대기·처리</th><th scope="col">처리</th></tr></thead>
            <tbody>{list.rows.map((order) => <tr key={order.id}>
              <th scope="row" className={s.mono}>{orderHref ? <Link href={orderHref(order.id)} aria-label={`주문 ${order.order_number} 상세`}>{order.order_number}</Link> : order.order_number}</th>
              <td><Issue title={order.title_snapshot} /></td>
              <td><Pill tone={orderTone[order.status]}>{orderStatusOf(order)}</Pill>
                {order.payment && <span className={s.cellNote}>{order.payment.bank_name} · 입금자 {order.payment.depositor_name}</span>}
                {order.status === 'awaiting_payment' && order.transfer_reported_at && <span className={s.cellNote} title={exactKst(order.transfer_reported_at)}>고객 입금 알림 {shortKst(order.transfer_reported_at)} (확인 아님)</span>}
                {order.status === 'awaiting_payment' && order.notice && listNotice[order.notice.state] && <span className={s.cellNote} data-tone="danger">{listNotice[order.notice.state]}</span>}
                <DeadlineNote order={order} now={now} />
                {order.refund_reason && <span className={s.cellNote}>{order.refund_reason === 'change' ? '단순 변심' : '안내와 다르거나 정상 제공되지 않음'}</span>}</td>
              <td className={s.num}>{won(order.price_krw)}</td>
              <td><Time at={order.created_at} /></td>
              <td>{waiting(order, now)}</td>
              <td>{order.status === 'awaiting_payment' ? <details className={s.rowAction}>
                <summary>입금 확인</summary>
                <ConfirmPaymentForm order={order} action={confirm?.(order.id)} />
              </details> : <span className={s.meta}>—</span>}</td>
            </tr>)}</tbody>
          </table></div>
          <Pager path={path} params={listParams} page={list.page} total={list.total} />
        </>}
    </section>
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 주문 상세 (Telegram button destination)

const noticeOutcome: Record<string, string> = {
  accepted: '텔레그램이 알림을 받았습니다.',
  failed: '알림을 보내지 못했습니다. 아래 상태를 확인해 주세요.',
  unconfigured: '텔레그램 알림이 설정되지 않아 보내지 않았습니다. 알림은 대기 상태로 남습니다.',
  skipped: '보낼 알림이 없습니다. 이미 처리되었거나 다른 요청이 보내는 중입니다.',
};

/**
 * One order, readable on a phone: reference, product, amount, status, the payment snapshot and the
 * customer's notice, the payment-confirmation form (same as the list) and the Telegram notification's
 * delivery state with a controlled retry. Renders only what it is given, after requireAdmin().
 */
const savedMessage: Record<string, string> = {
  confirmed: '입금 확인을 기록했습니다.',
  no_deposit: '입금이 없음을 기록하고 주문을 취소했습니다.',
  reinstated: '취소 후 입금을 확인해 주문을 다시 열었습니다. 고객이 내 서재에서 교재를 받을 수 있습니다.',
  refund_due: '취소 후 입금을 환불할 금액으로 기록했습니다. 환불 이체 후 완료를 기록해 주세요.',
  refunded: '환불 이체 완료를 기록했습니다.',
};
const reviewLabel: Record<PaymentReviewRow['kind'], string> = {
  no_deposit: '입금 없음 확인 · 취소', late_deposit_reinstated: '취소 후 입금 · 주문 재개',
  late_deposit_refund_due: '취소 후 입금 · 환불 예정', late_deposit_refunded: '취소 후 입금 · 환불 완료',
};

/** Decisions for one unpaid or cancelled order (migration 11). Without actions (local review copy) every control is disabled. */
function PaymentDecisions({ order, reviews, cancelUnpaid, lateDeposit, lateRefunded, now }: {
  order: OrderListRow; reviews: PaymentReviewRow[] | null; cancelUnpaid?: Action; lateDeposit?: Action; lateRefunded?: Action; now: Date;
}) {
  const phase = paymentPhase(order, now);
  const late = reviews?.find((row) => row.kind === 'late_deposit_reinstated' || row.kind === 'late_deposit_refund_due');
  const refunded = reviews?.find((row) => row.kind === 'late_deposit_refunded');
  const reopenable = order.cancel_reason === 'payment_expired' || order.cancel_reason === 'no_deposit';
  return <>
    {order.status === 'awaiting_payment' && <section aria-labelledby="order-no-deposit" className={s.studioSection}>
      <h2 id="order-no-deposit" className={s.sectionTitle}>입금 없음 처리</h2>
      <p className={s.meta}>{phase?.kind === 'reported'
        ? '고객이 기한 안에 “입금했습니다”를 눌러 이 주문은 자동으로 취소되지 않습니다. 통장에서 입금을 찾지 못했을 때만 취소하세요.'
        : '입금 알림이 없는 주문은 기한에 자동으로 취소됩니다. 그 전에 입금이 없음을 확인했을 때만 직접 취소하세요.'}</p>
      <form action={cancelUnpaid} className={`${s.card} ${s.orderPanel} ${s.stack}`} data-cancel-unpaid>
        <TextInput name="evidence" required maxLength={200} label="확인 메모" disabled={!cancelUnpaid} autoComplete="off"
          description="예: 12/14 09:00 기준 통장 내역 확인. 계좌번호나 실명을 적지 마세요." />
        <label><input type="checkbox" name="checked" required disabled={!cancelUnpaid} /> 통장 입금 내역에서 이 주문의 입금이 없음을 확인했습니다</label>
        <div><PendingButton size="xs" variant="default" disabled={!cancelUnpaid} pendingLabel="취소하는 중…">입금 없음 · 주문 취소</PendingButton></div>
        {!cancelUnpaid && <p className={s.meta}>{disabledNote}</p>}
      </form>
    </section>}
    {order.status !== 'awaiting_payment' && (order.status === 'cancelled' || late) && <section aria-labelledby="order-late" className={s.studioSection}>
      <h2 id="order-late" className={s.sectionTitle}>취소 후 입금</h2>
      {late ? <div className={`${s.card} ${s.orderPanel}`} data-late-deposit={late.kind}>
        <p><Pill tone={late.kind === 'late_deposit_reinstated' || refunded ? 'ok' : 'danger'}>{refunded ? reviewLabel.late_deposit_refunded : reviewLabel[late.kind]}</Pill></p>
        <p className={s.meta}>입금액 {won(late.amount_krw ?? 0)} · {exactKst(late.recorded_at)} 기록{refunded ? ` · 환불 ${exactKst(refunded.recorded_at)}` : ''}</p>
        {late.kind === 'late_deposit_refund_due' && !refunded && <form action={lateRefunded} className={s.stack} data-late-refunded>
          <TextInput name="evidence" required maxLength={200} label="환불 이체 참조" disabled={!lateRefunded} autoComplete="off"
            description="은행 이체 참조 번호 등 내부 메모. 계좌번호나 실명을 적지 마세요." />
          <label><input type="checkbox" name="sent" required disabled={!lateRefunded} /> {won(late.amount_krw ?? 0)}을 고객에게 이체했습니다</label>
          <div><PendingButton size="xs" disabled={!lateRefunded} pendingLabel="기록하는 중…">환불 완료 기록</PendingButton></div>
        </form>}
      </div>
        : <form action={lateDeposit} className={`${s.card} ${s.orderPanel} ${s.stack}`} data-late-deposit-form>
          <p className={s.meta}>취소된 주문으로 입금이 들어온 경우에만 기록하세요. 기록하기 전에는 다운로드가 열리지 않고, 입금이 사라지지도 않습니다.</p>
          <TextInput name="evidence" required maxLength={200} label="입금 확인 참조" disabled={!lateDeposit} autoComplete="off"
            description="은행 거래 참조 번호 등 내부 메모. 계좌번호나 입금자 실명을 적지 마세요." />
          <TextInput name="amount" required inputMode="numeric" label="통장에 실제로 들어온 금액(원)" disabled={!lateDeposit} autoComplete="off"
            description={`주문을 다시 열려면 주문 금액 ${won(order.price_krw)}과 같아야 합니다.`} />
          <fieldset className={s.fieldset} disabled={!lateDeposit}><legend>처리</legend>
            <label><input type="radio" name="resolution" value="reinstate" required disabled={!reopenable} /> 주문 다시 열기 (입금 확인 · 고객이 교재를 받을 수 있음)</label>
            {!reopenable && <p className={s.meta}>고객이 직접 취소한 주문은 다시 열 수 없습니다.</p>}
            <label><input type="radio" name="resolution" value="refund" required /> 입금액 돌려드리기 (환불 예정으로 기록)</label>
          </fieldset>
          <label><input type="checkbox" name="matched" required disabled={!lateDeposit} /> 통장 입금 내역에서 이 주문의 입금을 직접 확인했습니다</label>
          <div><PendingButton size="xs" disabled={!lateDeposit} pendingLabel="기록하는 중…">취소 후 입금 기록</PendingButton></div>
          {!lateDeposit && <p className={s.meta}>{disabledNote}</p>}
        </form>}
    </section>}
  </>;
}

export function OrderDetailView({ order, notice, notifyStatus, confirm, retry, saved, outcome, listHref, reviews = null,
  cancelUnpaid, lateDeposit, lateRefunded, refund, now = new Date() }: {
  order: OrderListRow; notice: NoticeRow | null; notifyStatus: string; confirm?: Action; retry?: Action;
  saved?: string; outcome?: string; listHref: string; now?: Date; refund?: ReactNode;
  reviews?: PaymentReviewRow[] | null; cancelUnpaid?: Action; lateDeposit?: Action; lateRefunded?: Action;
}) {
  const awaiting = order.status === 'awaiting_payment';
  const phase = paymentPhase(order, now);
  const view = noticeView(notice, awaiting, now.getTime());
  const fact = (term: string, value: ReactNode) => <div><dt>{term}</dt><dd>{value}</dd></div>;
  return <div className={s.studioBody}>
    <p className={s.meta}><Link href={listHref}>← 입금 대기 주문 목록</Link></p>
    {saved && savedMessage[saved] && <p className={s.note} role="status">{savedMessage[saved]}</p>}
    {outcome && noticeOutcome[outcome] && <p className={s.note} role="status">{noticeOutcome[outcome]}</p>}
    <section aria-labelledby="order-facts" className={s.studioSection}>
      <h2 id="order-facts" className={s.sectionTitle}>주문 정보</h2>
      <dl className={s.orderFacts}>
        {fact('주문 번호', <span className={s.mono}>{order.order_number}</span>)}
        {fact('상품', order.title_snapshot)}
        {fact('주문 금액', <span className={s.mono}>{won(order.price_krw)}</span>)}
        {fact('상태', <Pill tone={orderTone[order.status]}>{orderStatusOf(order)}</Pill>)}
        {fact('주문 시각', exactKst(order.created_at))}
        {order.payment_method !== 'card' && order.payment_due_at && fact('입금 기한', <>{deadlineKst(order.payment_due_at)}{awaiting && <> <DeadlineNote order={order} now={now} /></>}</>)}
        {order.status === 'cancelled' && fact('취소', `${order.cancel_reason ? cancelReasonLabel[order.cancel_reason] : '—'}${order.cancelled_at ? ` · ${exactKst(order.cancelled_at)}` : ''}`)}
        {order.payment && fact('입금 은행', order.payment.bank_name)}
        {order.payment && fact('입금자명', order.payment.depositor_name)}
        {order.payment_method === 'card' ? fact('결제 방법', '카드·간편결제') : fact('고객 입금 알림', order.transfer_reported_at ? `${exactKst(order.transfer_reported_at)} (확인 아님)` : '없음')}
        {order.paid_at && fact(order.payment_method === 'card' ? '결제 확인' : '입금 확인', exactKst(order.paid_at))}
        {order.refunded_at && fact(order.payment_method === 'card' ? '환불' : '환불 송금', exactKst(order.refunded_at))}
        {order.refund_reason && !refund && fact('요청 사유', order.refund_reason === 'change' ? '단순 변심' : '안내와 다르거나 정상 제공되지 않음')}
      </dl>
    </section>
    {awaiting && order.payment_method !== 'card' && <section aria-labelledby="order-confirm" className={s.studioSection}>
      <h2 id="order-confirm" className={s.sectionTitle}>입금 확인</h2>
      <p className={s.meta}>고객 알림이나 텔레그램 메시지는 입금 확인이 아닙니다. 통장 입금 내역에서 은행, 입금자명, 금액을 직접 대조한 뒤에만 확인하세요.</p>
      {phase?.kind === 'expiring' && <p className={s.note} role="status">입금 기한이 지났고 고객 입금 알림이 없어 곧 자동으로 취소됩니다. 지금 확인을 누르면 확인 대신 취소가 기록됩니다. 실제로 입금이 들어왔다면 취소된 뒤 ‘취소 후 입금’으로 기록하세요.</p>}
      <div className={`${s.card} ${s.orderPanel}`}><ConfirmPaymentForm order={order} action={confirm} back="order" /></div>
    </section>}
    {refund}
    {order.payment_method !== 'card' && <PaymentDecisions order={order} reviews={reviews} cancelUnpaid={cancelUnpaid} lateDeposit={lateDeposit} lateRefunded={lateRefunded} now={now} />}
    {reviews && reviews.length > 0 && <section aria-labelledby="order-reviews" className={s.studioSection}>
      <h2 id="order-reviews" className={s.sectionTitle}>입금 처리 기록</h2>
      <ul className={s.plainList} data-payment-reviews>{reviews.map((row) => <li key={`${row.kind}-${row.recorded_at}`}>
        {exactKst(row.recorded_at)} · {reviewLabel[row.kind]}{row.amount_krw !== null ? ` · ${won(row.amount_krw)}` : ''} · 참조 {row.evidence_ref}</li>)}</ul>
    </section>}
    {order.payment_method !== 'card' && <section aria-labelledby="order-notice" className={s.studioSection}>
      <h2 id="order-notice" className={s.sectionTitle}>운영자 알림 (텔레그램)</h2>
      {!view ? <p className={s.meta}>{order.transfer_reported_at ? '이 주문의 고객 알림에는 텔레그램 알림 기록이 없습니다.' : '고객이 아직 “입금했습니다”를 누르지 않았습니다.'}</p>
        : <div className={`${s.card} ${s.orderPanel}`}>
          <p><Pill tone={view.tone}>{view.label}</Pill></p>
          <p className={s.meta}>{view.detail}</p>
          {notice?.last_attempt_at && <p className={s.meta}>마지막 시도 {exactKst(notice.last_attempt_at)}{notice.accepted_at ? ` · 전송 ${exactKst(notice.accepted_at)}` : ''}</p>}
          {view.retry && <form action={retry} className={s.stack}>
            {view.duplicateRisk && <p className={s.meta}>텔레그램이 이미 받았을 수 있어 다시 보내면 같은 알림이 두 번 올 수 있습니다.</p>}
            <div><PendingButton size="xs" variant="default" disabled={!retry} pendingLabel="보내는 중…">{view.retryLabel}</PendingButton></div>
          </form>}
        </div>}
      <p className={s.meta}>{notifyStatus}</p>
    </section>}
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 상품
export type ProductDetail = { description: string | null; cover_path: string | null; sort_order: number; category: string;
  duration_months: number | null; dated: boolean | null; year_from: number | null; month_from: number | null; year_to: number | null;
  month_to: number | null; colour: string | null; issue_year: number | null; issue_month: number | null;
  /** Migrations 12 and 14 (explicit series; workbook languages). */
  series?: string | null; target_language?: string | null; explanation_language?: string | null };

const filterLabel: Record<FilterKey, string> = {
  category: '분류', status: '상태', price: '가격', ready: '상품 준비', duration: '기간', format: '날짜', year: '연도', colour: '색상',
  series: '시리즈', target: '학습 언어', explain: '설명 언어', month: '월호',
};
const PRODUCT_PAGE = 25;

/** Outcome of a drawer save (`saved=`), shown inside the drawer. */
const savedText: Record<string, string> = {
  details: '기본 정보를 저장했습니다.', price: '가격을 저장했습니다. 새 주문부터 적용됩니다.',
  status: '공개 상태를 바꿨습니다.', verify: '저장된 파일의 크기·해시 검증을 마쳤습니다.',
};
const productChecks = new Set(['가격', '소개', '표지', '파일', '파일 검증']);
const tabFor: Record<string, ProductDrawerTab> = { 가격: 'publish', 소개: 'basic', 표지: 'images', 파일: 'pdf', '파일 검증': 'pdf' };

export function ProductsView({ base, range, result, verify, setStatus, setPrice, update, details, accounts, uploads = false, created, categories = [], filter = emptyFilter, origin = '',
  languages = [], page: requestedPage = 1, edit = '', tab = 'basic', saved, problem, coverBase }: {
  base: string; range: StudioRange; result: Metrics; verify?: (assetId: string) => Action; setStatus?: (slug: string, status: 'draft' | 'published' | 'archived') => Action;
  setPrice?: (slug: string) => Action; update?: (slug: string) => Action; details?: ReadonlyMap<string, ProductDetail>; accounts?: number | null;
  uploads?: boolean; created?: string;
  /** Categories (filter, 관리 select), the current structured filter (DEC-072), the language vocabulary and the list page. */
  categories?: readonly CategoryRow[]; filter?: ProductFilter; languages?: readonly { code: string; name: string }[]; page?: number;
  /** Public origin for the full product URL (COCONENNE_SITE_URL); the path is shown without it if unset. */
  origin?: string;
  /** Edit drawer (DEC-056): the open product, its tab, and the outcome of the last save in it. */
  edit?: string; tab?: string; saved?: string; problem?: string;
  /** Supabase URL for cover previews of uploaded covers. */
  coverBase?: string;
}) {
  const path = `${base}/products`;
  const period = rangeQuery(range);
  /** URL of the list (or of one product's edit route) under this base; same canonical query as lib/admin/product-filters. */
  const url = (query: URLSearchParams, slug?: string) => listUrl(query, slug).replace(/^\/studio\/products/, path);
  const categoryName = (code: string | undefined) => categories.find((item) => item.code === code)?.name ?? code ?? '';
  const categoryOptions = (current: string) => categories.filter((item) => item.status === 'active' || item.code === current)
    .map((item) => ({ value: item.code, label: `${item.name} (${item.code})` }));
  const kindOf = (code: string | undefined) => categories.find((item) => item.code === code)?.kind;
  const languageName = (code: string | null | undefined) => (code ? languages.find((item) => item.code === code)?.name ?? code : null);
  const m = result.ok ? result.metrics : null;
  const stateOf = (product: ProductMetrics) => {
    const detail = details?.get(product.slug);
    const all = readiness(product, m!.notices, details ? { description: !!detail?.description, cover: !!detail?.cover_path, accounts: accounts ?? null } : undefined);
    const own = all.checks.filter((check) => productChecks.has(check.label));
    return { product, detail, ready: all.ready, checks: all.checks, own, ownOk: own.filter((check) => check.ok).length };
  };
  type State = ReturnType<typeof stateOf>;
  const everything: State[] = m ? m.products.map(stateOf) : [];
  const filterInput = (state: State) => ({ status: state.product.status, price_krw: state.product.price_krw, ready: state.ownOk === state.own.length });
  const filterDetail = (state: State): FilterDetail | undefined => state.detail;
  const matching = (f: ProductFilter, skip?: FilterKey) => everything.filter((state) => matches(filterInput(state), filterDetail(state), f, skip));
  const states = matching(filter);
  const last = Math.max(1, Math.ceil(states.length / PRODUCT_PAGE));
  const page = Math.min(Math.max(1, requestedPage), last);
  const pageStates = states.slice((page - 1) * PRODUCT_PAGE, page * PRODUCT_PAGE);
  const listQuery = (overrides: Partial<ProductFilter> = {}, at = page, drawerTab?: string) => canonicalQuery({ ...filter, ...overrides }, { range: period, page: at, tab: drawerTab });
  const listHref = url(listQuery());
  const editHref = (slug: string, open: ProductDrawerTab = 'basic') => url(listQuery({}, page, open), slug);

  // Options with faceted counts: products matching every other active filter plus this value (DEC-072).
  const facet = (key: FilterKey, values: [string, string][]): FilterOption[] => {
    const base = matching(filter, key);
    return values.map(([value, label]) => ({ value, label, count: base.filter((state) => matches(filterInput(state), filterDetail(state), { ...emptyFilter, [key]: value })).length }));
  };
  const detailsOf = (kind: 'diary' | 'workbook') => everything.filter((state) => kindOf(state.detail?.category) === kind).map((state) => state.detail!);
  const distinct = <T,>(values: (T | null | undefined)[]) => [...new Set(values.filter((value): value is T => value !== null && value !== undefined && value !== ''))];
  const diaries = detailsOf('diary');
  const workbooks = detailsOf('workbook');
  const none = '미설정';
  const options: Partial<Record<FilterKey, FilterOption[]>> = {
    category: facet('category', categories.map((item): [string, string] => [item.code, item.name])),
    status: facet('status', productStatuses.map((value): [string, string] => [value, productStatus[value]])),
    price: facet('price', [['none', '가격 없음'], ['set', '가격 있음']]),
    ready: facet('ready', [['ready', '상품 항목 모두 갖춤'], ['blocked', '빠진 항목 있음']]),
    duration: facet('duration', [...distinct(diaries.map((d) => d.duration_months)).sort((a, b) => a - b).map((value): [string, string] => [String(value), durationLabel(value)]), ['none', `기간 ${none}`]]),
    format: facet('format', [['dated', '날짜 있음'], ['undated', '날짜 없음']]),
    year: facet('year', distinct(diaries.flatMap((d) => (d.dated && d.year_from ? Array.from({ length: (d.year_to ?? d.year_from) - d.year_from + 1 }, (_, i) => d.year_from! + i) : []))).sort((a, b) => a - b).map((year): [string, string] => [String(year), `${year}년`])),
    colour: facet('colour', distinct(diaries.map((d) => d.colour)).sort().map((value): [string, string] => [value, colourLabel(value)])),
    series: facet('series', [...distinct(diaries.map((d) => d.series)).sort().map((value): [string, string] => [value, value]), ['none', '시리즈 없음']]),
    target: facet('target', [...languages.map((item): [string, string] => [item.code, item.name]), ['none', none]]),
    explain: facet('explain', [...languages.map((item): [string, string] => [item.code, item.name]), ['none', none]]),
    month: facet('month', [...distinct(workbooks.map((d) => d.issue_month)).sort((a, b) => a - b).map((value): [string, string] => [String(value), `${value}월호`]), ['none', `월 ${none}`]]),
  };
  const chips: FilterChip[] = activeKeys(filter).map((key) => ({ key,
    label: `${filterLabel[key]}: ${options[key]?.find((option) => option.value === filter[key])?.label ?? filter[key]}`,
    href: url(listQuery({ [key]: '', ...(key === 'category' ? Object.fromEntries(filterKeys.filter((k) => keyKind[k] && filter[k] === '').map((k) => [k, ''])) : {}) }, 1)) }));
  const bulkItems: BulkItem[] = states.map((state) => ({ slug: state.product.slug, title: state.product.title, status: state.product.status as BulkItem['status'],
    ready: state.ready, missing: state.checks.filter((check) => !check.ok).map((check) => check.label), workbook: kindOf(state.detail?.category) === 'workbook',
    target: state.detail?.target_language ?? null, explain: state.detail?.explanation_language ?? null }));
  const keepPeriod = Object.fromEntries(canonicalQuery(emptyFilter, { range: period }));

  return <div className={s.studioBody}>
    <div className={s.accountActions}>
      {/* Sold elsewhere, there is one way to register. The forms of the own shop stay at their addresses. */}
      {base === studioBase && salesMode() === 'external' ? <Link className={s.studioAction} href={studioRegisterPath}>상품 등록</Link> : <><Link className={s.studioAction} href={`${base}/products/new`}>상품 등록</Link>
      <Link className={s.studioAction} href={`${base}/products/bulk`}>여러 상품 등록</Link></>}
      <Link className={s.studioAction} href={`${base}/products/series`}>다이어리 시리즈·가격</Link>
    </div>
    {created && <p className={s.note} role="status">‘{created}’ 상품을 준비 중 상태로 등록했습니다. 목록의 ‘관리’에서 표지와 교재 PDF를 올리세요.</p>}
    <Toolbar path={path} range={range} keep={Object.fromEntries(canonicalQuery(filter))} />
    {categories.length > 0 && <ProductFilters key={selectionScope(filter)} path={path} categories={categories} filter={filter} options={options} keep={keepPeriod}
      matched={states.length} total={everything.length} chips={chips} clearHref={url(canonicalQuery(emptyFilter, { range: period }))} />}
    {!result.ok ? <LoadError what="상품 집계" code={result.code} /> : (() => {
      const m = result.metrics;
      // The drawer may edit a product the filter no longer shows (e.g. after a category change).
      const open = edit ? m.products.find((product) => product.slug === edit) : undefined;
      const global = [
        { label: '구매 안내', ok: m.notices.purchase !== null, text: m.notices.purchase ? `적용 중 · ${m.notices.purchase.id}` : '없음 · 주문을 받을 수 없습니다' },
        { label: '다운로드 안내', ok: m.notices.download !== null, text: m.notices.download ? `적용 중 · ${m.notices.download.id}` : '없음 · 다운로드를 열 수 없습니다' },
        ...(details ? [{ label: '사용 중인 입금 계좌', ok: (accounts ?? 0) > 0, text: accounts === null || accounts === undefined ? '확인 불가' : accounts > 0 ? `${accounts}개` : '없음 · 주문을 받을 수 없습니다',
          href: `${base}/settings/payment-accounts` }] : []),
      ];
      const facts = (state: State) => {
        const detail = state.detail;
        const kind = kindOf(detail?.category);
        if (!detail) return '';
        if (kind === 'workbook') {
          const target = languageName(detail.target_language);
          const explain = languageName(detail.explanation_language);
          return [detail.issue_month ? `${detail.issue_month}월호` : '', target || explain ? `${target ?? '학습 언어 미설정'} 학습 · ${explain ?? '설명 언어 미설정'} 설명` : '언어 미설정'].filter(Boolean).join(' · ');
        }
        if (kind === 'diary') return [detail.duration_months ? durationLabel(detail.duration_months) : '', detail.dated === true ? '날짜 있음' : detail.dated === false ? '날짜 없음' : '',
          detail.colour ? colourLabel(detail.colour) : '', detail.series ? `시리즈 ${detail.series}` : ''].filter(Boolean).join(' · ');
        return '';
      };
      return <>
        <section aria-labelledby="prereq-title" className={s.prereq}>
          <h2 id="prereq-title" className={s.prereqTitle}>모든 상품 공통 조건</h2>
          <ul>{global.map((item) => <li key={item.label} data-ok={item.ok ? 'true' : 'false'}>
            <span aria-hidden="true">{item.ok ? '✓' : '✕'} </span>{item.label} <span className={s.meta}>{item.text}</span>
            {'href' in item && !item.ok && <> · <Link href={item.href as string}>설정</Link></>}</li>)}</ul>
          <span className={s.scope}>조건에 맞는 상품 중 공개 준비 ‘{states.filter((state) => state.ready).length} / {states.length}’ · 아래 숫자는 상품마다 갖출 다섯 항목(가격·소개·표지·파일·검증)</span>
        </section>
        {edit && !open && <p className={s.note} role="alert">주소의 상품({edit})을 찾을 수 없습니다. <Link href={listHref}>목록으로</Link></p>}
        <section aria-labelledby="products-title" className={s.studioSection}>
          <div className={s.chartHead}><h2 id="products-title">상품별 공개 준비와 성과</h2><span className={s.scope}>성과는 선택 기간 기준</span></div>
          {everything.length === 0 ? <Empty>등록된 상품이 없습니다. ‘상품 등록’ 또는 ‘여러 상품 등록’으로 준비 중 상품을 만드세요.</Empty>
            : <ProductBulk scope={selectionScope(filter)} items={bulkItems} pageSlugs={pageStates.map((state) => state.product.slug)} languages={languages} enabled={!!setStatus}>
              {states.length === 0 ? <Empty>조건에 맞는 상품이 없습니다. <Link href={url(canonicalQuery(emptyFilter, { range: period }))}>필터 모두 지우기</Link></Empty>
                : <div className={s.scroll}><table className={s.table}>
                <thead><tr><th scope="col" className={s.checkCell}><SelectPageHeader slugs={pageStates.map((state) => state.product.slug)} /></th>
                  <th scope="col">상품</th><th scope="col">상태</th><th scope="col" className={s.num}>가격</th><th scope="col">공개 준비</th>
                  <th scope="col" className={s.num}>새 주문</th><th scope="col" className={s.num}>입금 확인</th><th scope="col" className={s.num}>수신 확인</th><th scope="col"><span className={s.srOnly}>편집</span></th></tr></thead>
                <tbody>{pageStates.map((state) => {
                  const { product, detail, own, ownOk } = state;
                  const missing = own.filter((check) => !check.ok);
                  const line = facts(state);
                  return <tr key={product.slug} data-editing={product.slug === edit ? 'true' : undefined}>
                    <td className={s.checkCell}><SelectCell slug={product.slug} title={product.title} /></td>
                    <th scope="row"><Issue title={product.title} /><span className={s.cellNote}>{detail ? `${categoryName(detail.category)} · ` : ''}{productPath(product.slug)}</span>
                      {line && <span className={s.cellNote}>{line}</span>}</th>
                    <td><Pill tone={productTone[product.status]}>{productStatus[product.status]}</Pill></td>
                    <td className={s.num}>{product.price_krw === null ? <span className={s.meta}>가격 미정</span> : won(product.price_krw)}</td>
                    <td>{missing.length === 0 ? <span className={s.check}>✓ {ownOk}/{own.length}</span>
                      : <span className={s.readyCount}><span className={s.num}>{ownOk}/{own.length}</span>
                        <span className={s.cellNote} aria-hidden="true">{missing[0].missing}{missing.length > 1 ? ` 외 ${missing.length - 1}` : ''}</span>
                        <span className={s.srOnly}>빠진 항목: {missing.map((check) => check.missing).join(', ')}</span></span>}</td>
                    <td className={s.num}>{count(product.orders_created)}</td>
                    <td className={s.num}>{count(product.confirmed_count)}<span className={s.cellNote}>{won(product.confirmed_krw)}</span></td>
                    <td className={s.num}>{count(product.verified_downloads)}</td>
                    <td><Link href={editHref(product.slug)} scroll={false} className={s.rowEdit} data-drawer-trigger={product.slug} aria-haspopup="dialog"
                      aria-label={`${product.title} 관리`}>관리</Link></td>
                  </tr>;
                })}</tbody>
              </table></div>}
              {last > 1 && <nav className={s.pager} aria-label="상품 목록 페이지">
                <span className={s.meta}>{(page - 1) * PRODUCT_PAGE + 1}–{Math.min(states.length, page * PRODUCT_PAGE)} / {states.length}개</span>
                <span className={s.pagerLinks}>
                  {page > 1 ? <Link href={url(listQuery({}, page - 1))} scroll={false}>이전</Link> : <span aria-disabled="true">이전</span>}
                  {Array.from({ length: last }, (_, i) => i + 1).filter((n) => n === 1 || n === last || Math.abs(n - page) <= 1).map((n) =>
                    <Link key={n} href={url(listQuery({}, n))} scroll={false} aria-current={n === page ? 'page' : undefined} aria-label={`${n}쪽`}>{n}</Link>)}
                  {page < last ? <Link href={url(listQuery({}, page + 1))} scroll={false}>다음</Link> : <span aria-disabled="true">다음</span>}
                </span>
              </nav>}
            </ProductBulk>}
        </section>
        <p className={s.footnote}>새 주문은 주문 생성 시각, 입금 확인은 입금 확인 시각, 수신 확인은 시도 생성 시각 기준입니다. {help.payments} {days}</p>
        {open && (() => {
          const state = stateOf(open);
          const detail = state.detail;
          const kind = categories.find((item) => item.code === detail?.category)?.kind;
          const url = `${origin}${productPath(open.slug)}`;
          const publicHref = open.status === 'published' ? productPath(open.slug) : undefined;
          const formId = (name: string) => `product-${name}`;
          const ret = <input type="hidden" name="return" defaultValue={`?${new URLSearchParams([...listQuery(), ['edit', open.slug], ['tab', tab]])}`} />;
          const cover = detail?.cover_path ? (detail.cover_path.startsWith('/') ? detail.cover_path : coverUrl(detail.cover_path, coverBase)) : null;
          const fileLine = open.asset_check ? `파일 검증 ${open.asset_check.ok ? '통과' : '실패'} · ${exactKst(open.asset_check.checked_at)}` : open.has_asset ? '현재 파일 버전이 있지만 아직 검증하지 않았습니다.' : '올린 파일 버전이 없습니다.';
          const notice = problem ? <p className={s.note} role="alert">{problem}</p> : saved && savedText[saved] ? <p className={s.note} role="status">{savedText[saved]}</p> : null;
          return <EditDrawer key={open.slug} trigger={open.slug} title={open.title} closeHref={listHref} tab={tab} notice={notice}
            status={<span className={s.drawerMeta}><Pill tone={productTone[open.status]}>{productStatus[open.status]}</Pill>
              <span className={s.meta}>{detail ? categoryName(detail.category) : ''}</span></span>}
            tabs={[
              { key: 'basic', label: '기본 정보', footer: detail ? <DrawerSubmit form={formId('details')} disabled={!update}>정보 저장</DrawerSubmit> : undefined,
                panel: <>
                  <div className={s.urlRow}><span className={s.meta}>상품 주소 (고정)</span>
                    <code>{url}</code><CopyButton value={url} label="상품 주소" />
                    {publicHref ? <a href={publicHref} target="_blank" rel="noopener noreferrer">열기 ↗</a> : <span className={s.meta}>공개 후 열 수 있음</span>}</div>
                  {detail ? <ProductDetailsForm id={formId('details')} slug={open.slug} action={update?.(open.slug)} disabled={!update} problem={problem} hidden={ret}
                    categories={categories.length ? categoryOptions(detail.category) : []}
                    kinds={Object.fromEntries(categories.map((item) => [item.code, item.kind]))}
                    defaults={{ category: detail.category, title: open.title, description: detail.description ?? '', order: String(detail.sort_order ?? ''),
                      dated: detail.dated === true ? 'dated' : detail.dated === false ? 'undated' : '', duration: String(detail.duration_months ?? ''), colour: detail.colour ?? '',
                      yearFrom: String(detail.year_from ?? ''), monthFrom: String(detail.month_from ?? ''), yearTo: String(detail.year_to ?? ''), monthTo: String(detail.month_to ?? ''),
                      issueMonth: String(detail.issue_month ?? ''), issueYear: String(detail.issue_year ?? '') }} />
                    : <p className={s.meta}>상품 정보를 불러오지 못했습니다.</p>}
                </> },
              { key: 'images', label: '이미지·미리보기', panel: <>
                <div className={s.coverPreview}>{cover ? <img src={cover} alt={`${open.title} 현재 표지`} /> : <p className={s.meta}>등록된 표지가 없습니다.</p>}</div>
                <ProductFileUpload slug={open.slug} kind="cover" disabled={!uploads} />
                <p className={s.meta}>표지는 JPEG·PNG·WebP, 2MB 이하. 올리면 바로 현재 표지가 됩니다. 본문 미리보기 이미지는 이 화면에서 아직 관리하지 않습니다.</p>
              </> },
              { key: 'pdf', label: 'PDF·검증', panel: <>
                <p>{fileLine}</p>
                <ProductFileUpload slug={open.slug} kind="pdf" disabled={!uploads} />
                {open.asset_version_id && <form action={verify?.(open.asset_version_id)} data-scope={formId('verify')}>
                  {ret}<DrawerPending scope={formId('verify')} />
                  <PendingButton variant="default" size="xs" disabled={!verify} pendingLabel="검증 중…">저장된 파일 크기·해시 다시 검증</PendingButton>
                </form>}
                <p className={s.meta}>PDF는 이 브라우저에서 저장소로 바로 올라가고, 서버가 저장된 파일의 크기와 SHA-256을 다시 확인합니다. 검증을 통과한 현재 파일만 공개와 다운로드에 쓰입니다.</p>
              </> },
              { key: 'publish', label: '공개 설정', panel: <>
                {(() => {
                  const failing = state.checks.filter((check) => !check.ok);
                  const passing = state.checks.filter((check) => check.ok);
                  return <section aria-labelledby={formId('ready')} className={s.readySummary} data-ready={state.ready ? 'true' : 'false'}>
                    <h3 id={formId('ready')} className={s.drawerSub}>공개 준비 <span className={state.ready ? s.badgeOk : s.badgeWarn}>
                      <span aria-hidden="true">{state.ready ? '✓ ' : '! '}</span>{passing.length}/{state.checks.length} 통과</span></h3>
                    {failing.length === 0 ? <p className={s.check}>✓ 여덟 항목을 모두 갖췄습니다. 공개하면 주문을 받을 수 있습니다.</p>
                      : <ul className={s.readyList} aria-label="공개를 막는 항목">{failing.map((check) => <li key={check.label} data-ok="false">
                        <span aria-hidden="true">✕ </span><strong>{check.label}</strong> — {check.missing}
                        {tabFor[check.label] && <> · <a href={editHref(open.slug, tabFor[check.label])} data-drawer-tab={tabFor[check.label]}>고치기</a></>}
                        {check.label === '입금 계좌' && <> · <Link href={`${base}/settings/payment-accounts`}>입금 계좌 설정</Link></>}
                        {(check.label === '구매 안내' || check.label === '다운로드 안내') && <> · <Link href={`${base}/settings/notices`}>안내 설정</Link></>}
                      </li>)}</ul>}
                    {passing.length > 0 && <details className={s.disclosure}><summary>통과한 항목 {passing.length}개</summary>
                      <ul className={s.readyList}>{passing.map((check) => <li key={check.label} data-ok="true"><span aria-hidden="true">✓ </span>{check.label}</li>)}</ul></details>}
                  </section>;
                })()}
                <form action={setPrice?.(open.slug)} className={s.drawerInline} data-scope={formId('price')}>
                  {ret}<DrawerPending scope={formId('price')} />
                  <TextInput name="price" label="가격(원)" inputMode="numeric" defaultValue={open.price_krw ?? ''} required disabled={!setPrice} w={160} />
                  <PendingButton variant="default" size="sm" disabled={!setPrice}>가격 저장</PendingButton>
                  <p className={s.fieldNote} style={{ flexBasis: '100%', marginTop: 0 }}>새 주문부터 적용되며, 기존 주문 금액은 그대로입니다.</p>
                </form>
                <div className={s.inline}>{(['published', 'archived', 'draft'] as const).filter((next) => next !== open.status).map((next) =>
                  <form key={next} action={setStatus?.(open.slug, next)} data-scope={formId(`status-${next}`)}>
                    {ret}<DrawerPending scope={formId(`status-${next}`)} />
                    <PendingButton variant="default" size="xs" disabled={!setStatus}>{ro(productStatus[next])} 변경</PendingButton>
                  </form>)}</div>
                <p className={s.meta}>공개는 데이터베이스가 가격·소개·표지·검증된 파일·두 안내·사용 중인 입금 계좌를 다시 확인한 뒤에만 됩니다.
                  {open.status === 'published' && detail && catalogPathFor(detail.category) === null && ' 이 분류에는 공개 목록이 없습니다.'}</p>
                {!setStatus && <p className={s.meta}>{disabledNote}</p>}
              </> },
            ]} />;
        })()}
      </>;
    })()}
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 다운로드
/** Customer name over email; a missing value is said plainly (DEC-082), long emails wrap inside the cell. */
function Customer({ customer }: { customer: DownloadCustomer | null }) {
  if (!customer) return <span className={s.meta}>마이그레이션 15 적용 후 표시</span>;
  const who = identityText(customer);
  return <span className={s.customerCell}>
    <span data-missing={who.missingName || undefined}>{who.name}</span>
    <span className={s.customerEmail} data-missing={who.missingEmail || undefined}>{who.email}</span>
  </span>;
}

export type CustomerList = { ok: true; data: CustomerTotals; page: number } | { ok: false; code: string };
export type ActivityList = { ok: true; data: Activity; page: number } | { ok: false; code: string };

/** What each event's result column says; a save click never claims that a file was stored. */
function activityOutcome(row: ActivityRow, now: Date): { text: string; tone: Tone } {
  if (row.kind === 'receipt') return { text: '크기·해시 일치', tone: 'ok' };
  if (row.kind === 'save') return { text: '클릭 보고 · 저장 여부 모름', tone: 'muted' };
  const text = attemptStateLabel(row, now);
  return { text: `이 시도: ${text}`, tone: row.state === 'receipt_verified' ? 'ok' : row.state === 'failed' || row.state === 'ambiguous' || Date.parse(row.expires_at) <= now.getTime() ? 'danger' : 'info' };
}

function ActivityTimeline({ activity, path, params, now }: { activity: ActivityList; path: string; params: Record<string, string | undefined>; now: Date }) {
  if (!activity.ok) {
    return activity.code === 'CN_MIGRATION_15_PENDING'
      ? <p className={s.note} role="status">활동 기록은 데이터베이스 마이그레이션 15를 적용한 뒤 표시됩니다.</p>
      : <LoadError what="다운로드 활동 기록" code={activity.code} />;
  }
  const { counts, rows, total, saves_since } = activity.data;
  return <>
    <div className={s.totalsLine} data-activity-counts>
      활동 <strong className={s.num}>{count(counts.events)}</strong>
      {' = '}파일 받기 요청 <strong className={s.num}>{count(counts.requests)}</strong>
      {' + '}파일 수신 완료 <strong className={s.num}>{count(counts.receipts)}</strong>
      {' + '}PDF 저장 클릭 <strong className={s.num}>{count(counts.saves)}</strong>
      <Help label="활동 기록">활동 수는 이벤트 수이며 다운로드 시도 수와 다릅니다. 파일 받기 요청 1건이 다운로드 시도 1건입니다. 파일 받기 요청과 파일 수신 완료는 서버 기록이고, PDF 저장 클릭은 고객 브라우저가 보낸 보고입니다.</Help>
    </div>
    <p className={s.footnote} data-save-note>PDF 저장 클릭은 고객이 버튼을 눌렀다는 브라우저 보고일 뿐, 파일이 기기에 저장되었다는 뜻이 아닙니다. 저장 클릭은 추적 기능 배포 이후부터 기록되며 그 이전의 클릭은 남아 있지 않습니다{saves_since ? ` (첫 기록 ${kstStamp(saves_since)})` : ' (아직 기록 없음)'}.</p>
    {total === 0 ? <Empty>조건에 맞는 다운로드 활동이 없습니다.</Empty> : <>
      <div className={s.scroll}><table className={`${s.table} ${s.stackTable}`} data-activity>
        <thead><tr><th scope="col">시각 (한국 시간)</th><th scope="col">활동</th><th scope="col">사용자</th><th scope="col">주문</th><th scope="col">결과</th></tr></thead>
        <tbody>{rows.map((row) => {
          const kind = activityKinds[row.kind];
          const outcome = activityOutcome(row, now);
          return <tr key={`${row.kind}:${row.id}`} data-activity-kind={row.kind}>
            <th scope="row" data-label="시각" className={s.mono}><time dateTime={row.at}>{kstStamp(row.at)}</time></th>
            <td data-label="활동"><span className={s.activityLabel}>{kind.label}</span>{' '}
              <span className={s.activitySource} data-server={kind.server || undefined}>{kind.source}</span></td>
            <td data-label="사용자"><Customer customer={row.customer} /></td>
            <td data-label="주문"><span className={s.mono}>{row.order_number}</span><br /><Issue title={row.title} /></td>
            <td data-label="결과"><Pill tone={outcome.tone}>{outcome.text}</Pill></td>
          </tr>;
        })}</tbody>
      </table></div>
      <Pager path={path} params={params} page={activity.page} total={total} label="활동 기록 페이지" />
    </>}
  </>;
}

export function DownloadsView({ base, range, result, products, product, sort, list, filter, customers, activity = null, selected = null, productTitle = null, now = new Date() }: {
  base: string; range: StudioRange; result: Metrics; products: { slug: string; title: string }[]; product: string; sort: string; list: List<AttemptListRow>;
  filter: DownloadFilter; customers: CustomerList; activity?: ActivityList | null; selected?: DownloadCustomer | null; productTitle?: string | null; now?: Date;
}) {
  const path = `${base}/downloads`;
  const kept = { product, ...downloadFilterQuery(filter), view: filter.view === 'activity' ? 'activity' : undefined, order: filter.newestFirst ? 'newest' : undefined };
  const filters = { ...rangeQuery(range), ...kept };
  const scope = scopeText(rangeLabel(range), filter, productTitle ? issueTitle(productTitle).issue : null);
  const searching = !!(filter.search || filter.result || filter.customer);
  // Opening one customer keeps every filter; the attempt list starts at its first page.
  const sortKept = sort === 'created_desc' ? undefined : sort;
  const viewKept = { view: kept.view, order: kept.order };
  const customerHref = (id: string) => href(path, { ...rangeQuery(range), product, ...downloadFilterQuery({ ...filter, customer: id }), sort: sortKept, ...viewKept });
  const allCustomersHref = href(path, { ...rangeQuery(range), product, ...downloadFilterQuery({ ...filter, customer: '' }), sort: sortKept, ...viewKept });
  // Switching between the attempt list and the timeline keeps every filter and starts at page 1.
  const viewHref = (view: 'attempts' | 'activity', newestFirst = filter.newestFirst) => href(path, { ...rangeQuery(range), product, ...downloadFilterQuery(filter), sort: sortKept,
    cpage: customers.ok && customers.page > 1 ? String(customers.page) : undefined, view: view === 'activity' ? 'activity' : undefined, order: view === 'activity' && newestFirst ? 'newest' : undefined });
  const timeline = filter.view === 'activity' && activity;
  return <div className={s.studioBody}>
    <Toolbar path={path} range={range} keep={kept} filters={<>
      <Select label="교재" name="product" value={product} options={productOptions(products)} />
      <Select label="결과" name="result" value={filter.result} options={downloadResults.map(([key, text]): [string, string] => [key, text])} all="결과 전체" />
      <label className={s.toolbarSearch}><span>사용자·주문 검색</span>
        <input type="search" name="q" defaultValue={filter.search} maxLength={100} placeholder="이름, 이메일 또는 주문번호" autoComplete="off" /></label>
    </>} />
    {!result.ok ? <LoadError what="다운로드 집계" code={result.code} /> : (() => {
      const d = result.metrics.downloads;
      const q = result.metrics.queue;
      return <>
        <div className={s.currentLine} data-empty={q.download_unresolved === 0 ? 'true' : undefined}>
          <span className={s.scope}>현재 기준</span>
          다운로드 미해결 주문 <strong className={s.num}>{count(q.download_unresolved)}</strong>
          {q.download_unresolved > 0 && ` · 가장 오래된 마지막 시도 ${since(q.download_oldest, now)} 전`}
          <Help label="다운로드 미해결">{help.unresolved}</Help>
        </div>
        <StatGroup label="선택 기간 다운로드 지표">{[
          <Stat key="total" label="다운로드 시도" value={count(d.total)} help="유료 교재의 파일 받기 요청마다 발급되는 2분짜리 1회용 시도입니다. 시도 생성 시각 기준." />,
          <Stat key="verified" primary label="파일 수신 확인" value={count(d.verified)} help={help.received} detail={`주문 ${count(d.verified_orders)}`} />,
          <Stat key="unverified" label="확인 없이 종료" value={count(unverifiedTotal(d))} detail={d.pending ? `확인 대기 ${count(d.pending)} 제외` : '원인 범주는 아래 표'} />,
          <Stat key="rate" label="수신 확인 비율" value={percent(d.success_rate)} help={help.rate} />,
        ]}</StatGroup>
        {searching && <p className={s.footnote}>위 지표는 기간·교재 기준이며 결과·검색·사용자 조건은 적용하지 않습니다. 조건을 적용한 합계는 아래 ‘사용자별 합계’에 있습니다.</p>}
        <DownloadColumns points={d.daily} />
        <section aria-labelledby="reasons-title" className={s.studioSection}>
          <h2 id="reasons-title" className={s.sectionTitle}>확인 없이 끝난 이유 <span className={s.scope}>선택 기간</span></h2>
          {unverifiedTotal(d) === 0 ? <Empty>선택 기간에 확인 없이 끝난 시도가 없습니다.</Empty> : <div className={s.scroll}><table className={s.table}>
            <thead><tr><th scope="col">구분</th><th scope="col" className={s.num}>건수</th><th scope="col">기록으로 알 수 있는 것</th></tr></thead>
            <tbody>{unverifiedOutcomes.map((outcome) => <tr key={outcome.key}><th scope="row"><Pill tone="danger">{outcome.label}</Pill></th>
              <td className={s.num}>{count(d[outcome.key])}</td><td className={s.wrapCell}>{outcome.detail}</td></tr>)}</tbody>
          </table></div>}
          <p className={s.footnote}>네트워크, 저장 공간 같은 세부 원인은 기록하지 않습니다. 저장된 상태로 구분할 수 있는 범주만 표시합니다.</p>
        </section>
      </>;
    })()}
    <section aria-labelledby="customers-title" className={s.studioSection} data-download-customers>
      <div className={s.chartHead}><h2 id="customers-title">사용자별 합계</h2><span className={s.scope}>시도 생성 시각 기준</span></div>
      <p className={s.scopeLine} data-download-scope><span className={s.scope}>적용 조건</span> {scope}</p>
      {!customers.ok ? (customers.code === 'CN_MIGRATION_15_PENDING'
          ? <p className={s.note} role="status">사용자 정보와 사용자별 합계는 데이터베이스 마이그레이션 15를 적용한 뒤 표시됩니다. 아래 시도 목록은 이전 방식(사용자 없이)으로 표시합니다.</p>
          : <LoadError what="사용자별 합계" code={customers.code} />)
        : <>
          <div className={s.totalsLine} data-download-totals>
            사용자 <strong className={s.num}>{customers.data.totals.customers.toLocaleString('ko-KR')}명</strong>
            {' · '}주문 <strong className={s.num}>{count(customers.data.totals.orders)}</strong>
            {' · '}다운로드 시도 <strong className={s.num}>{count(customers.data.totals.attempts)}</strong>
            {' · '}전체 파일 수신 확인 <strong className={s.num}>{count(customers.data.totals.verified)}</strong>
            <Help label="사용자별 합계">주문은 조건에 맞는 시도가 있는 서로 다른 주문 수입니다. 시도는 서버가 발급한 1회용 다운로드 시도, 수신 확인은 전체 파일의 크기·해시가 확인된 시도입니다. 받은 파일을 기기에 저장하는 ‘PDF 저장’은 시도로 세지 않습니다.</Help>
          </div>
          {customers.data.total === 0 ? <Empty>조건에 맞는 사용자가 없습니다.</Empty> : <>
            <div className={s.scroll}><table className={`${s.table} ${s.stackTable}`}>
              <thead><tr><th scope="col">사용자</th><th scope="col" className={s.num}>주문</th><th scope="col" className={s.num}>시도</th>
                <th scope="col" className={s.num}>수신 확인</th><th scope="col">마지막 수신 확인</th><th scope="col"><span className={s.visuallyHidden}>보기</span></th></tr></thead>
              <tbody>{customers.data.rows.map((row) => {
                const who = identityText(row);
                return <tr key={row.id} aria-current={row.id === filter.customer ? 'true' : undefined} data-customer-row={row.id}>
                  <th scope="row" data-label="사용자"><Customer customer={row} /></th>
                  <td className={s.num} data-label="주문">{count(row.orders)}</td>
                  <td className={s.num} data-label="시도">{count(row.attempts)}</td>
                  <td className={s.num} data-label="수신 확인">{count(row.verified)}</td>
                  <td data-label="마지막 수신 확인">{row.last_received_at ? <Time at={row.last_received_at} /> : <span className={s.meta}>없음</span>}</td>
                  <td data-label="">{row.id === filter.customer ? <span className={s.meta}>보는 중</span>
                    : <Link href={customerHref(row.id)} aria-label={`${who.name} (${who.email}) 시도 보기`} scroll={false}>시도 보기</Link>}</td>
                </tr>;
              })}</tbody>
            </table></div>
            <Pager path={path} params={{ ...filters, sort: sort === 'created_desc' ? undefined : sort, page: list.ok && list.page > 1 ? String(list.page) : undefined }}
              page={customers.page} total={customers.data.total} param="cpage" label="사용자 목록 페이지" />
          </>}
        </>}
    </section>
    <section aria-labelledby="attempts-title" className={s.studioSection} data-download-attempts>
      <div className={s.chartHead}><h2 id="attempts-title">{timeline ? '다운로드 활동 기록' : '시도 목록'}</h2>
        <nav className={s.viewSwitch} aria-label="다운로드 기록 보기 방식">
          <Link href={viewHref('attempts')} aria-current={!timeline ? 'page' : undefined} scroll={false}>시도 목록</Link>
          <Link href={viewHref('activity')} aria-current={timeline ? 'page' : undefined} scroll={false} data-activity-link>활동 기록</Link>
          {timeline && <Link href={viewHref('activity', !filter.newestFirst)} scroll={false}>{filter.newestFirst ? '오래된 순으로 보기' : '최신순으로 보기'}</Link>}
        </nav>
        <span className={s.scope}>{timeline ? `조건에 맞는 시도의 활동 · ${filter.newestFirst ? '최신순' : '시간순'}` : '시도 생성 시각 기준'}</span></div>
      {filter.customer && <p className={s.selectedCustomer} data-selected-customer>
        <span className={s.scope}>사용자</span>
        {selected ? <Customer customer={selected} /> : <span className={s.meta}>선택한 사용자의 시도가 이 조건에 없습니다.</span>}
        {!timeline && selected && <Link href={viewHref('activity')} scroll={false}>이 사용자의 활동 기록 보기</Link>}
        <Link href={allCustomersHref} scroll={false}>모든 사용자 보기</Link>
      </p>}
      {timeline ? <ActivityTimeline activity={timeline} path={path} now={now}
          params={{ ...filters, sort: sortKept, cpage: customers.ok && customers.page > 1 ? String(customers.page) : undefined }} />
        : !list.ok ? <LoadError what="다운로드 시도 목록" code={list.code} />
        : list.total === 0 ? <Empty>{searching ? '조건에 맞는 다운로드 시도가 없습니다.' : '선택 기간에 유료 교재 다운로드 시도가 없습니다.'}</Empty>
        : <>
          <div className={s.scroll}><table className={`${s.table} ${s.stackTable}`}>
            <thead><tr><th scope="col">주문</th><th scope="col">사용자</th><th scope="col">교재</th>
              <SortHeader label="시도 시각" list="downloads" asc="created_asc" desc="created_desc" current={sort} path={path} params={filters} />
              <th scope="col">결과</th><th scope="col">수신 확인 시각</th></tr></thead>
            <tbody>{list.rows.map((row) => <tr key={row.id}><th scope="row" className={s.mono} data-label="주문">{row.order_number}</th>
              <td data-label="사용자"><Customer customer={row.customer} /></td><td data-label="교재"><Issue title={row.title} /></td>
              <td data-label="시도 시각"><Time at={row.created_at} /></td><td data-label="결과"><Pill tone={row.tone}>{row.outcome}</Pill></td>
              <td data-label="수신 확인 시각"><Time at={row.received_at} /></td></tr>)}</tbody>
          </table></div>
          <Pager path={path} params={{ ...filters, sort, cpage: customers.ok && customers.page > 1 ? String(customers.page) : undefined }} page={list.page} total={list.total} />
        </>}
    </section>
    <p className={s.footnote}>무료 워크북 PDF는 저장소 링크로 바로 받으므로 클릭도 완료도 집계하지 않습니다. 받은 파일을 기기에 저장하는 ‘PDF 저장’은 새 시도를 만들지 않습니다. {days}</p>
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 감사 기록
const resultTone: Record<AuditResult, Tone> = { ok: 'ok', fail: 'danger', part: 'warn', unknown: 'muted' };
export type AuditFilter = { kind: string; group: string; result: string; q: string };
export function AuditView({ base, range, kind, group = '', result = '', q = '', sort, list, names, me, unnamed = false }: { base: string; range: StudioRange; sort: string; list: List<AuditListRow>; kind: string; names?: AuditNames; /** The operator who is looking. */ me?: string; /** The names of the goods could not be read. */ unnamed?: boolean } & Partial<AuditFilter>) {
  const path = `${base}/audit`, chosen = { group, kind, result, q }, filters = { ...rangeQuery(range), ...chosen }, live = base === studioBase;
  const detail = (row: AuditListRow) => { const { change, lines } = auditLines(row.detail), target = auditTarget(row.kind, row.detail, names); return <dl className={s.detailList}>
    <div><dt>시각</dt><dd>{exactKst(row.occurred_at)}</dd></div>
    {change && <div data-audit-change><dt>변경 전 → 후</dt><dd>{change.before} → {change.after}</dd></div>}
    {lines.map(({ name, value }) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    {!change && <div><dt>변경 전후</dt><dd>미수집 (이 기록에는 전후 값이 없습니다)</dd></div>}
    {row.order && <div><dt>주문</dt><dd>{row.order}</dd></div>}
    {live && target.href && <div><dt>관련 화면</dt><dd><Link href={target.href} prefetch={false}>열기</Link></dd></div>}</dl>; };
  const pill = (row: AuditListRow) => { const how = auditResult(row.kind, row.detail); return <Pill tone={resultTone[how]}>{auditResults[how]}</Pill>; };
  return <div className={s.studioBody}>
    <Toolbar path={path} range={range} keep={chosen} filters={<>
      <input type="hidden" name="sort" value={sort} />
      <Select label="작업 종류" name="group" value={group} all="작업 종류 전체" options={Object.entries(auditGroups).map(([key, one]) => [key, one.label])} />
      <label className={s.toolbarSelect}><span>세부 작업</span><select name="kind" defaultValue={kind}><option value="">세부 작업 전체</option>
        {(Object.keys(auditGroups) as AuditGroup[]).filter((key) => !group || key === group || key === (kind && auditGroup(kind))).map((key) => <optgroup key={key} label={auditGroups[key].label}>{kindsOf(key).map((value) => <option key={value} value={value}>{auditLabel(value)}</option>)}</optgroup>)}</select></label>
      <Select label="처리 결과" name="result" value={result} all="결과 전체" options={Object.entries(auditResults)} />
      <label className={s.toolbarSelect}><span>대상 상품</span><input type="search" name="q" defaultValue={q} placeholder="상품 이름이나 주소 이름" maxLength={80} /></label></>} />
    <p className={s.footnote}>읽기 전용입니다. 기록은 고치거나 지울 수 없습니다. 계정은 번호 앞부분만, 이메일과 전화번호는 가려서 표시합니다.{(group || kind || result || q) && <> <Link href={href(path, rangeQuery(range))}>조건 지우기</Link></>}</p>
    {unnamed && <p className={s.note} role="status">상품 이름을 읽지 못해 주소 이름으로 표시합니다.</p>}
    {!list.ok ? <LoadError what="감사 기록" code={list.code} /> : list.total === 0 ? <Empty>조건에 맞는 기록이 없습니다.</Empty> : <>
      <div className={s.scroll}><table className={`${s.table} ${s.auditTable}`}>
        <thead><tr><SortHeader label="시각" list="audit" asc="occurred_asc" desc="occurred_desc" current={sort} path={path} params={filters} />
          <th scope="col">작업</th><th scope="col">대상</th><th scope="col">결과</th><th scope="col">작업자</th><th scope="col">내용</th></tr></thead>
        <tbody>{auditBundles(list.rows).map((run) => {
          const [row] = run, many = run.length > 1, target = auditTarget(row.kind, row.detail, names).text, results = new Set(run.map((one) => auditResult(one.kind, one.detail)));
          return <tr key={row.id} data-audit-kind={row.kind} data-audit-bundle={many ? run.length : undefined}>
            <td><Time at={row.occurred_at} /></td><td>{auditLabel(row.kind)}{many && ` ${run.length}건`}</td>
            <td className={s.auditTarget}>{many ? '여러 대상' : target || '—'}</td><td>{results.size > 1 ? '아래 내용 참고' : pill(row)}</td><td>{auditWho(row.actor, me)}</td>
            <td>{many ? <details className={s.rowAction}><summary>{run.length}건 보기</summary>{run.map((one) => <div key={one.id}><strong>{auditTarget(one.kind, one.detail, names).text || auditLabel(one.kind)}</strong> {results.size > 1 && pill(one)}{detail(one)}</div>)}</details>
              : <details className={s.rowAction}><summary>자세히</summary>{detail(row)}</details>}</td>
          </tr>;
        })}</tbody>
      </table></div>
      <Pager path={path} params={{ ...filters, sort }} page={list.page} total={list.total} />
    </>}
    <details data-audit-missing><summary>기록하지 않는 일 (미수집)</summary><ul className={s.plainList}>{notRecorded.map((line) => <li key={line}>{line}</li>)}</ul>
      <p className={s.meta}>목록에 없다고 해서 일어나지 않은 것은 아닙니다. 대부분의 기록은 작업이 끝날 때 함께 저장되므로 ‘성공’입니다. 같은 사람이 같은 작업을 몇 초 사이에 세 번 이상 하면 한 줄로 묶습니다.</p></details>
  </div>;
}

// ---------------------------------------------------------------------------------------------
// 설정 · 보안
type Factor = { id: string; label: string; approved_at: string };
export type Replacement = { id: string; stage: 'verified' | 'revoked' | 'removed'; retained: string; target: string; expires_at: string; this_session: boolean; can_enroll: boolean };

export function SecurityView({ factors, enrollOpen, enrollUntil, renamed, rename, addHref, replacement, revoked = [], replace, retry, cancel, removeRevoked, replaceHref, replaceTarget, spare, spareDone, beginSpare, cancelSpare, session }: {
  factors: Factor[]; enrollOpen: boolean; enrollUntil?: string | null; renamed: boolean; rename?: (id: string) => Action; addHref: string;
  replacement?: Replacement | null; revoked?: { id: string; label: string; revoked_at: string }[];
  replace?: (id: string) => Action; retry?: (id: string) => Action; cancel?: (id: string) => Action; removeRevoked?: (id: string) => Action;
  replaceHref: string; replaceTarget?: string;
  spare?: { id: string; expires_at: string; can_enroll: boolean } | null; spareDone?: string; beginSpare?: Action; cancelSpare?: (id: string) => Action;
  /** What is known of this sign-in, and the last entries of the log about signing in. */ session?: ReactNode;
}) {
  const canAdd = enrollOpen && factors.length < 2;
  const label = (id: string) => factors.find((factor) => factor.id === id)?.label ?? `인증 앱 ${short(id)}`;
  return <div className={s.studioBody}>
    <section className={s.studioSection} aria-labelledby="factors-title">
      <h2 id="factors-title" className={s.sectionTitle}>인증 앱</h2>
      <p className={s.meta}>2단계 인증에서 고르는 이름입니다. 이름만 바뀌고 인증 앱 등록과 코드는 그대로입니다.</p>
      <p data-factor-count={factors.length}>등록된 인증 앱 <strong>{factors.length}개</strong> / 최대 2개 · 예비 인증 앱 {factors.length > 1 ? '있음' : '없음'}</p>
      {spareDone === 'added' && factors.length === 2 && <p className={s.note} role="status">예비 인증 앱을 추가했습니다. 등록 기간은 바로 닫혔습니다. 원래 쓰던 인증 앱도 그대로 쓸 수 있습니다.</p>}
      {spareDone === 'cancelled' && !spare && <p className={s.note} role="status">예비 인증 앱 추가를 취소했습니다. 쓰던 인증 앱은 그대로입니다.</p>}
      {renamed && <p className={s.meta} role="status">인증 앱 이름을 바꿨습니다.</p>}
      {factors.length === 0 && <Empty>승인된 인증 앱이 없습니다.</Empty>}
      {factors.map((factor) => <article className={s.card} key={factor.id} data-factor-id={factor.id}>
        <div className={s.row}><h3>{factor.label}</h3><span className={s.meta}>정상 등록 · <Time at={factor.approved_at} /> · ID {short(factor.id)}</span></div>
        <form action={rename?.(factor.id)} className={s.inline}>
          <TextInput name="label" label="새 이름" aria-label={`${factor.label}의 새 이름`} defaultValue={factor.label} required maxLength={LABEL_MAX}
            autoComplete="off" maw={320} w="100%" disabled={!rename} />
          <PendingButton variant="default" size="xs" style={{ alignSelf: 'flex-end' }} disabled={!rename}>이름 저장</PendingButton>
        </form>
        {/* Replacement: only when two are approved and none is in progress; the other factor is kept and verifies the change. */}
        {factors.length === 2 && !replacement && <details className={s.replace} open={replaceTarget === factor.id || undefined}>
          <summary>이 인증 앱 교체</summary>
          <form action={replace?.(factor.id)} className={s.stack}>
            <p className={s.meta}><strong>{label(factors.find((other) => other.id !== factor.id)!.id)}</strong>은(는) 그대로 유지되고 계속 쓸 수 있습니다.
              그 앱의 현재 코드로 본인임을 확인하면 <strong>{factor.label}</strong>의 운영 화면 승인이 바로 해제되고 인증 서버에서도 제거됩니다.
              이어서 15분 안에 새 인증 앱 하나를 등록할 수 있습니다.</p>
            <TextInput name="code" label={`유지할 인증 앱(${label(factors.find((other) => other.id !== factor.id)!.id)})의 6자리 코드`} inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required maw={260} disabled={!replace} />
            <div><PendingButton size="xs" color="red" variant="light" disabled={!replace}>확인하고 교체 시작</PendingButton></div>
            {!replace && <p className={s.meta}>{disabledNote}</p>}
          </form>
        </details>}
      </article>)}
      {replacement && <ReplacementPanel replacement={replacement} label={label} retry={retry} cancel={cancel} replaceHref={replaceHref} />}
      {enrollOpen && !replacement && (canAdd
        ? <p className={s.meta}>인증 앱 등록 기간이 열려 있습니다{enrollUntil ? ` (${seoul(enrollUntil)} KST까지)` : ''}. <Link href={addHref}>예비 인증 앱 추가</Link></p>
        : <p className={s.meta}>인증 앱 등록 기간이 열려 있지만, 이미 최대 2개가 등록되어 있습니다.</p>)}
      {factors.length === 1 && !replacement && !enrollOpen && (spare ? <section className={s.replacePanel} aria-labelledby="spare-title" data-spare="open">
        <h3 id="spare-title">예비 인증 앱 등록 기간</h3>
        {spare.can_enroll ? <p><Link href={addHref} className={s.primaryLink}>예비 인증 앱 등록하기</Link> <span className={s.meta}>{seoul(spare.expires_at)} KST까지 · 한 개만 등록할 수 있습니다</span></p>
          : <p className={s.meta}>등록을 시작한 로그인 화면에서만 이어서 할 수 있습니다. 여기서 다시 하려면 먼저 취소해 주세요.</p>}
        <form action={cancelSpare?.(spare.id)}><PendingButton size="xs" variant="default" disabled={!cancelSpare}>추가 취소</PendingButton></form>
      </section> : <details className={s.replace} open={spareDone === '1' || undefined} data-spare="closed">
        <summary>예비 인증 앱 추가</summary>
        <form action={beginSpare} className={s.stack}>
          <p className={s.meta}>지금 쓰는 인증 앱의 코드로 본인임을 확인하면 10분 동안 새 인증 앱 하나를 등록할 수 있습니다. 이 로그인 화면에서만 되고, 등록하면 기간이 바로 닫힙니다.
            <strong> {factors[0].label}</strong>은(는) 그대로 유지됩니다. 예비 앱은 다른 기기에 두세요.</p>
          <TextInput name="code" label={`지금 쓰는 인증 앱(${factors[0].label})의 6자리 코드`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required maw={260} disabled={!beginSpare} />
          <div><PendingButton size="xs" disabled={!beginSpare}>확인하고 추가 시작</PendingButton></div>
          {!beginSpare && <p className={s.meta}>{disabledNote}</p>}
        </form>
      </details>)}
    </section>
    {revoked.length > 0 && <section className={s.studioSection} aria-labelledby="revoked-title">
      <h2 id="revoked-title" className={s.sectionTitle}>승인 해제됐지만 인증 서버에 남은 인증 앱</h2>
      <p className={s.meta}>운영 화면에는 들어올 수 없습니다. 인증 서버에서도 제거해 정리하세요.</p>
      {revoked.map((factor) => <article className={s.card} key={factor.id}>
        <div className={s.row}><h3>{factor.label}</h3><span className={s.meta}>승인 해제 <Time at={factor.revoked_at} /> · ID {short(factor.id)}</span></div>
        <form action={removeRevoked?.(factor.id)}><PendingButton size="xs" variant="default" disabled={!removeRevoked}>인증 서버에서 제거</PendingButton></form>
      </article>)}
    </section>}
    {session}
    <aside className={s.notice} aria-labelledby="phone-note">
      <h2 id="phone-note" className={s.sectionTitle}>휴대폰 앱에서 지우면?</h2>
      <p>인증 앱(휴대폰)에서 항목을 지워도 이 계정의 인증 서버 등록은 그대로 남습니다. 교체하거나 정리할 때는 이 화면의 <strong>이 인증 앱 교체</strong>를 쓰세요.
        기기를 바꾸기 전에는 새 기기를 예비 인증 앱으로 먼저 추가한 뒤 이전 기기를 정리하세요. 휴대폰을 잃어버렸다면 남은 인증 앱으로 교체하고, 둘 다 잃어버렸다면 운영 문서(docs/ADMIN.md)의 복구 절차를 따르세요.</p>
    </aside>
  </div>;
}

function ReplacementPanel({ replacement, label, retry, cancel, replaceHref }: {
  replacement: Replacement; label: (id: string) => string; retry?: (id: string) => Action; cancel?: (id: string) => Action; replaceHref: string;
}) {
  const steps = [
    { done: true, text: `${label(replacement.retained)} 코드로 본인 확인` },
    { done: replacement.stage !== 'verified', text: '이전 인증 앱 운영 승인 해제' },
    { done: replacement.stage === 'removed', text: '인증 서버에서 이전 인증 앱 제거' },
    { done: false, text: '새 인증 앱 등록 (한 개)' },
  ];
  return <section className={s.replacePanel} aria-labelledby="replace-title" role="region">
    <h3 id="replace-title">인증 앱 교체 진행 중</h3>
    <ol className={s.steps}>{steps.map((step) => <li key={step.text} data-done={step.done ? 'true' : undefined}>
      <span aria-hidden="true">{step.done ? '✓' : '○'}</span> {step.text}<span className={s.srOnly}>{step.done ? ' (완료)' : ' (남음)'}</span></li>)}</ol>
    {replacement.stage === 'removed' && (replacement.can_enroll
      ? <p><Link href={replaceHref} className={s.primaryLink}>새 인증 앱 등록하기</Link> <span className={s.meta}>{seoul(replacement.expires_at)} KST까지 · 한 번만 쓸 수 있습니다</span></p>
      : <p className={s.meta}>{replacement.this_session ? '등록 허용 시간이 지났습니다.' : '교체를 시작한 로그인 세션에서만 새 인증 앱을 등록할 수 있습니다.'} 취소한 뒤 등록 기간을 열어 추가하세요.</p>)}
    {replacement.stage !== 'removed' && <p className={s.meta}>{replacement.stage === 'revoked'
      ? '이전 인증 앱의 운영 승인은 해제되었지만 인증 서버에서 아직 제거하지 못했습니다. 다시 시도해 주세요.'
      : '이전 인증 앱 승인 해제가 끝나지 않았습니다. 계속 진행해 주세요.'}</p>}
    <div className={s.inline}>
      {replacement.stage !== 'removed' && <form action={retry?.(replacement.id)}><PendingButton size="xs" disabled={!retry}>{replacement.stage === 'revoked' ? '제거 다시 시도' : '계속 진행'}</PendingButton></form>}
      <form action={cancel?.(replacement.id)}><PendingButton size="xs" variant="default" disabled={!cancel}>교체 취소</PendingButton></form>
    </div>
    <p className={s.footnote}>취소해도 이미 승인 해제된 인증 앱은 다시 승인되지 않습니다. {label(replacement.retained)}은(는) 그대로 쓸 수 있습니다.</p>
  </section>;
}
