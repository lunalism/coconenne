import type { ReactNode } from 'react';
import { ChartPlot } from '@/components/studio-chart-plot';
import { issueTitle } from '@/lib/admin/list';
import s from '@/app/site.module.css';

// Studio charts: thin columns or bars (≤ 24 px, 4 px rounded data end, square at the baseline, 2 px
// gaps), recessive axes, a value readout on hover, keyboard focus and touch (ChartPlot), and a data
// table for every chart. Single-series charts use the site accent; the one multi-series chart uses a
// validated three-colour set (.seriesVerified/.seriesPending/.seriesUnverified in site.module.css)
// with a legend, so identity is never colour alone.

const shortDay = (day: string) => `${Number(day.slice(5, 7))}.${Number(day.slice(8, 10))}`;
const longDay = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;

/** Axis labels: first, middle and last day only. */
function DayAxis({ days }: { days: string[] }) {
  const marks = days.length <= 3 ? days : [days[0], days[Math.floor((days.length - 1) / 2)], days[days.length - 1]];
  return <div className={s.chartAxis} aria-hidden="true">{marks.map((day) => <span key={day}>{shortDay(day)}</span>)}</div>;
}

function DataTable({ caption, head, rows, numeric = [] }: { caption: string; head: string[]; rows: ReactNode[][]; numeric?: number[] }) {
  return <details className={s.chartTable}>
    <summary>데이터 표</summary>
    <div className={s.scroll}><table className={s.table}>
      <caption className={s.srOnly}>{caption}</caption>
      <thead><tr>{head.map((name, column) => <th key={name} scope="col" className={numeric.includes(column) ? s.num : undefined}>{name}</th>)}</tr></thead>
      <tbody>{rows.map((cells, index) => <tr key={index}>{cells.map((cell, column) =>
        column === 0 ? <th key={column} scope="row">{cell}</th> : <td key={column} className={numeric.includes(column) ? s.num : undefined}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
  </details>;
}

/** One series over days (e.g. confirmed payment amount). */
export function DayColumns({ id, title, unit, points, format, empty }: {
  id: string; title: string; unit: string; points: { day: string; value: number }[]; format: (value: number) => string; empty: string;
}) {
  const max = Math.max(0, ...points.map((point) => point.value));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  return <section className={s.chartCard} aria-labelledby={id}>
    <div className={s.chartHead}><h2 id={id}>{title}</h2><span className={s.meta}>합계 <span className={s.num}>{format(total)}</span> · {unit}</span></div>
    {max === 0 ? <p className={s.empty}>{empty}</p> : <>
      <ChartPlot label={`${title}, 일별 막대 ${points.length}개, 최대 ${format(max)}`} maxLabel={format(max)}
        columns={points.map((point) => ({ tip: `${longDay(point.day)} · ${format(point.value)}`, segments: [{ pct: (100 * point.value) / max, className: s.seriesAccent }] }))} />
      <DayAxis days={points.map((point) => point.day)} />
    </>}
    <DataTable caption={title} head={['날짜 (KST)', title]} numeric={[1]} rows={points.map((point) => [point.day, format(point.value)])} />
  </section>;
}

const series = [
  { key: 'verified', label: '전체 수신 확인', className: 'seriesVerified' },
  { key: 'pending', label: '확인 대기', className: 'seriesPending' },
  { key: 'unverified', label: '확인 없이 종료', className: 'seriesUnverified' },
] as const;

/** Download attempts per day, stacked by outcome. */
export function DownloadColumns({ points }: { points: { day: string; verified: number; pending: number; unverified: number }[] }) {
  const totals = points.map((point) => point.verified + point.pending + point.unverified);
  const max = Math.max(0, ...totals);
  const title = '일별 다운로드 시도 결과';
  return <section className={s.chartCard} aria-labelledby="downloads-chart-title">
    <div className={s.chartHead}><h2 id="downloads-chart-title">{title}</h2><span className={s.meta}>시도 생성일 기준 · 건수</span></div>
    {max === 0 ? <p className={s.empty}>선택 기간에 유료 교재 다운로드 시도가 없습니다.</p> : <>
      <ul className={s.legend}>{series.map((item) => <li key={item.key}><span className={`${s.swatch} ${s[item.className]}`} aria-hidden="true" />{item.label}</li>)}</ul>
      <ChartPlot label={`${title}, 일별 누적 막대, 하루 최대 ${max}건`} maxLabel={`${max}건`}
        columns={points.map((point) => ({
          tip: `${longDay(point.day)} · 수신 확인 ${point.verified} · 대기 ${point.pending} · 확인 없이 종료 ${point.unverified}`,
          segments: series.map((item) => ({ pct: (100 * point[item.key]) / max, className: s[item.className] })),
        }))} />
      <DayAxis days={points.map((point) => point.day)} />
    </>}
    <DataTable caption={title} head={['날짜 (KST)', ...series.map((item) => item.label)]} numeric={[1, 2, 3]}
      rows={points.map((point) => [point.day, point.verified, point.pending, point.unverified])} />
  </section>;
}

/** Horizontal bars for a ranked list (e.g. issues by confirmed payments); values are printed, not hover-only. */
/** Ranked bars. Without `scale`, bars are relative to the largest row; with `scale` (a total), each bar is value ÷ scale on a fixed 0–100% track. */
export function RankBars({ id, title, note, rows, format, empty, scale }: {
  id: string; title: string; note?: string; rows: { name: string; value: number; extra?: string }[]; format: (value: number) => string; empty: string; scale?: number;
}) {
  const largest = Math.max(0, ...rows.map((row) => row.value));
  const max = scale === undefined ? largest : largest > 0 ? Math.max(scale, largest) : 0;
  return <section className={s.chartCard} aria-labelledby={id}>
    <div className={s.chartHead}><h2 id={id}>{title}</h2>{note && <span className={s.meta}>{note}</span>}</div>
    {max === 0 ? <p className={s.empty}>{empty}</p> : <ol className={s.rankList}>{rows.map((row) => {
      const { issue, series: name } = issueTitle(row.name);
      return <li key={row.name}>
        <span className={s.rankName}><strong>{issue}</strong>{name && <span className={s.srOnly}> · {name}</span>}</span>
        <span className={s.rankValue}><span className={s.num}>{format(row.value)}</span>{row.extra && <span className={s.meta}> · {row.extra}</span>}</span>
        <span className={s.rankTrack} aria-hidden="true"><span className={s.rankBar} style={{ width: `${(100 * row.value) / max}%` }} /></span>
      </li>;
    })}</ol>}
  </section>;
}
