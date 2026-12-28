import Link from 'next/link';
import { localePath, type Locale } from '@/lib/i18n/config';
import { homeCopy } from '@/lib/content/server';
import s from '@/app/portfolio.module.css';

/** About Chris on the homepage: a short introduction leading to the page. */
export async function About({ locale }: { locale: Locale }) {
  const t = (await homeCopy(locale)).t.about;
  return <section className={`${s.wrap} ${s.section} ${s.about}`} aria-labelledby="about">
    <h2 id="about">{t.title.map((part, i) => <span key={part}>{i > 0 && ' '}<span className={s.phrase}>{part}</span></span>)}<i>.</i></h2>
    <div className={s.aboutText}>{t.text.map((text) => <p key={text}>{text}</p>)}<Link className={s.link} href={localePath(locale, '/about')}>{t.more}</Link></div>
  </section>;
}
