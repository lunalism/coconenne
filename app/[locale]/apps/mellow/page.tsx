import Link from 'next/link';
import { Fragment } from 'react';
import { Img } from '@/components/portfolio/img';
import { Lab } from '@/components/portfolio/mellow/lab';
import { FilmPlayer } from '@/components/portfolio/mellow/film-player';
import { Reel } from '@/components/portfolio/mellow/reel';
import { Phrases } from '@/components/portfolio/phrases';
import { StoreBadge } from '@/components/portfolio/store-badge';
import { policyUi } from '@/lib/policies/ui';
import { localePath } from '@/lib/i18n/config';
import { currentLocale } from '@/lib/i18n/server';
import { appScreens, files, footage, pictures } from '@/lib/portfolio/assets';
import { portfolio } from '@/lib/portfolio/copy';
import { completedFilm } from '@/lib/portfolio/film';
import { appKinds, appPath, builtInApps } from '@/lib/apps';
import { appDocuments, appInfo } from '@/lib/apps/server';
import { mellow, mellowEarlier } from '@/lib/portfolio/mellow-copy';
import { entityId, faqPage, mellowApp, person, webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/portfolio.module.css';

export async function generateMetadata() {
  const locale = await currentLocale(), [title, description] = mellow[locale].meta;
  return pageMetadata({ page: { kind: 'mellow' }, title, absoluteTitle: true, description, card: `mellow-${locale}` });
}

/** Three moments of three seconds, each with a second take for the demonstration. */
const seconds = [3, 3, 3];
const scenes = footage.map(({ poster, video }) => ({ poster: pictures[poster], video }));
const takes = footage.map(({ takePoster, takeVideo }) => ({ poster: pictures[takePoster], video: takeVideo }));
const lines = (text: string) => text.split('\n').map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>);
const photos = ['kamakura', 'tokyo', 'kasukabe'] as const;

/** Mellow, Chris's iPhone app: what it is, a try in the browser, the story, the facts (DEC-090). */
export default async function MellowPage() {
  const locale = await currentLocale(), m = mellow[locale], t = portfolio[locale], [title, description] = m.meta;
  const [documents, info] = await Promise.all([appDocuments('mellow', locale), appInfo('mellow')]);
  // The row that names the version follows Studio → 앱; everything else on this page is written for it.
  const release = info && info.released_on ? { version: info.version, day: policyUi[locale].date(info.released_on) } : null;
  const fact = (value: string) => (release && value.startsWith(`${builtInApps.mellow.info.version}${locale === 'ja' ? '（' : ' ('}`) ? locale === 'ja' ? `${release.version}（${release.day}）` : `${release.version} (${release.day})` : value);
  const { store } = t.hero, app = appScreens(locale), film = completedFilm;
  // The save step has no screen of its own: it is the app's final review screen.
  const screens = m.lab.alts.map((alt, i) => ({ picture: app[Math.min(i, app.length - 1)], alt }));
  return <div className={s.root} data-portfolio>
    <StructuredData page={{ kind: 'mellow' }} nodes={({ canonical, language }) => [
      webPage({ canonical, name: title, description, language, mainEntity: entityId('/apps/mellow', 'app') }), mellowApp({ screens: app, version: info?.version }), person(),
      faqPage(canonical, language, m.faq.items.map(([q, a]) => ({ q, a }))),
    ]} />
    <section className={s.mHero}>
      <div className={`${s.wrap} ${s.mTop}`}><div>
        <p className={s.label}>{m.label}</p><h1 className={s.mName} lang="en">Mellow</h1>
        <p className={s.heroLine}><Phrases text={m.line} /></p><p className={s.heroText}>{m.text}</p>
        <div className={s.heroActions}><StoreBadge locale={locale} /><a className={s.link} href="#try">{m.tryIt}</a></div><p className={s.facts}>{m.facts}</p>
      </div></div>
      <div className={s.mStage}>
        <Reel text={m.reel} posters={scenes.map((scene) => scene.poster)} video={scenes.map((scene) => scene.video)} seconds={seconds} />
        <div className={s.device}><div className={s.glass}><Img picture={screens[4].picture} alt={screens[4].alt} sizes="(max-width: 900px) 1px, 22vw" /></div></div>
      </div>
    </section>
    <Lab copy={m.lab} status={{ loading: m.reel.loading, failed: m.reel.failed }} store={store} screens={screens} media={[...scenes, ...takes].map((source, i) => ({ ...source, seconds: seconds[i % 3] }))} />
    {film && <section className={s.madeWith} aria-labelledby="made"><div className={`${s.wrap} ${s.madeOne}`}>
      <div className={s.film}><FilmPlayer film={film} text={m.film} /></div>
      <div className={s.filmText}><h2 id="made" lang="en">{m.film.title}</h2><p className={s.filmLead}>{lines(m.film.text)}</p>
        <p className={s.filmFacts} lang="en">{m.film.facts}<br />{m.film.parts.join(' · ')}</p><p className={s.filmNote}>{m.film.note}</p></div>
    </div></section>}
    <section className={s.mStory} aria-labelledby="story"><div className={s.wrap}>
      <div className={s.storyText}><h2 id="story"><Phrases text={m.story.title} /></h2>{m.story.text.map((text) => <p key={text}>{lines(text)}</p>)}<p className={s.sign}><Link href={localePath(locale, '/about')} lang="en">{m.story.sign}</Link></p></div>
      <div className={s.prints}>{photos.map((name) => <figure key={name}><Img picture={pictures[name]} alt={t.photoAlt[name]} sizes="(max-width: 900px) 62vw, 420px" /><figcaption lang="en">{t.places[name]}</figcaption></figure>)}</div>
    </div></section>
    <section className={`${s.wrap} ${s.section} ${s.mInfo}`} aria-labelledby="info"><h2 id="info">{m.info.title}</h2>
      <div className={s.infoGroups}>{m.info.groups.map(([heading, rows], i) => <div key={heading}><h3>{heading}</h3>
        <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{fact(value)}</dd></div>)}</dl>
        {i === m.info.groups.length - 1 && <p className={s.row}>{appKinds.map((kind, n) => documents.has(kind) ? <Link key={kind} className={s.link} href={localePath(locale, appPath('mellow', kind))}>{m.info.links[n]}</Link>
          : kind !== 'terms' && <a key={kind} className={s.link} href={mellowEarlier[kind] + locale} target="_blank" rel="noopener">{m.info.links[n]}</a>)}</p>}
      </div>)}</div>
    </section>
    <section className={`${s.wrap} ${s.section} ${s.faq} ${s.mFaq}`} aria-labelledby="faq"><h2 id="faq">{m.faq.title}</h2>
      <div>{m.faq.items.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>
    {/* The code opens the App Store address itself, with no redirect or tracking, and only where a phone is not already in hand. */}
    <section className={s.mCta} aria-labelledby="get"><div className={s.wrap}>
      <Img picture={pictures['mellow-icon']} sizes="72px" /><h2 id="get"><Phrases text={m.cta.title} /></h2><p>{m.cta.text}</p>
      <div className={s.get}><a className={s.link} href={store} target="_blank" rel="noopener">{m.lab.ui.store}</a>
        <figure className={s.qr}><img src={files.qr} width={104} height={104} alt="" loading="lazy" /><figcaption>{m.cta.qr}</figcaption></figure></div>
      <p className={s.facts}>{m.facts}</p>
    </div></section>
    <p className={`${s.wrap} ${s.credit}`}>{m.credit}</p>
  </div>;
}
