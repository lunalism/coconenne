import Link from 'next/link';
import { localePath, type Locale } from '@/lib/i18n/config';
import { github, portfolio } from '@/lib/portfolio/copy';
import s from '@/app/portfolio.module.css';

/** About Chris: the homepage section (h2, leading to the page) and the page itself (h1). */
export function About({ locale, page = false }: { locale: Locale; page?: boolean }) {
  const t = portfolio[locale].about, Title = page ? 'h1' : 'h2';
  return <section className={`${s.wrap} ${page ? s.page : s.section} ${s.about}`} aria-labelledby="about">
    <Title id="about">{t.title.map((part, i) => <span key={part}>{i > 0 && ' '}<span className={s.phrase}>{part}</span></span>)}<i>.</i></Title>
    <div className={s.aboutText}>{t.text.map((text) => <p key={text}>{text}</p>)}
      {page ? <a className={s.link} href={github} target="_blank" rel="noopener">GitHub</a> : <Link className={s.link} href={localePath(locale, '/about')}>{t.more}</Link>}</div>
  </section>;
}
