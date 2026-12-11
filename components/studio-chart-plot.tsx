'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import s from '@/app/site.module.css';

export type PlotColumn = {
  /** Shown in the tooltip and announced, e.g. "12월 3일: 입금 확인액 12,000원". */
  tip: string;
  /** Stacked from the baseline up; heights are percentages of the plot. */
  segments: { pct: number; className: string }[];
};

/**
 * Columns with a value readout on hover, keyboard focus and touch. The plot is one focusable element
 * (not one tab stop per day): Left/Right/Home/End move between days, pointer or touch selects the day
 * under it, and the readout is a polite live region. The data table under every chart stays the
 * complete accessible alternative.
 */
export function ChartPlot({ label, maxLabel, columns }: { label: string; maxLabel: string; columns: PlotColumn[] }) {
  const [active, setActive] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const last = columns.length - 1;
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    return Math.min(last, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * columns.length)));
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active ?? last;
    const next = event.key === 'ArrowLeft' ? Math.max(0, current - 1) : event.key === 'ArrowRight' ? Math.min(last, current + 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key === 'Escape' ? null : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };
  const shown = active === null ? null : columns[active];
  return <div className={s.chartPlot}>
    <span className={s.chartMax} aria-hidden="true">{maxLabel}</span>
    <div ref={plot} className={s.columns} tabIndex={0} role="group"
      aria-label={`${label}. 왼쪽·오른쪽 화살표로 날짜별 값을 확인합니다.`}
      onKeyDown={onKey} onFocus={() => setActive((value) => value ?? last)} onBlur={() => setActive(null)}
      onPointerMove={(event) => setActive(at(event))} onPointerDown={(event) => setActive(at(event))}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null); }}>
      {columns.map((column, index) => <div key={index} className={s.columnSlot} data-active={index === active ? 'true' : undefined}>
        {column.segments.some((segment) => segment.pct > 0) && <div className={s.stack3} style={{ height: `${column.segments.reduce((sum, segment) => sum + segment.pct, 0)}%` }}>
          {column.segments.filter((segment) => segment.pct > 0).map((segment, part) =>
            <div key={part} className={`${s.segment} ${segment.className}`} style={{ flexGrow: segment.pct }} />)}
        </div>}
      </div>)}
    </div>
    <p className={s.chartTip} role="status" aria-live="polite"
      style={shown ? { left: `${((active! + 0.5) / columns.length) * 100}%` } : undefined} data-visible={shown ? 'true' : undefined}>
      {shown?.tip ?? ''}
    </p>
  </div>;
}
