import Link from 'next/link';
import { Aquarium } from '@/components/portfolio/aquarium';
import { Img } from '@/components/portfolio/img';
import { LetterCompare } from '@/components/portfolio/letter-compare';
import { Timeline } from '@/components/portfolio/timeline';
import { UiKit } from '@/components/portfolio/ui-kit';
import { localePath, type Locale } from '@/lib/i18n/config';
import type { BuiltInProject } from '@/lib/content/defaults';
import { isBuiltInProject } from '@/lib/content/defaults';
import { altOf, mediaFiles, srcSet } from '@/lib/content/media';
import { mediaPath } from '@/lib/content/media-path';
import type { ProjectView } from '@/lib/content/server';
import { pictures } from '@/lib/portfolio/assets';
import { portfolio } from '@/lib/portfolio/copy';
import s from '@/app/portfolio.module.css';

/**
 * Projects two by two. Those the site was built with have something to try; one added in Studio shows its picture in the same
 * tile. A project without its own page has a plain title, not a dead link.
 */
export async function Works({ locale, show, all = false }: { locale: Locale; show: readonly ProjectView[]; all?: boolean }) {
  const t = portfolio[locale].projects, Title = all ? 'h2' : 'h3';
  const covers = await mediaFiles(show.map((item) => item.fields.cover_media).filter(Boolean).join(','));
  const tile: Record<BuiltInProject, () => React.ReactNode> = {
    mellow: () => <div className={`${s.tile} ${s.mellow}`}><div className={s.artIn}>{([2, 1, 5] as const).map((n) => <Img key={n} picture={pictures[`mellow-${locale}-${n}`]} sizes="140px" />)}</div></div>,
    otf: () => <div className={`${s.tile} ${s.otf}`}><div className={s.artIn}><Img picture={pictures['on-the-frame-icon']} sizes="150px" /></div><Timeline label={t.playhead} /><small>{t.concept}</small></div>,
    fumiune: () => <div className={`${s.tile} ${s.type}`}><LetterCompare before={pictures['fumiune-sa-before']} now={pictures['fumiune-sa-now']} text={{ draftSa: t.draftSa, compare: t.compare, before: t.before, now: t.now }} /><small>{t.draft}</small></div>,
    eohang: () => <div className={`${s.tile} ${s.eohang}`}><Aquarium text={t.tank} /><small>{t.notApp}</small></div>,
    uinela: () => <div className={`${s.tile} ${s.uinela}`}><UiKit text={t.kit} /><small>{t.notKit}</small></div>,
  };
  const picture = (item: ProjectView) => {
    const cover = covers.get(String(item.fields.cover_media ?? ''));
    return <div className={`${s.tile} ${s.workPicture}`}>{cover ? <img src={mediaPath(cover.id, cover.sizes.at(-1) ?? 'original')} srcSet={srcSet(cover) || undefined} sizes="(max-width: 860px) 92vw, 560px"
      width={cover.width} height={cover.height} alt={String(item.fields.cover_alt ?? '') || altOf(cover, locale)} loading="lazy" decoding="async" /> : <span lang="en" aria-hidden="true">{item.name}</span>}</div>;
  };
  return <div className={`${s.works} ${all ? s.all : ''}`}>{show.map((item) => <article className={s.work} key={item.key} data-project={item.key}>
    {isBuiltInProject(item.key) && !covers.has(String(item.fields.cover_media ?? '')) ? tile[item.key]() : picture(item)}<div className={s.workText}>
      <Title lang={isBuiltInProject(item.key) ? 'en' : undefined}>{item.href ? <Link href={localePath(locale, item.href)}>{item.name}</Link> : item.name}{item.local && <span className={s.local} lang={isBuiltInProject(item.key) ? 'ko' : undefined}>{item.local}</span>}</Title>
      <p className={s.facts}>{item.platform} · <b>{item.state}</b></p><p>{item.text}</p>
    </div></article>)}</div>;
}
