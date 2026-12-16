import { Button } from '@mantine/core';
import Link from 'next/link';
import { forbidden, notFound } from 'next/navigation';
import { archive, confirm, logout } from '@/app/[locale]/demo/actions';
import { Analytics } from '@/components/analytics';
import { ErrorNote, Intro } from '@/components/storefront';
import { seoul, won } from '@/lib/catalog';
import { demoBooks as books, findDemoBook as findBook } from '@/lib/demo/catalog';
import { orderStatus } from '@/lib/labels';
import { requireProfile } from '@/lib/demo/session';
import { attemptLabel, profiles, store } from '@/lib/demo/store';
import s from '@/app/site.module.css';

const tabs = [
  { key: '', name: '분석' }, { key: 'orders', name: '주문·입금' }, { key: 'products', name: '상품' },
  { key: 'members', name: '회원' }, { key: 'downloads', name: '다운로드' },
];

export default async function Admin({ params, searchParams }: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ error?: string; from?: string; to?: string; product?: string }>;
}) {
  const profile = await requireProfile();
  if (profile.role !== 'admin') forbidden();
  const { section = [] } = await params;
  const active = tabs.find((tab) => tab.key === (section[0] ?? ''));
  if (!active || section.length > 1) notFound();
  const query = await searchParams;
  const { orders, attempts, outbox } = store().overview(profile);

  return <><Intro label="합성 데이터 · 로컬 운영" title={`관리자 · ${active.name}`}>
    입금 확인과 고객 알림은 모의 처리됩니다.
  </Intro>
    <nav className={s.adminNav} aria-label="운영 메뉴">{tabs.map((tab) =>
      <Link key={tab.key} href={tab.key ? `/demo/admin/${tab.key}` : '/demo/admin'} aria-current={tab === active ? 'page' : undefined}>{tab.name}</Link>
    )}<form action={logout}><Button type="submit" variant="default" size="xs">로그아웃</Button></form></nav>
    <ErrorNote error={query.error} />
    {active.key === '' && <Analytics orders={orders} attempts={attempts} query={query} />}
    {active.key === 'orders' && <div className={s.stack}>{orders.map((order) => <article className={s.card} key={order.id}>
      <div className={s.row}><h2>{findBook(order.slug)?.title}</h2><span>{orderStatus[order.status]} · {won(order.price)}</span></div>
      <p style={{ overflowWrap: 'anywhere' }}>{order.id} · {profiles.find((person) => person.id === order.member)?.name} · {seoul(order.created)} KST</p>
      {order.confirmed && <p>가상 입금 확인 {seoul(order.confirmed)} KST{outbox.includes(order.id) && ' · 알림 모의 대기열'}</p>}
      {order.reason && <p>사유: {order.reason === 'change' ? '단순 변심' : '안내와 다르거나 정상 제공되지 않음'}</p>}
      {order.status === 'awaiting_payment' && <form action={confirm.bind(null, order.id)} className={s.inline}>
        <label><input type="checkbox" name="matched" required /> 예시 금액과 주문이 일치합니다</label>
        <Button type="submit">가상 입금 확인</Button>
      </form>}
    </article>)}</div>}
    {active.key === 'products' && <div className={s.stack}>{books.map((book) => {
      const archived = store().isArchived(book.slug);
      return <article className={s.card} key={book.slug}><div className={s.row}><h2>{book.title}</h2><p>{archived ? '보관' : '공개'} · 예시 {won(book.price)}</p></div>
        <form action={archive.bind(null, book.slug, !archived)}><Button type="submit" variant="default">{archived ? '다시 공개' : '신규 주문 숨기기'}</Button></form>
      </article>;
    })}</div>}
    {active.key === 'members' && <div className={s.scroll}><table className={s.table}>
      <thead><tr><th scope="col">합성 회원</th><th scope="col">주문</th><th scope="col">수신 가능 교재</th></tr></thead>
      <tbody>{profiles.filter(({ role }) => role === 'customer').map((member) => {
        const owned = orders.filter((row) => row.member === member.id);
        return <tr key={member.id}><td>{member.name}</td><td>{owned.length}건</td>
          <td>{owned.filter((row) => row.status === 'paid').map((row) => findBook(row.slug)?.title).join(', ') || '—'}</td></tr>;
      })}</tbody>
    </table></div>}
    {active.key === 'downloads' && (attempts.length ? <div className={s.scroll}><table className={s.table}>
      <thead><tr><th scope="col">합성 주문</th><th scope="col">시도 시각 (KST)</th><th scope="col">상태</th><th scope="col">파일 버전</th><th scope="col">수신 확인 시각 (KST)</th></tr></thead>
      <tbody>{attempts.map((item) => <tr key={item.id}><td>{item.order_id}</td><td>{seoul(item.created)}</td><td>{attemptLabel(item)}</td>
        <td>{item.version}</td><td>{item.received ? seoul(item.received) : '—'}</td></tr>)}</tbody>
    </table></div> : <p>아직 데모 다운로드 요청이 없습니다.</p>)}
  </>;
}
