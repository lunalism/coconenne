import Link from 'next/link';
import { Aquarium } from '@/components/portfolio/aquarium';
import { Img } from '@/components/portfolio/img';
import { LetterCompare } from '@/components/portfolio/letter-compare';
import { Timeline } from '@/components/portfolio/timeline';
import { UiKit } from '@/components/portfolio/ui-kit';
import { localePath, type Locale } from '@/lib/i18n/config';
import { pictures } from '@/lib/portfolio/assets';
import { portfolio } from '@/lib/portfolio/copy';
import s from '@/app/portfolio.module.css';

export type Project = 'mellow' | 'otf' | 'fumiune' | 'eohang' | 'uinela';
/** What is being made now, in the order shown. Mellow leads the homepage on its own, and the projects page. */
export const inProgress = ['otf', 'fumiune', 'eohang', 'uinela'] as const satisfies readonly Project[];
const stage = { mellow: 'released', otf: 'dev', fumiune: 'dev', eohang: 'planning', uinela: 'planning' } as const;

/** Projects two by two, each with something to try. A project without its own page has a plain title, not a dead link. */
export function Works({ locale, show, all = false }: { locale: Locale; show: readonly Project[]; all?: boolean }) {
  const t = portfolio[locale].projects, Title = all ? 'h2' : 'h3';
  const href = { mellow: '/apps/mellow', otf: null, fumiune: '/fonts/fumiune', eohang: null, uinela: null };
  const tile = {
    mellow: () => <div className={`${s.tile} ${s.mellow}`}><div className={s.artIn}>{([2, 1, 5] as const).map((n) => <Img key={n} picture={pictures[`mellow-${locale}-${n}`]} sizes="140px" />)}</div></div>,
    otf: () => <div className={`${s.tile} ${s.otf}`}><div className={s.artIn}><Img picture={pictures['on-the-frame-icon']} sizes="150px" /></div><Timeline label={t.playhead} /><small>{t.concept}</small></div>,
    fumiune: () => <div className={`${s.tile} ${s.type}`}><LetterCompare before={pictures['fumiune-sa-before']} now={pictures['fumiune-sa-now']} text={{ draftSa: t.draftSa, compare: t.compare, before: t.before, now: t.now }} /><small>{t.draft}</small></div>,
    eohang: () => <div className={`${s.tile} ${s.eohang}`}><Aquarium text={t.tank} /><small>{t.notApp}</small></div>,
    uinela: () => <div className={`${s.tile} ${s.uinela}`}><UiKit text={t.kit} /><small>{t.notKit}</small></div>,
  };
  return <div className={`${s.works} ${all ? s.all : ''}`}>{show.map((key) => {
    const item = t.items[key], to = href[key];
    return <article className={s.work} key={key} data-project={key}>{tile[key]()}<div className={s.workText}>
      <Title lang="en">{to ? <Link href={localePath(locale, to)}>{item.name}</Link> : item.name}{'local' in item && <span className={s.local} lang="ko">{item.local}</span>}</Title>
      <p className={s.facts}>{item.platform} · <b>{t[stage[key]]}</b></p><p>{item.text}</p>
    </div></article>;
  })}</div>;
}
