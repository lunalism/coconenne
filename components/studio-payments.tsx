import Link from 'next/link';
import type { ReactNode } from 'react';
import { PendingButton } from '@/components/pending-button';
import { DayColumns } from '@/components/studio-charts';
import { Stat, StatGroup } from '@/components/studio-views';
import { exactKst } from '@/lib/admin/list';
import { count, plain } from '@/lib/admin/metrics';
import { adjustmentLabel, environmentLabel, methodLabel, moneyIn, partialLimit, paymentFilters, paymentState, type CardPaymentRow, type CardPayments, type CardSettings, type PaymentEnvironment, type PaymentFilter, type Sales, type Tone } from '@/lib/admin/payments';
import { rangeQuery, type StudioRange } from '@/lib/admin/range';
import { won } from '@/lib/catalog';
import { colourLabel } from '@/lib/commerce/diary';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

// Studio → 결제, 매출, 설정 → 카드·간편결제, and the card part of one order (migration 23). Renders what it is given and
// authorizes nothing. Every figure says where it comes from: counted here, reported by the provider, or not known.

type Action = (form: FormData) => Promise<void>;
type Result<T> = { ok: true; data: T } | { ok: false; code: string };
const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={s.pill} data-tone={tone}>{children}</span>;
const link = (path: string, params: Record<string, string | undefined>) => { const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString(); return query ? `${path}?${query}` : path; };
const Missing = ({ what, code }: { what: string; code: string }) => <p className={s.loadError} role="alert">{what}을 불러오지 못했습니다 (오류 코드 <code>{code}</code>). 마이그레이션 23이 적용되었는지 확인해 주세요. 계좌이체 주문에는 영향이 없습니다.</p>;
const Environments = ({ path, now, params = {} }: { path: string; now: PaymentEnvironment; params?: Record<string, string | undefined> }) => <nav className={s.refundTabs} aria-label="결제 환경">{(['live', 'sandbox'] as const).map((key) =>
  <Link key={key} href={link(path, { ...params, env: key === 'sandbox' ? key : undefined })} aria-current={now === key ? 'true' : undefined}>{environmentLabel[key]}</Link>)}</nav>;
const saved: Record<string, string> = { card_events: '처리하지 못한 결제 알림을 다시 처리했습니다.', card_checked: '결제사에 확인한 최신 상태를 반영했습니다.', card_partial_sent: '부분 환불을 결제사에 요청했습니다. 결제사가 처리하면 상태가 바뀝니다.', card_refund_sent: '환불을 결제사에 요청했습니다. 결제사가 처리하면 ‘환불 완료’로 바뀝니다.' };

export function PaymentsView({ result, base, environment, filter, page, pageSize, saved: done, orderHref, csvHref, process }: { result: Result<CardPayments>; base: string; environment: PaymentEnvironment; filter: PaymentFilter; page: number; pageSize: number;
  saved?: string; orderHref: (id: string) => string; csvHref?: string; process?: Action }) {
  if (!result.ok) return <div className={s.studioBody}><Missing what="카드 결제" code={result.code} /></div>;
  const { data } = result, path = `${base}/payments`, env = environment === 'sandbox' ? 'sandbox' : undefined, total = data.counts[filter] ?? 0, last = Math.max(1, Math.ceil(total / pageSize));
  return <div className={s.studioBody} data-payments={environment}>
    {done && saved[done] && <p className={s.note} role="status">{saved[done]}</p>}
    <Environments path={path} now={environment} />
    <p className={s.meta}>{environment === 'sandbox' ? '시험 결제입니다. 실제 돈이 오가지 않으며 매출에 더하지 않습니다.' : '카드·간편결제로 실제 청구된 결제입니다. 계좌이체는 주문·입금에서 확인합니다.'} 이 환경의 결제는 지금 {data.enabled ? '켜져' : '꺼져'} 있습니다.</p>
    <nav className={s.refundTabs} aria-label="결제 상태">{(Object.keys(paymentFilters) as PaymentFilter[]).map((key) => <Link key={key} href={link(path, { env, state: key === 'all' ? undefined : key })} aria-current={filter === key ? 'true' : undefined}>
      {paymentFilters[key]} <span className={s.num}>{count(data.counts[key] ?? 0)}</span></Link>)}</nav>
    {data.rows.length === 0 ? <p className={s.empty}>{filter === 'all' ? '아직 카드 결제가 없습니다.' : '조건에 맞는 결제가 없습니다.'}</p>
      : <div className={s.scroll}><table className={s.table}><caption className={s.srOnly}>카드 결제 목록</caption><thead><tr><th scope="col">주문</th><th scope="col">상태</th><th scope="col">수단</th><th scope="col" className={s.num}>결제 금액</th><th scope="col" className={s.num}>환불</th><th scope="col">결제 시각</th></tr></thead>
        <tbody>{data.rows.map((row) => { const state = paymentState(row); return <tr key={row.id} data-payment={row.id}>
          <th scope="row"><Link href={`${orderHref(row.order_id)}#card`} className={s.mono}>{row.order_number}</Link><br /><span className={s.meta}>{row.title}</span></th>
          <td><Pill tone={state.tone}>{state.label}</Pill></td><td>{methodLabel(row.method)}</td>
          <td className={s.num}>{row.charged_total !== null && row.charged_currency ? moneyIn(row.charged_total, row.charged_currency) : won(row.amount_krw)}</td>
          <td className={s.num}>{row.refunded ? won(row.refunded) : '—'}</td><td>{row.completed_at ? exactKst(row.completed_at) : '—'}</td></tr>; })}</tbody></table></div>}
    {total > pageSize && <nav className={s.pager} aria-label="결제 목록 페이지"><span className={s.meta}>총 {count(total)} · {page}/{last}쪽</span><span className={s.pagerLinks}>
      {page > 1 ? <Link href={link(path, { env, state: filter === 'all' ? undefined : filter, page: page > 2 ? String(page - 1) : undefined })}>이전</Link> : <span aria-disabled="true">이전</span>}
      {page < last ? <Link href={link(path, { env, state: filter === 'all' ? undefined : filter, page: String(page + 1) })}>다음</Link> : <span aria-disabled="true">다음</span>}</span></nav>}
    {csvHref && data.rows.length > 0 && <p><a href={csvHref} download>이 목록을 CSV로 받기</a> <span className={s.meta}>고객 이름과 이메일은 들어가지 않습니다.</span></p>}
    <section className={s.studioSection} aria-labelledby="events-title" data-card-events={data.events.open}><h2 id="events-title" className={s.sectionTitle}>결제사 알림</h2>
      <p>{data.events.total === 0 ? '받은 알림이 없습니다.' : <>모두 {count(data.events.total)} · {data.events.open ? <strong>처리하지 못한 알림 {count(data.events.open)}</strong> : '모두 처리됨'} <span className={s.meta}>마지막 {data.events.last_at && exactKst(data.events.last_at)}</span></>}</p>
      {data.events.open > 0 && <form action={process}><PendingButton size="sm" variant="default" disabled={!process} pendingLabel="처리 중…">처리하지 못한 알림 다시 처리</PendingButton></form>}
      {data.events.rows.length > 0 && <details open={data.events.open > 0}><summary>최근 알림 {data.events.rows.length}건</summary><ul className={s.plainList}>{data.events.rows.map((event) => <li key={event.event_id}>
        <Pill tone={event.processed_at ? 'ok' : 'warn'}>{event.processed_at ? '처리됨' : '대기'}</Pill> <span className={s.mono}>{event.type}</span> <span className={s.meta}>{exactKst(event.received_at)}{event.deliveries > 1 && ` · ${event.deliveries}번 받음`}{event.error && ` · ${event.error}`}</span></li>)}</ul></details>}
    </section>
  </div>;
}

/** The card part of one order: what the provider reported, and the two things an operator can do. */
export function CardOrderPanel({ rows, saved: done, check, partial }: { rows: CardPaymentRow[]; saved?: string; check?: (transaction: string) => Action; partial?: Action }) {
  return <section id="card" aria-labelledby="card-title" className={s.studioSection} data-card-panel>
    <h2 id="card-title" className={s.sectionTitle}>카드·간편결제</h2>
    {done && done !== 'card_refund_sent' && saved[done] && <p className={s.note} role="status">{saved[done]}</p>}
    {rows.length === 0 && <p>고객이 아직 결제 창을 열지 않았습니다.</p>}
    {rows.map((row) => { const state = paymentState(row), limit = partialLimit(row); return <div key={row.id} className={`${s.card} ${s.stack}`}>
      <dl className={s.orderFacts}>
        <div><dt>상태</dt><dd><Pill tone={state.tone}>{state.label}</Pill> {row.environment === 'sandbox' && <Pill tone="info">시험 결제</Pill>}</dd></div>
        <div><dt>거래 번호</dt><dd className={s.mono}>{row.id}</dd></div>
        <div><dt>결제 금액</dt><dd>{row.charged_total !== null && row.charged_currency ? <>{moneyIn(row.charged_total, row.charged_currency)}{row.charged_tax !== null && <span className={s.meta}> · 세금 {moneyIn(row.charged_tax, row.charged_currency)} 포함</span>}</> : `아직 결제되지 않음 (주문 ${won(row.amount_krw)})`}</dd></div>
        <div><dt>결제 수단</dt><dd>{methodLabel(row.method)}</dd></div>
        <div><dt>결제 완료</dt><dd>{row.completed_at ? exactKst(row.completed_at) : '—'}</dd></div>
        <div><dt>수수료 · 정산액</dt><dd>{row.payout_currency && row.fee !== null && row.earnings !== null ? <>{moneyIn(row.fee, row.payout_currency)} · {moneyIn(row.earnings, row.payout_currency)} <span className={s.meta}>결제사가 알려준 값</span></> : '결제사가 아직 알려주지 않음'}</dd></div>
        {row.last_error && row.status !== 'completed' && <div><dt>마지막 실패</dt><dd className={s.mono}>{row.last_error}</dd></div>}
        {row.adjustments.length > 0 && <div><dt>환불·이의</dt><dd><ul className={s.plainList}>{row.adjustments.map((item) => <li key={item.id}>{adjustmentLabel(item.action, item.status)} · {moneyIn(item.total, item.currency)} <span className={s.meta}>{exactKst(item.provider_updated_at)}</span></li>)}</ul></dd></div>}
      </dl>
      {row.problem === 'mismatch' && <p className={s.note} role="alert">결제된 금액이나 상품이 주문과 달라 파일을 지급하지 않았습니다. 결제사 화면에서 내용을 확인하고 환불해 주세요.</p>}
      {row.problem === 'order_closed' && <p className={s.note} role="alert">취소되었거나 이미 다른 방법으로 산 주문에 결제가 들어왔습니다. 결제사 화면에서 전액 환불해 주세요.</p>}
      <form action={check?.(row.id)}><PendingButton size="sm" variant="default" disabled={!check} pendingLabel="확인하는 중…">결제사에서 상태 다시 확인</PendingButton></form>
      {limit > 0 && <details className={s.refundOpsForm}><summary>일부만 환불하기</summary><form action={partial} className={s.refundOpsForm} data-card-partial>
        <p className={s.meta}>고객은 파일을 계속 쓸 수 있습니다. 전액을 돌려줄 때는 이 양식 대신 환불 요청을 사용하세요.</p>
        <label className={s.refundOps}><span>환불할 금액 (원, 최대 {plain(limit)})</span><input name="amount" required inputMode="numeric" autoComplete="off" /></label>
        <label className={s.agree}><input type="checkbox" name="confirmed" required disabled={!partial} /> 이 금액을 고객의 결제 수단으로 돌려보냅니다. 보낸 뒤에는 취소할 수 없습니다</label>
        <div><PendingButton size="sm" variant="default" disabled={!partial} pendingLabel="보내는 중…">부분 환불 보내기</PendingButton></div></form></details>}
    </div>; })}
  </section>;
}

export function SalesView({ result, base, range, environment }: { result: Result<Sales>; base: string; range: StudioRange; environment: PaymentEnvironment }) {
  const path = `${base}/sales`, env = environment === 'sandbox' ? 'sandbox' : undefined;
  const picker = <><Environments path={path} now={environment} params={rangeQuery(range)} />
    <nav className={s.refundTabs} aria-label="기간">{(['7d', '30d'] as const).map((key) => <Link key={key} href={link(path, { range: key, env })} aria-current={range.key === key ? 'true' : undefined}>{key === '7d' ? '최근 7일' : '최근 30일'}</Link>)}</nav>
    <form action={path} className={s.refundFilters} aria-label="기간 직접 고르기">{env && <input type="hidden" name="env" value={env} />}<label className={s.refundOps}><span>시작일</span><input type="date" name="from" required defaultValue={range.from} /></label>
      <label className={s.refundOps}><span>끝일</span><input type="date" name="to" required defaultValue={range.to} /></label><PendingButton size="sm" variant="default" pendingLabel="불러오는 중…">적용</PendingButton></form>
    {range.invalid && <p className={s.meta} role="status">기간을 읽지 못해 최근 30일을 보여 줍니다.</p>}</>;
  if (!result.ok) return <div className={s.studioBody}>{picker}<Missing what="매출" code={result.code} /></div>;
  const d = result.data, net = d.gross - d.refunds - d.disputes;
  return <div className={s.studioBody} data-sales={environment}>{picker}
    {environment === 'sandbox' && <p className={s.note} role="note">시험 결제만 모은 화면입니다. 실제 매출이 아닙니다.</p>}
    {d.undelivered > 0 && <p className={s.note} role="alert">결제되었지만 지급을 확인해야 하는 주문이 {count(d.undelivered)} 있습니다. <Link href={link(`${base}/payments`, { env, state: 'undelivered' })}>확인하기</Link></p>}
    <StatGroup label="기간 매출">{[
      <Stat key="gross" primary label="총 결제액" scope="선택 기간" value={won(d.gross)} detail={`결제 ${count(d.orders)}`} />,
      <Stat key="refunds" label="환불" scope="선택 기간" value={won(d.refunds)} detail={`주문 ${count(d.refund_orders)}${d.disputes ? ` · 이의 제기 ${won(d.disputes)}` : ''}`} />,
      <Stat key="net" label="환불 뺀 금액" scope="선택 기간" value={won(net)} detail="이 화면에서 계산 · 수수료 빼기 전" />,
      <Stat key="average" label="평균 결제액" scope="선택 기간" value={d.average === null ? '—' : won(d.average)} />]}</StatGroup>
    <StatGroup label="최근 매출">{[<Stat key="today" label="오늘" scope="한국 시간" value={won(d.today)} />, <Stat key="month" label="이번 달" scope="한국 시간" value={won(d.month)} />]}</StatGroup>
    <DayColumns id="sales-days" title="일별 총 결제액" unit="원 · 환불을 빼기 전" format={won} empty="선택 기간에 확인된 결제가 없습니다." points={d.days.map((day) => ({ day: day.day, value: day.bank_transfer + day.card }))} />
    <section className={s.studioSection} aria-labelledby="sales-methods"><h2 id="sales-methods" className={s.sectionTitle}>결제 방법별</h2>
      {d.methods.length === 0 ? <p className={s.empty}>결제가 없습니다.</p> : <dl className={s.orderFacts}>{d.methods.map((m) => <div key={m.method}><dt>{m.method === 'card' ? '카드·간편결제' : '계좌이체'}</dt><dd>{won(m.gross)} · {count(m.orders)}</dd></div>)}</dl>}</section>
    <section className={s.studioSection} aria-labelledby="sales-products"><h2 id="sales-products" className={s.sectionTitle}>상품별</h2>
      {d.products.length === 0 ? <p className={s.empty}>결제가 없습니다.</p> : <div className={s.scroll}><table className={s.table}><caption className={s.srOnly}>상품별 매출</caption><thead><tr><th scope="col">상품</th><th scope="col" className={s.num}>결제</th><th scope="col" className={s.num}>금액</th><th scope="col" className={s.num}>환불</th></tr></thead>
        <tbody>{d.products.map((p) => <tr key={`${p.title}|${p.colour}`}><th scope="row">{p.title}{p.colour && !p.title.includes(colourLabel(p.colour)) && ` · ${colourLabel(p.colour)}`}</th><td className={s.num}>{count(p.orders)}</td><td className={s.num}>{won(p.gross)}</td><td className={s.num}>{p.refunded ? won(p.refunded) : '—'}</td></tr>)}</tbody></table></div>}</section>
    <section className={s.studioSection} aria-labelledby="sales-provider" data-provider-figures><h2 id="sales-provider" className={s.sectionTitle}>카드 결제의 세금·수수료·정산</h2>
      <p className={s.meta}>결제사가 거래마다 알려준 값을 더한 것입니다. 정산 통화가 다르면 합치거나 환산하지 않습니다. 실제 입금액은 결제사의 정산서에서 확인하세요.</p>
      <dl className={s.orderFacts}><div><dt>결제에 포함된 세금</dt><dd>{won(d.provider.tax)}</dd></div>
        {d.provider.payout.map((p) => <div key={p.currency}><dt>{p.currency} 정산</dt><dd>수수료 {moneyIn(p.fee, p.currency)} · 정산액 {moneyIn(p.earnings, p.currency)} <span className={s.meta}>{count(p.payments)} · 환불 반영 전</span></dd></div>)}
        {d.provider.without_figures > 0 && <div><dt>아직 모르는 결제</dt><dd>{count(d.provider.without_figures)} <span className={s.meta}>수수료를 추정해 넣지 않습니다</span></dd></div>}</dl></section>
    <p className={s.footnote}>계좌이체는 운영자가 입금을 확인한 날, 카드는 결제사가 결제를 완료한 날, 환불은 돈을 돌려보낸 날에 셉니다. 날짜는 한국 시간입니다.</p>
  </div>;
}

export function PaymentSettingsView({ result, deployment, settings, saved: done, webhookUrl, saveProduct, saveDays }: { result: Result<CardSettings>; deployment: { on: boolean; text: string | null }; settings: { name: string; set: boolean }[]; saved?: string; webhookUrl: string | null;
  saveProduct?: (category: string) => Action; saveDays?: Action }) {
  if (!result.ok) return <div className={s.studioBody}><Missing what="카드 결제 설정" code={result.code} /></div>;
  const d = result.data;
  const row = (label: string, ok: boolean, text: string) => <li><Pill tone={ok ? 'ok' : 'muted'}>{ok ? '켜짐' : '꺼짐'}</Pill> <strong>{label}</strong> <span className={s.meta}>{text}</span></li>;
  return <div className={s.studioBody} data-payment-settings>
    {done === 'product' && <p className={s.note} role="status">결제사 상품 연결을 저장했습니다.</p>}{done === 'days' && <p className={s.note} role="status">환불 기간을 저장했습니다. 이미 결제한 주문의 기간은 바뀌지 않습니다.</p>}
    <section className={s.studioSection} aria-labelledby="card-switches"><h2 id="card-switches" className={s.sectionTitle}>지금 상태</h2><ul className={s.plainList}>
      {row('이 사이트의 시험 결제', deployment.on, deployment.text ?? '설정이 모두 갖춰졌습니다.')}{row('데이터베이스의 시험 결제 스위치', d.sandbox, d.sandbox ? '' : '꺼져 있으면 사이트 설정과 관계없이 결제할 수 없습니다.')}
      {row('실제 결제', false, d.live ? '데이터베이스 스위치가 켜져 있지만 이번 버전은 실제 결제를 지원하지 않습니다.' : '이번 버전에서는 켤 수 없습니다.')}</ul>
      <p className={s.meta}>두 스위치가 모두 켜져야 고객에게 카드 결제가 보입니다.</p></section>
    <section className={s.studioSection} aria-labelledby="card-env"><h2 id="card-env" className={s.sectionTitle}>서버 설정</h2><p className={s.meta}>값은 보여 주지 않고 있는지만 확인합니다. 키는 이 화면에 입력할 수 없습니다.</p>
      <ul className={s.plainList}>{settings.map((item) => <li key={item.name}><Pill tone={item.set ? 'ok' : 'warn'}>{item.set ? '있음' : '없음'}</Pill> <code>{item.name}</code></li>)}</ul>
      {webhookUrl && <p>결제사에 등록할 알림 주소: <code>{webhookUrl}</code></p>}</section>
    <section className={s.studioSection} aria-labelledby="card-products"><h2 id="card-products" className={s.sectionTitle}>결제사 상품 연결</h2>
      <p className={s.meta}>상품 하나하나가 아니라 분류마다 결제사 상품 하나를 연결합니다. 가격은 주문할 때 사이트의 가격으로 정해지므로 결제사에 따로 등록하지 않습니다. 연결하지 않은 분류는 계좌이체만 받습니다.</p>
      {d.products.map((p) => <form key={p.category} action={saveProduct?.(p.category)} className={`${s.card} ${s.refundOpsForm}`} data-card-product={p.category}>
        <p><strong>{p.name}</strong> <span className={s.meta}>공개 상품 {count(p.count)}{p.prices.length > 0 && ` · ${p.prices.map(won).join(', ')}`}</span></p>
        <label className={s.refundOps}><span>시험 환경 상품 번호 (pro_로 시작)</span><input name="product" defaultValue={p.sandbox ?? ''} pattern="pro_[a-z0-9]{26}" autoComplete="off" spellCheck={false} /></label>
        <div><PendingButton size="sm" variant="default" disabled={!saveProduct} pendingLabel="저장 중…">{`${p.name} 저장`}</PendingButton></div></form>)}</section>
    <section className={s.studioSection} aria-labelledby="card-days"><h2 id="card-days" className={s.sectionTitle}>단순 변심 환불 기간</h2>
      <form action={saveDays} className={`${s.card} ${s.refundOpsForm}`}><p className={s.meta}>카드로 결제한 고객이 파일을 받은 뒤에도 단순 변심으로 환불받을 수 있는 기간입니다. 결제사 정책에 따라 7일보다 짧게 할 수 없습니다. 환불 정책의 문구와 같아야 합니다.</p>
        <label className={s.refundOps}><span>결제일부터 (일)</span><input type="number" name="days" min={7} max={90} required defaultValue={d.refund_days} /></label>
        <div><PendingButton size="sm" variant="default" disabled={!saveDays} pendingLabel="저장 중…">기간 저장</PendingButton></div></form></section>
  </div>;
}
