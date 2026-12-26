'use client';

import { useEffect, useRef, useState } from 'react';
import s from '@/app/portfolio.module.css';

// Three rows of clips as [start, end] in percent: pictures, sound, subtitles.
const rows = [[[0, 24.5], [25, 66], [66.5, 100]], [[0, 100]], [[12, 26], [40, 62], [72, 88]]] as const;

/** A drawing of an editing timeline (a concept: ON THE FRAME has no public screens yet). It runs once when it comes into
 * view; after that the playhead follows the visitor. */
export function Timeline({ label }: { label: string }) {
  const root = useRef<HTMLDivElement>(null), [at, setAt] = useState(22);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id = 0, from = 0;
    const step = (now: number) => { from ||= now; const p = Math.min(1, (now - from) / 4500); setAt(22 + p * 56); if (p < 1) id = requestAnimationFrame(step); };
    const halt = () => cancelAnimationFrame(id), box = root.current!;
    const watch = new IntersectionObserver((seen) => { if (seen.at(-1)!.isIntersecting) { watch.disconnect(); id = requestAnimationFrame(step); } }, { threshold: .9 });
    watch.observe(box); box.addEventListener('pointerdown', halt); box.addEventListener('keydown', halt);
    return () => { halt(); watch.disconnect(); box.removeEventListener('pointerdown', halt); box.removeEventListener('keydown', halt); };
  }, []);
  return <div className={s.timeline} ref={root} style={{ '--at': `${at}%` } as React.CSSProperties}>
    {rows.map((row, n) => <div key={n} aria-hidden="true">{row.map(([a, b]) => <i key={a} data-on={at >= a && at <= b || undefined} style={{ left: `${a}%`, width: `${b - a}%` }} />)}</div>)}
    <b aria-hidden="true" />
    <input type="range" min={0} max={100} step={1} value={Math.round(at)} aria-label={label} onChange={(event) => setAt(Number(event.target.value))} />
  </div>;
}
