import type { ReactNode } from 'react';
import { won } from '@/lib/catalog';
import { demoBooks as books, findDemoBook as findBook } from '@/lib/demo/catalog';
import { orderStatus } from '@/lib/labels';
import { attemptLabel, type Attempt, type Order } from '@/lib/demo/store';
import s from '@/app/site.module.css';

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' });
const dateKey = (value: string) => day.format(new Date(value));
type Point = { name: string; value: number };

function Chart({ title, points, format = String }: {
  title: string; points: Point[]; format?: (value: number) => ReactNode;
}) {
  const max = Math.max(1, ...points.map(({ value }) => value));
  return <section className={s.card}>
    <h2>{title}</h2>
    {points.length ? <>
      <div aria-hidden="true">{points.map(({ name, value }) => <div className={s.barRow} key={name}>
        <span>{name}</span><div className={s.track}><div className={s.bar} style={{ width: `${100 * value / max}%` }} /></div>
        <span>{format(value)}</span>
      </div>)}</div>
      <details><summary>데이터 표</summary><table className={s.table} aria-label={title}>
        <thead><tr><th scope="col">항목</th><th scope="col">집계값</th></tr></thead>
        <tbody>{points.map(({ name, value }) => <tr key={name}><th scope="row">{name}</th><td>{format(value)}</td></tr>)}</tbody>
      </table></details>
    </> : <p>선택 기간의 데모 기록이 없습니다.</p>}
  </section>;
}

export function Analytics({ orders, attempts, query }: {
  orders: Order[]; attempts: Attempt[]; query: { product?: string; from?: string; to?: string };
}) {
  const product = findBook(query.product ?? '')?.slug ?? '';
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from ?? '') ? query.from! : '';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to ?? '') ? query.to! : '';
  const inPeriod = (stamp: string) => (!from || dateKey(stamp) >= from) && (!to || dateKey(stamp) <= to);
  const byProduct = orders.filter((row) => !product || row.slug === product);
  const created = byProduct.filter((row) => inPeriod(row.created));
  const paid = byProduct.filter((row) => row.confirmed && inPeriod(row.confirmed));
  const byDay = new Map<string, number>();
  for (const order of paid) {
    const date = dateKey(order.confirmed!);
    byDay.set(date, (byDay.get(date) ?? 0) + order.price);
  }
  const relevantIds = new Set(byProduct.map(({ id }) => id));
  const periodAttempts = attempts.filter((item) => relevantIds.has(item.order_id)
    && inPeriod(item.received ?? item.created));
  const outcomeCounts = new Map<string, number>();
  for (const item of periodAttempts) {
    const label = attemptLabel(item);
    outcomeCounts.set(label, (outcomeCounts.get(label) ?? 0) + 1);
  }

  return <div className={s.stack}>
    <form className={s.inline} action="/demo/admin">
      <label>시작일 <input type="date" name="from" defaultValue={from} /></label>
      <label>종료일 <input type="date" name="to" defaultValue={to} /></label>
      <label htmlFor="chart-product">교재</label><select id="chart-product" name="product" defaultValue={product}><option value="">전체</option>
        {books.map((book) => <option key={book.slug} value={book.slug}>{book.title}</option>)}
      </select>
      <button type="submit">필터 적용</button>
    </form>
    <p>한국 표준시 · 합성 주문과 데모 실행 기록을 집계합니다. 방문, 클릭, 가입 추이 및 유입 경로는 집계 전입니다.</p>
    <Chart title="일별 입금 확인액" points={[...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => ({ name, value }))} format={won} />
    <Chart title="교재별 입금 확인 수량" points={paid.length ? books.filter((book) => !product || book.slug === product).map((book) => ({
      name: book.title, value: paid.filter(({ slug }) => slug === book.slug).length,
    })) : []} />
    <Chart title="다운로드 시도 결과" points={[...outcomeCounts].map(([name, value]) => ({ name, value }))} />
    <Chart title="주문 상태" points={created.length ? Object.entries(orderStatus).map(([key, name]) => ({
      name, value: created.filter(({ status }) => status === key).length,
    })) : []} />
  </div>;
}
