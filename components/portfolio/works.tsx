import Link from 'next/link';
import { Img } from '@/components/portfolio/img';
import { LetterCompare } from '@/components/portfolio/letter-compare';
import { localePath, type Locale } from '@/lib/i18n/config';
import { pictures } from '@/lib/portfolio/assets';
import { portfolio } from '@/lib/portfolio/copy';
import s from '@/app/portfolio.module.css';

export type Project = 'mellow' | 'otf' | 'fumiune';

/** A drawing of an editing timeline, labelled as a concept: ON THE FRAME has no public screens yet. */
const Timeline = () => <div className={s.timeline} aria-hidden="true">
  <div><i style={{ flex: 3 }} /><i style={{ flex: 5 }} /><i style={{ flex: 4 }} /></div>
  <div><i style={{ flex: 12 }} /></div>
  <div><i style={{ flex: 2, marginLeft: '12%' }} /><i style={{ flex: 3, marginLeft: '16%' }} /><i style={{ flex: 2, margin: '0 8% 0 14%' }} /></div>
  <b />
</div>;

/** Projects as tiles. A project without its own page has a plain title rather than a link that goes nowhere. */
export function Works({ locale, show, all = false }: { locale: Locale; show: readonly Project[]; all?: boolean }) {
  const t = portfolio[locale].projects, Title = all ? 'h2' : 'h3';
  const href = { mellow: '/apps/mellow', otf: null, fumiune: '/fonts/fumiune' };
  const tile = {
    mellow: () => <div className={`${s.tile} ${s.mellow}`}><div className={s.artIn}>{([2, 1, 5] as const).map((n) => <Img key={n} picture={pictures[`mellow-${locale}-${n}`]} sizes="140px" />)}</div></div>,
    otf: () => <div className={`${s.tile} ${s.otf}`}><div className={s.artIn}><Img picture={pictures['on-the-frame-icon']} sizes="150px" /></div><Timeline /><small>{t.concept}</small></div>,
    fumiune: () => <div className={`${s.tile} ${s.type}`}><LetterCompare before={pictures['fumiune-sa-before']} now={pictures['fumiune-sa-now']} text={{ draftSa: t.draftSa, compare: t.compare, before: t.before, now: t.now }} /><small>{t.draft}</small></div>,
  };
  return <div className={`${s.works} ${all ? s.all : ''}`}>{show.map((key) => {
    const item = t.items[key], to = href[key];
    return <article className={s.work} key={key} data-project={key}>{tile[key]()}<div className={s.workText}>
      <Title lang="en">{to ? <Link href={localePath(locale, to)}>{item.name}</Link> : item.name}</Title>
      <p className={s.facts}>{item.platform} · <b>{key === 'mellow' ? t.released : t.dev}</b></p><p>{item.text}</p>
    </div></article>;
  })}</div>;
}
