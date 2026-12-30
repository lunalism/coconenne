import Link from 'next/link';
import { Img } from '@/components/portfolio/img';
import { ProcessGallery } from './process-gallery';
import { Phrases } from '@/components/portfolio/phrases';
import { aiSupport } from '@/lib/commerce/ai-support-server';
import { telHref } from '@/lib/commerce/seller';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { localePath, type Locale } from '@/lib/i18n/config';
import { about } from '@/lib/portfolio/about-copy';
import { pictures } from '@/lib/portfolio/assets';
import { github, portfolio } from '@/lib/portfolio/copy';
import s from '@/app/portfolio.module.css';

/**
 * About Chris, as a portfolio of its own. The journey is native <details>: it opens by touch, keyboard and without
 * scripts. Inquiries use the public support address saved in Studio; without it only the public profiles are offered.
 */
export async function AboutPage({ locale }: { locale: Locale }) {
  const t = about[locale], { places, photoAlt } = portfolio[locale], [seller, ai] = await Promise.all([sellerInfo(), aiSupport(locale)]);
  const phone = seller.known ? seller.values.support_phone : null;
  const email = seller.known ? seller.values.support_email : null;
  const to = (href: string) => localePath(locale, href);
  const more = { ko: '보러 가기', en: 'Take a look', ja: '見に行く' }[locale];
  const album = [
    { picture: pictures.kamakura, alt: photoAlt.kamakura, place: places.kamakura },
    { picture: pictures.kasukabe, alt: photoAlt.kasukabe, place: places.kasukabe },
    { picture: pictures.tokyo, alt: photoAlt.tokyo, place: places.tokyo },
  ];
  return <>
    <section className={`${s.wrap} ${s.meHero}`} aria-labelledby="about">
      <div><h1 id="about" lang="en">{t.hello}</h1>{t.intro.map((text) => <p key={text}>{text}</p>)}</div>
      <figure><Img picture={pictures['pit-lane']} alt={t.photo} sizes="(max-width: 860px) 92vw, 560px" eager priority /><figcaption lang="en">In the pit lane</figcaption></figure>
    </section>
    <section className={`${s.wrap} ${s.section} ${s.meSplit}`} aria-labelledby="journey">
      <div className={s.meHead}><h2 id="journey">{t.journey.title}</h2><p>{t.journey.text}</p>
        <figure className={s.circuit}><Img picture={pictures.circuit} sizes="(max-width: 600px) 88vw, 380px" alt={{ ko: '서킷의 차고 앞에 서 있는 Chris', en: 'Chris outside the pit garages', ja: 'ガレージの前に立つChris' }[locale]} /></figure></div>
      <ol className={s.stops}>{t.journey.stops.map((stop, i) => <li key={stop.title}>
        <details name="journey" open={i === t.journey.stops.length - 1}><summary><span className={s.when}>{stop.when}</span><span><b>{stop.title}</b>{stop.role && <small lang="en">{stop.role}</small>}</span></summary>
          <p>{stop.text}{stop.href && <><br /><Link className={s.link} href={to(stop.href)}>{more}<span className={s.sr}>: {stop.title}</span></Link></>}</p></details>
      </li>)}</ol>
    </section>
    <section className={`${s.wrap} ${s.section}`} aria-labelledby="work">
      <div className={s.meHead}><h2 id="work">{t.work.title}</h2></div>
      <ul className={s.fields}>{t.work.items.map((item) => <li key={item.name}><h3>{item.href ? <Link href={to(item.href)}>{item.name}</Link> : item.name}</h3><p>{item.text}</p></li>)}</ul>
    </section>
    <section className={s.method} aria-labelledby="build"><div className={s.wrap}>
      <h2 id="build"><Phrases text={t.build.title} /></h2>
      <ol>{t.build.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <ProcessGallery locale={locale} />
      <div className={s.methodNote}><Img picture={pictures['mellow-icon']} sizes="56px" /><p>{t.build.example}<br /><Link className={s.link} href={to('/apps/mellow')}>{t.build.link}</Link></p></div>
    </div></section>
    <section className={`${s.wrap} ${s.section} ${s.meSplit} ${s.first}`} aria-labelledby="tools">
      <div className={s.meHead}><h2 id="tools">{t.tools.title}</h2><p>{t.tools.text}</p></div>
      <dl className={s.tools}>{t.tools.groups.map(([name, list]) => <div key={name}><dt lang="en">{name}</dt><dd>{list}</dd></div>)}</dl>
    </section>
    <section className={`${s.wrap} ${s.section}`} aria-labelledby="beyond">
      <div className={s.sectionHead}><h2 id="beyond">{t.beyond.title}</h2><p>{t.beyond.text}</p></div>
      <div className={s.album}>{album.map((photo) => <figure key={photo.alt}><Img picture={photo.picture} alt={photo.alt} sizes="(max-width: 600px) 92vw, 420px" /><figcaption lang="en">{photo.place}</figcaption></figure>)}</div>
      <ul className={s.topics}>{t.beyond.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
    </section>
    <section className={`${s.wrap} ${s.section} ${s.meSplit}`} aria-labelledby="contact">
      <div className={s.meHead}><h2 id="contact">{t.contact.title}</h2><p>{t.contact.text}</p></div>
      <ul className={s.reach}>
        {email && t.contact.mail.map(([name, subject]) => <li key={name}><span>{name}</span><a className={s.link} href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}>{email}</a></li>)}
        {phone && <li data-main-phone><span>{{ ko: '대표전화', en: 'General inquiries', ja: '代表電話' }[locale]}</span><a className={s.link} href={telHref(phone)!}>{phone}</a></li>}
        {ai && <li data-ai-contact><span>{ai.label}</span><div><a className={s.link} href={telHref(ai.phone)!}>{ai.phone}</a><p data-ai-notice>{ai.hours && <>{ai.hours}<br /></>}{ai.notice}</p></div></li>}
        <li><span>{t.contact.elsewhere}</span><a className={s.link} href={github} target="_blank" rel="noopener">GitHub</a></li>
      </ul>
    </section>
  </>;
}
