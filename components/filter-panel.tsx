'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ResetIcon } from '@/components/reset-icon';
import { fill } from '@/lib/i18n/fill';
import s from '@/app/site.module.css';

const koLabels: FilterPanelLabels = { filter: '필터', appliedCount: '{count}개 적용', results: '결과 {count}개', showResults: '결과 {count}개 보기', reset: '필터 초기화', navMobile: '다이어리 고르기 (모바일)' };

/**
 * Phone and narrow-tablet filter panel (DEC-081). A native <details> disclosure, so it opens and works without script;
 * the script adds Escape to close (focus returns to “필터”), a “결과 보기” button that closes the panel and moves focus
 * to the results, and keeps the panel open across filter links (soft navigation keeps this component mounted).
 * The filter links themselves are shared with the desktop sidebar: same URLs, same history entries.
 */
export type FilterPanelLabels = { filter: string; appliedCount: string; results: string; showResults: string; reset: string; navMobile: string };

/** labels: the panel's strings in the page's language, `{count}` filled here (Korean by default). */
export function FilterPanel({ applied, count, clearHref, resultsId, children, labels = koLabels }: {
  applied: number; count: number; clearHref: string; resultsId: string; children: React.ReactNode; labels?: FilterPanelLabels;
}) {
  const [open, setOpen] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  // Keep the DOM in step with state (the user may also toggle the summary natively).
  useEffect(() => { if (details.current && details.current.open !== open) details.current.open = open; }, [open]);
  const close = (focus: 'summary' | 'results') => {
    setOpen(false);
    requestAnimationFrame(() => {
      if (focus === 'summary') summary.current?.focus();
      else { const results = document.getElementById(resultsId); results?.focus({ preventScroll: true }); results?.scrollIntoView({ block: 'start' }); }
    });
  };
  return <details ref={details} className={s.filterSheet} data-filter-panel
    onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.preventDefault(); close('summary'); } }}>
    <summary ref={summary}><span>{labels.filter}</span>{applied > 0 && <span className={s.filterCount}>{fill(labels.appliedCount, { count: applied })}</span>}<span className={s.meta}>{fill(labels.results, { count })}</span></summary>
    <nav aria-label={labels.navMobile} className={s.filterSheetBody}>{children}</nav>
    <div className={s.filterSheetActions}>
      {applied > 0 ? <Link href={clearHref} scroll={false} className={s.filterReset} data-filter-reset><ResetIcon />{labels.reset}</Link> : <span />}
      <button type="button" className={s.filterResultsButton} onClick={() => close('results')}>{fill(labels.showResults, { count })}</button>
    </div>
  </details>;
}
