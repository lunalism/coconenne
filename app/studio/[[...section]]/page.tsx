import { Button, TextInput } from '@mantine/core';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { confirmPayment, renameFactor, setProductStatus, verifyAsset } from '@/app/studio/actions';
import { LABEL_MAX } from '@/lib/admin/labels';
import { studioMfaPath, studioPath, studioSections } from '@/lib/admin/paths';
import { auditLabel, auditKinds } from '@/lib/admin/audit';
import { Intro } from '@/components/storefront';
import { SignOut } from '@/components/sign-out';
import { requireAdmin } from '@/lib/auth/session';
import { seoul, won } from '@/lib/catalog';
import { errorMessage } from '@/lib/commerce/errors';
import { attemptStateLabel } from '@/lib/commerce/labels';
import type { AttemptRow, ConsentRecordRow, OrderRow, ProductRow } from '@/lib/commerce/types';
import { orderStatus } from '@/lib/labels';
import s from '@/app/site.module.css';

const productStatus = { draft: '준비 중', published: '공개', archived: '보관' };

// Verifying a large private PDF streams it through SHA-256 inside this route's
// server action; keep it well inside Vercel's duration limit (Hobby max 300 s).
export const maxDuration = 300;

type Verification = { asset_version_id: string; ok: boolean; checked_at: string };
type AuditRow = { id: number; occurred_at: string; kind: string; actor: string | null; order_id: string | null; detail: Record<string, unknown> };
const short = (id: unknown) => (typeof id === 'string' && id.length >= 8 ? `${id.slice(0, 8)}…` : '—');

export default async function Admin({ params, searchParams }: {
  params: Promise<{ section?: string[] }>; searchParams: Promise<{ error?: string; kind?: string; renamed?: string }>;
}) {
  const { section = [] } = await params;
  const active = studioSections.find((tab) => tab.key === (section[0] ?? ''));
  if (!active || section.length > 1) notFound();
  // Server-side gate: grant + aal2 session registered by this app (public.is_admin, in SQL).
  const { supabase, access } = await requireAdmin(studioPath(active.key));
  const query = await searchParams;
  const problem = errorMessage(query.error);
  const kind = auditKinds.includes(query.kind ?? '') ? query.kind! : '';

  const audit = active.key === 'audit'
    ? await (kind ? supabase.from('audit_events').select('id, occurred_at, kind, actor, order_id, detail').eq('kind', kind)
      : supabase.from('audit_events').select('id, occurred_at, kind, actor, order_id, detail'))
      .order('id', { ascending: false }).limit(200).overrideTypes<AuditRow[], { merge: false }>()
    : null;
  if (audit?.error) throw new Error(`Audit query failed: ${audit.error.message}`);
  const [orders, products, attempts, verifications] = await Promise.all([
    supabase.from('orders').select('*, consent_records(kind, document_id, recorded_at)').order('created_at', { ascending: false }).limit(200)
      .overrideTypes<(OrderRow & { consent_records: ConsentRecordRow[] })[], { merge: false }>(),
    supabase.from('products').select('id, slug, title, price_krw, status, current_asset_version_id').order('slug').overrideTypes<ProductRow[], { merge: false }>(),
    supabase.from('download_attempts').select('id, order_id, state, created_at, expires_at, received_at')
      .order('created_at', { ascending: false }).limit(200).overrideTypes<AttemptRow[], { merge: false }>(),
    supabase.from('asset_verifications').select('asset_version_id, ok, checked_at').order('id', { ascending: false }).limit(500)
      .overrideTypes<Verification[], { merge: false }>(),
  ]);
  const latestCheck = new Map<string, Verification>();
  for (const row of verifications.data ?? []) if (!latestCheck.has(row.asset_version_id)) latestCheck.set(row.asset_version_id, row);
  for (const result of [orders, products, attempts, verifications]) if (result.error) throw new Error(`Admin query failed: ${result.error.message}`);
  const orderRows = orders.data ?? [];
  const numbers = new Map(orderRows.map((row) => [row.id, row.order_number]));

  return <><Intro label="운영" title={`관리자 · ${active.name}`}>입금 확인은 실제 입금 내역과 대조한 뒤에만 진행하세요. 고객 알림 발송 기능은 아직 연결되지 않았습니다.</Intro>
    <nav className={s.adminNav} aria-label="운영 메뉴">{studioSections.map((tab) =>
      <Link key={tab.key} href={studioPath(tab.key)} aria-current={tab === active ? 'page' : undefined}>{tab.name}</Link>
    )}<SignOut size="xs" /></nav>
    {problem && <p className={s.note} role="alert">{problem}</p>}
    {!!access.unapproved_factors && <p className={s.note} role="alert">
      이 계정에 이 화면에서 승인하지 않은 인증 요소가 {access.unapproved_factors}개 있습니다. 직접 등록하지 않았다면 즉시 운영 설정에서 제거하세요. 해당 요소로는 운영 화면에 들어올 수 없습니다.
    </p>}
    {access.enroll_open && (access.approved_factors?.length ?? 0) < 2 && <p className={s.meta}>
      인증 앱 등록 기간이 열려 있습니다. <Link href={`${studioMfaPath}?add=1`}>예비 인증 앱 추가</Link>
    </p>}

    {active.key === '' && <div className={s.scroll}><table className={s.table}>
      <caption>최근 200건 기준 주문 상태</caption>
      <thead><tr><th scope="col">상태</th><th scope="col">주문 수</th></tr></thead>
      <tbody>{Object.entries(orderStatus).map(([key, name]) => <tr key={key}><th scope="row">{name}</th>
        <td>{orderRows.filter((row) => row.status === key).length}</td></tr>)}</tbody>
    </table><p>매출·전환 그래프는 실제 거래 기록이 쌓인 뒤 ANALYTICS 정의에 따라 추가합니다.</p></div>}

    {active.key === '' && <section className={`${s.stack} ${s.studioSection}`} aria-labelledby="factors-title">
      <h2 id="factors-title">인증 앱</h2>
      <p className={s.meta}>2단계 인증에서 고르는 이름입니다. 이름만 바뀌고 인증 앱 등록과 코드는 그대로입니다.</p>
      {query.renamed === '1' && <p className={s.meta} role="status">인증 앱 이름을 바꿨습니다.</p>}
      {(access.factors ?? []).map((factor) => <article className={s.card} key={factor.id} data-factor-id={factor.id}>
        <div className={s.row}><h3>{factor.label}</h3><span className={s.meta}>등록 {seoul(factor.approved_at)} KST · ID {factor.id.slice(0, 8)}…</span></div>
        <form action={renameFactor.bind(null, factor.id)} className={s.inline}>
          <TextInput name="label" label="새 이름" aria-label={`${factor.label}의 새 이름`} defaultValue={factor.label} required maxLength={LABEL_MAX}
            autoComplete="off" maw={320} w="100%" />
          <Button type="submit" variant="default" size="xs" style={{ alignSelf: 'flex-end' }}>이름 저장</Button>
        </form>
      </article>)}
    </section>}

    {active.key === 'orders' && <div className={s.stack}>
      {orderRows.length === 0 && <p>주문이 없습니다.</p>}
      {orderRows.map((order) => <article className={s.card} key={order.id}>
        <div className={s.row}><h2>{order.title_snapshot}</h2><span>{orderStatus[order.status]} · {won(order.price_krw)}</span></div>
        <p style={{ overflowWrap: 'anywhere' }}>{order.order_number} · {seoul(order.created_at)} KST</p>
        {order.paid_at && <p>입금 확인 {seoul(order.paid_at)} KST · 준비 알림은 대기열에만 기록됩니다</p>}
        <p className={s.meta}>구매 안내 동의 버전: {order.consent_records.find((record) => record.kind === 'purchase')?.document_id ?? '기록 없음'}</p>
        {order.refund_reason && <p>사유: {order.refund_reason === 'change' ? '단순 변심' : '안내와 다르거나 정상 제공되지 않음'}</p>}
        {order.status === 'awaiting_payment' && <form action={confirmPayment.bind(null, order.id)} className={s.stack}>
          <TextInput name="evidence" required maxLength={200} maw={420} label="입금 확인 참조"
            description="은행 거래 참조 번호 등 내부 메모. 계좌번호나 입금자 실명을 적지 마세요." autoComplete="off" />
          <label><input type="checkbox" name="matched" required /> 입금 금액 {won(order.price_krw)}과 주문이 일치합니다</label>
          <div><Button type="submit">입금 확인</Button></div>
        </form>}
      </article>)}
    </div>}

    {active.key === 'products' && <div className={s.stack}>
      {(products.data ?? []).length === 0 && <p>등록된 상품이 없습니다. 상품·가격·파일 등록 절차는 docs/SUPABASE_SETUP.md를 따릅니다.</p>}
      {(products.data ?? []).map((product) => <article className={s.card} key={product.id}>
        <div className={s.row}><h2>{product.title}</h2><p>{productStatus[product.status]} · {product.price_krw === null ? '가격 미정' : won(product.price_krw)}</p></div>
        <p>{product.slug} · {(() => {
          if (!product.current_asset_version_id) return '파일 버전 없음';
          const check = latestCheck.get(product.current_asset_version_id);
          return check ? `파일 검증 ${check.ok ? '통과' : '실패'} · ${seoul(check.checked_at)} KST` : '파일 미검증';
        })()}</p>
        {product.current_asset_version_id && <form action={verifyAsset.bind(null, product.current_asset_version_id)}>
          <Button type="submit" variant="default" size="xs">저장된 파일 크기·해시 검증</Button>
        </form>}
        <div className={s.inline}>{(['published', 'archived', 'draft'] as const).filter((next) => next !== product.status).map((next) =>
          <form key={next} action={setProductStatus.bind(null, product.slug, next)}>
            <Button type="submit" variant="default" size="xs">{productStatus[next]}(으)로 변경</Button>
          </form>)}</div>
      </article>)}
    </div>}

    {active.key === 'downloads' && ((attempts.data ?? []).length ? <div className={s.scroll}><table className={s.table}>
      <thead><tr><th scope="col">주문</th><th scope="col">시도 시각 (KST)</th><th scope="col">상태</th><th scope="col">수신 확인 시각 (KST)</th></tr></thead>
      <tbody>{(attempts.data ?? []).map((item) => <tr key={item.id}><td>{numbers.get(item.order_id) ?? item.order_id}</td><td>{seoul(item.created_at)}</td>
        <td>{attemptStateLabel(item)}</td><td>{item.received_at ? seoul(item.received_at) : '—'}</td></tr>)}</tbody>
    </table></div> : <p>다운로드 요청이 없습니다.</p>)}

    {active.key === 'audit' && <div className={s.stack}>
      <form className={s.inline} method="get">
        <label>종류 <select name="kind" defaultValue={kind}>
          <option value="">전체</option>
          {auditKinds.map((value) => <option key={value} value={value}>{auditLabel(value)}</option>)}
        </select></label>
        <Button type="submit" variant="default" size="xs">보기</Button>
      </form>
      <p className={s.meta}>읽기 전용 · 최근 200건 · 사용자와 주문은 내부 ID 앞부분만 표시합니다. 기록은 수정하거나 삭제할 수 없습니다.</p>
      {(audit?.data ?? []).length ? <div className={s.scroll}><table className={`${s.table} ${s.auditTable}`}>
        <thead><tr><th scope="col">시각 (KST)</th><th scope="col">종류</th><th scope="col">실행자</th><th scope="col">주문</th><th scope="col">내용</th></tr></thead>
        <tbody>{(audit?.data ?? []).map((row) => <tr key={row.id}>
          <td>{seoul(row.occurred_at)}</td><td>{auditLabel(row.kind)}</td><td>{short(row.actor)}</td>
          <td>{row.order_id ? numbers.get(row.order_id) ?? short(row.order_id) : '—'}</td>
          <td>{Object.entries(row.detail ?? {}).map(([key, value]) => `${key}: ${typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value) ? short(value) : String(value)}`).join(' · ') || '—'}</td>
        </tr>)}</tbody>
      </table></div> : <p>표시할 기록이 없습니다.</p>}
    </div>}
  </>;
}
