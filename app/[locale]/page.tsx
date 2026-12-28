import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { ContentMark } from '@/components/content-mark';
import { About } from '@/components/portfolio/about';
import { HomeDemo } from '@/components/portfolio/home-demo';
import { Img } from '@/components/portfolio/img';
import { Phrases } from '@/components/portfolio/phrases';
import { Shelf } from '@/components/portfolio/shelf';
import { StoreBadge } from '@/components/portfolio/store-badge';
import { Works } from '@/components/portfolio/works';
import { localePath } from '@/lib/i18n/config';
import { currentLocale } from '@/lib/i18n/server';
import { appScreens, pictures } from '@/lib/portfolio/assets';
import { homeCopy, projectViews } from '@/lib/content/server';
import { ids, mellowApp, person, webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/portfolio.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const locale = await currentLocale(), [title, description] = (await homeCopy(locale)).t.meta.home;
  return pageMetadata({ page: { kind: 'home' }, title, absoluteTitle: true, description, card: `home-${locale}` });
}

const photos = ['kamakura', 'tokyo', 'kasukabe'] as const;

/** Homepage (DEC-090): Mellow first, then what is being made, the workbooks and diaries, and Chris. */
export default async function Home() {
  const locale = await currentLocale(), [{ t, sections, moreUrl }, projects] = await Promise.all([homeCopy(locale), projectViews(locale)]), [title, description] = t.meta.home;
  const to = (href: string) => (href.startsWith('/') ? localePath(locale, href) : href), making = projects.filter((item) => item.onHome);
  const section: Record<string, ReactNode> = {
    projects: making.length > 0 && <section key="projects" className={`${s.wrap} ${s.section}`} aria-labelledby="projects">
      <div className={s.sectionHead}><h2 id="projects"><Phrases text={t.projects.title} /></h2><p>{t.projects.text}<br /><Link className={s.link} href={to('/projects')}>{t.projects.all}</Link></p></div>
      <Works locale={locale} show={making} />
    </section>,
    shelf: <section key="shelf" className={`${s.wrap} ${s.section}`} aria-labelledby="shelf">
      <div className={s.sectionHead}><h2 id="shelf"><Phrases text={t.shelf.title} /></h2><p>{t.shelf.text}<br /><Link className={s.link} href={to('/books')}>{t.shelf.all}</Link></p></div>
      <Shelf locale={locale} />
    </section>,
    about: <About key="about" locale={locale} />,
  };
  return <div className={s.root} data-portfolio>
    <StructuredData page={{ kind: 'home' }} home nodes={({ canonical, language }) =>
      [webPage({ canonical, name: title, description, language, about: ids.organization }), person(), mellowApp()]} />
    <section className={`${s.wrap} ${s.hero}`} aria-labelledby="mellow">
      <div className={s.withIntro}>
        <h1 className={s.statement}><Phrases text={t.statement} /></h1>
        <p className={s.label}>{t.hero.label} · {t.hero.platform}</p>
        <h2 className={s.heroName} id="mellow" lang="en">Mellow</h2>
        <p className={s.heroLine}><Phrases text={t.hero.line} /></p><p className={s.heroText}>{t.hero.text}</p>
        <div className={s.heroActions}><StoreBadge locale={locale} /><Link className={s.link} href={to(moreUrl)}>{t.hero.more}</Link></div>
        <div className={s.made}><Img picture={pictures['mellow-icon']} sizes="40px" eager /><p><Link href={to('/about')} lang="en">{t.hero.by}</Link>{t.hero.langs.map(([lang, name]) => <Fragment key={lang}> · <span lang={lang}>{name}</span></Fragment>)}</p></div>
      </div>
      <HomeDemo text={t.demo} screens={appScreens(locale)} photos={photos.map((name) => ({ picture: pictures[name], place: t.places[name], alt: t.photoAlt[name] }))} />
    </section>
    {sections.map((name) => section[name])}
    <ContentMark kinds={['home', 'project']} />
  </div>;
}
