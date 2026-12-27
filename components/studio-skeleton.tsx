import s from '@/app/site.module.css';

/**
 * Placeholder with the same blocks as each Studio section (toolbar, queue strip, statistics, charts,
 * table), so content replaces it without moving the page. Hidden from assistive technology: the
 * navigation progress bar announces loading once; the region is marked busy instead.
 */
export function StudioSkeleton({ section }: { section: string }) {
  const rows = (n: number) => <div className={s.skelTable}>{Array.from({ length: n }, (_, i) => <span key={i} />)}</div>;
  const stats = (n: number) => <div className={s.statWrap}><div className={s.statGroup} data-c4="800" data-c2="440" style={{ ['--stat-count' as string]: n }}>
    {Array.from({ length: n }, (_, i) => <div key={i} className={s.stat}><span className={s.skelLine} /><span className={s.skelValue} /><span className={s.skelLine} /></div>)}</div></div>;
  return <div className={s.studioBody} aria-busy="true" data-skeleton="studio">
    <div aria-hidden="true" className={s.skeleton}>
      {section === '' && <div className={s.queueList}>{[0, 1, 2].map((i) => <div key={i} className={s.skelQueue}><span className={s.skelLine} /><span className={s.skelValue} /></div>)}</div>}
      <div className={s.toolbar}><span className={s.skelPill} /><span className={s.skelPill} /></div>
      {section === '' && <>{stats(4)}<div className={s.chartGrid}><div className={s.chartCard}><span className={s.skelChart} /></div><div className={s.chartCard}><span className={s.skelChart} /></div></div>{rows(5)}</>}
      {section === 'orders' && <>{stats(3)}{rows(10)}</>}
      {section === 'products' && <>{stats(3)}{rows(12)}</>}
      {section === 'downloads' && <>{stats(4)}<div className={s.chartCard}><span className={s.skelChart} /></div>{rows(8)}</>}
      {section === 'audit' && rows(12)}
      {(section === 'refunds' || section === 'payments') && rows(8)}
      {section === 'sales' && <>{stats(4)}<div className={s.chartCard}><span className={s.skelChart} /></div>{rows(6)}</>}
      {section === 'analytics' && <>{stats(4)}<div className={s.chartCard}><span className={s.skelChart} /></div>{rows(6)}</>}
    </div>
  </div>;
}
